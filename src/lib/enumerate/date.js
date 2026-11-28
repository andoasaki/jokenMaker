/**
 * カレンダー項目の日付列挙エンジン。
 * 日付はUTCの日番号で扱い、タイムゾーンによる日付ずれを避ける。
 */

export const DAY_MS = 86_400_000;

const DATE_RE = /^(\d{4})\/(\d{2})\/(\d{2})$/;

/**
 * @typedef {import('../types.js').RepeatSpec} RepeatSpec
 * @typedef {import('../types.js').RangeSpec} RangeSpec
 * @typedef {import('../types.js').FieldSpec} FieldSpec
 * @typedef {import('../types.js').Defaults} Defaults
 */

/**
 * @param {number} year
 * @param {number} month 1〜12
 * @returns {number}
 */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * @param {string} input yyyy/MM/dd
 * @returns {{y: number, mo: number, d: number, day: number}}
 */
export function parseDate(input) {
  if (typeof input !== 'string') {
    throw new Error('日付は文字列で指定してください');
  }
  const text = input.trim();
  const m = DATE_RE.exec(text);
  if (!m) {
    throw new Error(`日付の形式が不正です（yyyy/MM/dd）: ${input}`);
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12) {
    throw new Error(`月が不正です: ${input}`);
  }
  if (d < 1 || d > daysInMonth(y, mo)) {
    throw new Error(`日が不正です: ${input}`);
  }
  return { y, mo, d, day: Math.floor(Date.UTC(y, mo - 1, d) / DAY_MS) };
}

/**
 * @param {string} input
 * @returns {boolean}
 */
export function isValidDate(input) {
  try {
    parseDate(input);
    return true;
  } catch {
    return false;
  }
}

/**
 * 日番号を yyyy/MM/dd に変換する。
 * @param {number} dayNumber
 * @returns {string}
 */
export function formatDay(dayNumber) {
  const date = new Date(dayNumber * DAY_MS);
  const y = date.getUTCFullYear();
  const mo = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}/${mo}/${d}`;
}

/**
 * 今日の日付（ローカル）を yyyy/MM/dd で返す。
 * @returns {string}
 */
export function todayString() {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}/${mo}/${d}`;
}

/**
 * 日付が既定の最小・最大範囲内にあることを検証する。
 * @param {string} input
 * @param {Defaults} defaults
 * @returns {{y: number, mo: number, d: number, day: number}}
 */
export function assertDateInBounds(input, defaults) {
  const parsed = parseDate(input);
  const min = parseDate(defaults.minDate);
  const max = parseDate(defaults.maxDate);
  if (parsed.day < min.day) {
    throw new Error(`日付が最小値より前です: ${input}（最小 ${defaults.minDate}）`);
  }
  if (parsed.day > max.day) {
    throw new Error(`日付が最大値より後です: ${input}（最大 ${defaults.maxDate}）`);
  }
  return parsed;
}

/**
 * 繰り返し指定を正規化・検証する。
 * @param {RepeatSpec|undefined} repeat
 * @returns {Required<Pick<RepeatSpec, 'unit'|'interval'>> & RepeatSpec}
 */
export function normalizeRepeat(repeat) {
  const r = repeat || {};
  const unit = r.unit || 'day';
  const interval = Number(r.interval ?? 1);

  if (unit !== 'day' && unit !== 'week' && unit !== 'month') {
    throw new Error(`繰り返し単位が不正です: ${String(unit)}`);
  }
  if (!Number.isInteger(interval) || interval < 1) {
    throw new Error(`繰り返し間隔は1以上の整数で指定してください: ${String(r.interval)}`);
  }

  if (unit === 'week') {
    const weekday = Number(r.weekday ?? 0);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw new Error(`曜日が不正です: ${String(r.weekday)}`);
    }
    return { unit, interval, weekday };
  }

  if (unit === 'month') {
    const rawDay = r.day ?? 1;
    const day = rawDay === 'end' ? 'end' : Number(rawDay);
    if (day !== 'end' && (!Number.isInteger(day) || day < 1 || day > 31)) {
      throw new Error(`日付（1〜31 または end）が不正です: ${String(r.day)}`);
    }
    const invalidDay = r.invalidDay || 'skip';
    if (invalidDay !== 'skip' && invalidDay !== 'endOfMonth') {
      throw new Error(`存在しない日の扱いが不正です: ${String(r.invalidDay)}`);
    }
    return { unit, interval, day, invalidDay };
  }

  return { unit, interval };
}

/**
 * 範囲と繰り返しから日付を列挙する。
 * @param {string} from yyyy/MM/dd
 * @param {string} to yyyy/MM/dd
 * @param {RepeatSpec|undefined} repeat
 * @param {Defaults} defaults
 * @returns {Generator<string>}
 */
export function* iterateDateRange(from, to, repeat, defaults) {
  const fromDate = assertDateInBounds(from, defaults);
  const toDate = assertDateInBounds(to, defaults);
  if (fromDate.day > toDate.day) {
    throw new Error(`開始日が終了日より後です: ${from} 〜 ${to}`);
  }

  const r = normalizeRepeat(repeat);

  if (r.unit === 'day') {
    for (let day = fromDate.day; day <= toDate.day; day += r.interval) {
      yield formatDay(day);
    }
    return;
  }

  if (r.unit === 'week') {
    const weekday = r.weekday ?? 0;
    const fromDow = new Date(fromDate.day * DAY_MS).getUTCDay();
    const weekStart = fromDate.day - fromDow; // 日曜始まり
    for (let week = weekStart; ; week += r.interval * 7) {
      const day = week + weekday;
      if (day < fromDate.day) continue;
      if (day > toDate.day) break;
      yield formatDay(day);
    }
    return;
  }

  // month
  const daySpec = r.day ?? 1;
  const invalidDay = r.invalidDay ?? 'skip';
  let year = fromDate.y;
  let month = fromDate.mo;

  while (true) {
    const monthStart = Math.floor(Date.UTC(year, month - 1, 1) / DAY_MS);
    if (monthStart > toDate.day) break;

    const dim = daysInMonth(year, month);
    let day = null;
    if (daySpec === 'end') {
      day = dim;
    } else if (daySpec <= dim) {
      day = daySpec;
    } else if (invalidDay === 'endOfMonth') {
      day = dim;
    }

    if (day !== null) {
      const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
      if (dayNumber >= fromDate.day && dayNumber <= toDate.day) {
        yield formatDay(dayNumber);
      }
    }

    month += r.interval;
    while (month > 12) {
      month -= 12;
      year += 1;
    }
  }
}

/**
 * 実行時のカレンダー指定から日付を列挙する。
 * @param {FieldSpec} spec
 * @param {Defaults} defaults
 * @returns {Generator<string>}
 */
export function* iterateDateSpec(spec, defaults) {
  if (spec.mode === 'fixed') {
    assertDateInBounds(/** @type {string} */ (spec.date), defaults);
    yield /** @type {string} */ (spec.date);
    return;
  }
  if (spec.mode === 'range') {
    const range = /** @type {RangeSpec} */ (spec.range);
    yield* iterateDateRange(range.from, range.to, range.repeat, defaults);
    return;
  }
  throw new Error(`カレンダーの指定モードが不正です: ${String(spec.mode)}`);
}

/**
 * @param {FieldSpec} spec
 * @param {Defaults} defaults
 * @returns {number}
 */
export function countDateSpec(spec, defaults) {
  let count = 0;
  for (const _ of iterateDateSpec(spec, defaults)) {
    count += 1;
  }
  return count;
}

/**
 * @param {FieldSpec} spec
 * @param {Defaults} defaults
 * @param {number} [limit]
 * @returns {string[]}
 */
export function sampleDateSpec(spec, defaults, limit = 5) {
  const out = [];
  for (const date of iterateDateSpec(spec, defaults)) {
    out.push(date);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * HTML date input 用の値へ変換する。
 * @param {string} value
 * @returns {string}
 */
export function toDateInputValue(value) {
  return value ? value.replaceAll('/', '-') : '';
}

/**
 * HTML date input の値を yyyy/MM/dd へ変換する。
 * @param {string} value
 * @returns {string}
 */
export function fromDateInputValue(value) {
  return value ? value.replaceAll('-', '/') : '';
}
