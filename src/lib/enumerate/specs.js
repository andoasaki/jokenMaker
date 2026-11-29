/**
 * 実行時の条件指定（specs）の正規化と検証。
 * specs はディメンションIDをキーにする。
 */

import { SpecError } from '../errors.js';
import {
  assertDateInBounds,
  normalizeRepeat,
  parseDate,
  todayString,
} from './date.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').FieldSpec} FieldSpec */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').Defaults} Defaults */

/**
 * ディメンションごとの既定spec。
 * @param {DimensionConfig} dimension
 * @param {Defaults} defaults
 * @returns {FieldSpec}
 */
export function defaultSpecForDimension(dimension, defaults) {
  switch (dimension.type) {
    case 'checkbox':
      return { mode: 'all' };
    case 'calendar':
      return { mode: 'fixed', date: todayString() };
    case 'radio':
    case 'dropdown':
      return { mode: 'all', includeNull: false };
    case 'multiSelect':
      return {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      };
    default:
      throw new SpecError(`未対応のディメンションタイプです: ${String(dimension.type)}`);
  }
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {string[]}
 */
function toStringArray(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new SpecError(`条件「${label}」: values は配列で指定してください`);
  }
  return value.map((item) => String(item));
}

/**
 * @param {DimensionConfig} dimension
 * @param {boolean} includeNull
 */
function assertNullable(dimension, includeNull) {
  if (includeNull && !dimension.nullable) {
    throw new SpecError(
      `条件「${dimension.label}」: NULLを含めることはできません（nullable = false）`,
    );
  }
}

/**
 * @param {DimensionConfig} dimension
 * @param {unknown} raw
 * @param {Defaults} defaults
 * @returns {FieldSpec}
 */
function normalizeDimensionSpec(dimension, raw, defaults) {
  if (raw !== undefined && (raw === null || typeof raw !== 'object' || Array.isArray(raw))) {
    throw new SpecError(`条件「${dimension.label}」: 条件指定の形式が不正です`);
  }

  const input = /** @type {Record<string, unknown>} */ (raw || {});

  if (dimension.type === 'checkbox') {
    const mode = input.mode ?? 'all';
    if (mode === 'all') return { mode: 'all' };
    if (mode !== 'selected') {
      throw new SpecError(
        `条件「${dimension.label}」: checkbox の mode が不正です: ${String(mode)}`,
      );
    }
    const values = toStringArray(input.values, dimension.label).filter(
      (value) => value === 'Y',
    );
    const includeNull = Boolean(input.includeNull);
    if (values.length === 0 && !includeNull) {
      throw new SpecError(`条件「${dimension.label}」: 'Y' または NULL を選択してください`);
    }
    return { mode: 'selected', values, includeNull };
  }

  if (dimension.type === 'calendar') {
    const mode = input.mode ?? 'fixed';
    const includeNull = Boolean(input.includeNull);
    assertNullable(dimension, includeNull);

    if (mode === 'fixed') {
      const date =
        typeof input.date === 'string' && input.date ? input.date : todayString();
      assertDateInBounds(date, defaults);
      return { mode: 'fixed', date, includeNull };
    }

    if (mode === 'range') {
      const range = /** @type {Record<string, unknown>} */ (input.range || {});
      const from = typeof range.from === 'string' ? range.from : '';
      const to = typeof range.to === 'string' ? range.to : '';
      if (!from || !to) {
        throw new SpecError(
          `条件「${dimension.label}」: 範囲の開始日と終了日を指定してください`,
        );
      }
      assertDateInBounds(from, defaults);
      assertDateInBounds(to, defaults);
      if (parseDate(from).day > parseDate(to).day) {
        throw new SpecError(`条件「${dimension.label}」: 開始日が終了日より後です`);
      }
      const repeat = normalizeRepeat(
        /** @type {import('../../types.js').RepeatSpec|undefined} */ (range.repeat),
      );
      return { mode: 'range', range: { from, to, repeat }, includeNull };
    }

    throw new SpecError(
      `条件「${dimension.label}」: calendar の mode が不正です: ${String(mode)}`,
    );
  }

  if (dimension.type === 'radio') {
    const mode = input.mode ?? 'all';
    const includeNull = Boolean(input.includeNull);
    assertNullable(dimension, includeNull);

    if (mode === 'all') return { mode: 'all', includeNull };
    if (mode !== 'selected') {
      throw new SpecError(
        `条件「${dimension.label}」: radio の mode が不正です: ${String(mode)}`,
      );
    }
    const values = toStringArray(input.values, dimension.label);
    if (values.length === 0 && !includeNull) {
      throw new SpecError(`条件「${dimension.label}」: 少なくとも1つの値を選択してください`);
    }
    return { mode: 'selected', values, includeNull };
  }

  if (dimension.type === 'dropdown') {
    const mode = input.mode ?? 'all';
    const includeNull = Boolean(input.includeNull);
    assertNullable(dimension, includeNull);

    if (mode === 'all') return { mode: 'all', includeNull };
    if (mode !== 'selected') {
      throw new SpecError(
        `条件「${dimension.label}」: dropdown の mode が不正です: ${String(mode)}`,
      );
    }
    const values = toStringArray(input.values, dimension.label);
    if (values.length === 0 && !includeNull) {
      throw new SpecError(`条件「${dimension.label}」: 少なくとも1つの値を選択してください`);
    }
    return { mode: 'selected', values, includeNull };
  }

  if (dimension.type === 'multiSelect') {
    const mode = input.mode ?? 'multi';
    if (mode !== 'multi') {
      throw new SpecError(
        `条件「${dimension.label}」: multiSelect の mode が不正です: ${String(mode)}`,
      );
    }

    const multiInput = /** @type {Record<string, unknown>} */ (input.multi || {});
    const rawItems = multiInput.items;
    /** @type {'all'|string[]} */
    let items;
    if (rawItems === undefined || rawItems === 'all' || rawItems === null) {
      items = 'all';
    } else {
      items = toStringArray(rawItems, dimension.label);
    }

    const sizeMode = multiInput.sizeMode ?? 'all';
    if (sizeMode !== 'all' && sizeMode !== 'range') {
      throw new SpecError(
        `条件「${dimension.label}」: sizeMode が不正です: ${String(sizeMode)}`,
      );
    }

    /** @type {{sizeMin: number, sizeMax: number}|null} */
    let sizeRange = null;
    if (sizeMode === 'range') {
      const sizeMin = Number(multiInput.sizeMin);
      const sizeMax = Number(multiInput.sizeMax);
      if (!Number.isInteger(sizeMin) || sizeMin < 1) {
        throw new SpecError(
          `条件「${dimension.label}」: 選択数の下限は1以上の整数で指定してください`,
        );
      }
      if (!Number.isInteger(sizeMax) || sizeMax < 1) {
        throw new SpecError(
          `条件「${dimension.label}」: 選択数の上限は1以上の整数で指定してください`,
        );
      }
      if (sizeMin > sizeMax) {
        throw new SpecError(
          `条件「${dimension.label}」: 選択数の下限が上限を超えています`,
        );
      }
      sizeRange = { sizeMin, sizeMax };
    }

    const order = multiInput.order ?? 'permutation';
    if (order !== 'permutation' && order !== 'combination') {
      throw new SpecError(`条件「${dimension.label}」: 順序モードが不正です: ${String(order)}`);
    }

    return {
      mode: 'multi',
      multi: {
        items,
        sizeMode,
        ...(sizeRange || {}),
        order,
        includeEmpty: Boolean(multiInput.includeEmpty),
      },
    };
  }

  throw new SpecError(`未対応のディメンションタイプです: ${String(dimension.type)}`);
}

/**
 * @param {AppConfig} config
 * @param {unknown} input
 * @returns {Specs}
 */
export function normalizeSpecs(config, input) {
  const source = /** @type {Record<string, unknown>} */ (input || {});
  /** @type {Specs} */
  const specs = {};

  for (const dimension of config.dimensions) {
    const raw = source[dimension.id];
    if (raw === undefined) {
      specs[dimension.id] = defaultSpecForDimension(dimension, config.defaults);
      continue;
    }
    specs[dimension.id] = normalizeDimensionSpec(dimension, raw, config.defaults);
  }

  return specs;
}
