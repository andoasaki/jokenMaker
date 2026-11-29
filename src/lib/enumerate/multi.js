/**
 * 複数選択ドロップダウンの値列挙エンジン。
 * 選択された値はカンマ区切りの1文字列（例: "HIN001,HIN002"）として扱う。
 */

import { LimitError, SpecError } from '../errors.js';

/** @typedef {import('../types.js').MultiSpec} MultiSpec */

/**
 * 選択数の範囲を返す。
 * @param {number} n 対象行数
 * @param {MultiSpec} multi
 * @returns {{min: number, max: number}}
 */
export function resolveSizeRange(n, multi) {
  if (multi.sizeMode === 'range') {
    const min = Number(multi.sizeMin);
    const max = Number(multi.sizeMax);
    if (!Number.isInteger(min) || min < 1) {
      throw new SpecError(`選択数の下限は1以上の整数で指定してください: ${String(multi.sizeMin)}`);
    }
    if (!Number.isInteger(max) || max < 1) {
      throw new SpecError(`選択数の上限は1以上の整数で指定してください: ${String(multi.sizeMax)}`);
    }
    if (min > max) {
      throw new SpecError(`選択数の下限 ${min} が上限 ${max} を超えています`);
    }
    // n=0 のとき、空選択は includeEmpty でのみ表現する（k=0 の順列/組合せは作らない）
    if (n === 0) return { min: 1, max: 0 };
    if (min > n) {
      throw new SpecError(`選択数の下限 ${min} が対象行数 ${n} を超えています`);
    }
    // 上限が対象行数を超える場合は、対象行数までに丸める
    return { min, max: Math.min(max, n) };
  }
  if (multi.sizeMode !== 'all') {
    throw new SpecError(`選択数の指定モードが不正です: ${String(multi.sizeMode)}`);
  }
  // n=0 のとき、空選択は includeEmpty でのみ表現する（k=0 の順列/組合せは作らない）
  if (n === 0) return { min: 1, max: 0 };
  return { min: 1, max: n };
}

/**
 * n個からk個選ぶ順列の数。
 * @param {number} n
 * @param {number} k
 * @returns {bigint}
 */
export function permutationCount(n, k) {
  let result = 1n;
  for (let i = 0; i < k; i += 1) {
    result *= BigInt(n - i);
  }
  return result;
}

/**
 * n個からk個選ぶ組合せの数。
 * @param {number} n
 * @param {number} k
 * @returns {bigint}
 */
export function combinationCount(n, k) {
  const kk = Math.min(k, n - k);
  let result = 1n;
  for (let i = 1; i <= kk; i += 1) {
    result = (result * BigInt(n - kk + i)) / BigInt(i);
  }
  return result;
}

/**
 * 条件全体の候補数を返す。
 * @param {number} n
 * @param {MultiSpec} multi
 * @returns {bigint}
 */
export function countMulti(n, multi) {
  const { min, max } = resolveSizeRange(n, multi);
  let total = multi.includeEmpty ? 1n : 0n;
  for (let k = min; k <= max; k += 1) {
    total += multi.order === 'permutation'
      ? permutationCount(n, k)
      : combinationCount(n, k);
  }
  return total;
}

/**
 * 選択対象の値を絞り込む。items が配列の場合は選択肢の順序を保って抽出する。
 * @param {string[]} values 選択肢の全値
 * @param {'all'|string[]} items
 * @returns {string[]}
 */
export function selectUniverse(values, items) {
  if (items === 'all') return [...values];
  const selected = new Set(items);
  return values.filter((value) => selected.has(value));
}

/**
 * k個の順列（インデックス）を辞書順に列挙する。
 * @param {number} n
 * @param {number} k
 * @returns {Generator<number[]>}
 */
function* permutations(n, k) {
  const used = new Array(n).fill(false);
  /** @type {number[]} */
  const current = [];

  function* rec() {
    if (current.length === k) {
      yield current.slice();
      return;
    }
    for (let i = 0; i < n; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      current.push(i);
      yield* rec();
      current.pop();
      used[i] = false;
    }
  }

  yield* rec();
}

/**
 * k個の組合せ（インデックス）を辞書順に列挙する。
 * @param {number} n
 * @param {number} k
 * @returns {Generator<number[]>}
 */
function* combinations(n, k) {
  /** @type {number[]} */
  const current = [];

  function* rec(start) {
    if (current.length === k) {
      yield current.slice();
      return;
    }
    for (let i = start; i < n; i += 1) {
      current.push(i);
      yield* rec(i + 1);
      current.pop();
    }
  }

  yield* rec(0);
}

/**
 * 複数選択の選択行インデックス列を生成する。
 * 空選択を含める場合は先頭に [] を返す。
 * @param {number} n 対象行数
 * @param {MultiSpec} multi
 * @param {{label?: string, maxMaterialize?: number}} [options]
 * @returns {number[][]}
 */
export function listMultiIndexes(n, multi, options = {}) {
  const label = options.label || '複数選択';
  const maxMaterialize = options.maxMaterialize ?? 1_000_000;
  const total = countMulti(n, multi);

  if (total > BigInt(maxMaterialize)) {
    throw new LimitError(
      `${label}の候補が多いため生成できません（${total.toString()} 通り）。対象行や選択数を絞ってください`,
    );
  }

  /** @type {number[][]} */
  const out = [];
  if (multi.includeEmpty) out.push([]);

  const { min, max } = resolveSizeRange(n, multi);
  for (let k = min; k <= max; k += 1) {
    if (multi.order === 'permutation') {
      for (const indexes of permutations(n, k)) out.push(indexes);
    } else {
      for (const indexes of combinations(n, k)) out.push(indexes);
    }
  }

  return out;
}

/**
 * 複数選択の候補値（カンマ区切り文字列）を生成する。
 * 単一項目の複数選択用。グループでは listMultiIndexes を使用する。
 * @param {string[]} allValues 選択肢の全値
 * @param {MultiSpec} multi
 * @param {{fieldLabel?: string, maxMaterialize?: number}} [options]
 * @returns {string[]}
 */
export function listMulti(allValues, multi, options = {}) {
  const fieldLabel = options.fieldLabel || '複数選択';
  const maxMaterialize = options.maxMaterialize ?? 1_000_000;

  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {string[]} */
  const values = [];
  for (const value of allValues) {
    if (typeof value !== 'string') {
      throw new SpecError(`項目「${fieldLabel}」: 選択肢の値が文字列ではありません`);
    }
    if (value === '') {
      throw new SpecError(`項目「${fieldLabel}」: 選択肢の値が空です`);
    }
    if (value.includes(',')) {
      throw new SpecError(
        `項目「${fieldLabel}」: 選択肢の値にカンマが含まれています（${value}）。カンマ区切り形式では使用できません`,
      );
    }
    if (seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }

  const universe = selectUniverse(values, multi.items);
  const n = universe.length;
  const total = countMulti(n, multi);

  if (total > BigInt(maxMaterialize)) {
    throw new LimitError(
      `項目「${fieldLabel}」の候補が多いため生成できません（${total.toString()} 通り）。対象行や選択数を絞ってください`,
    );
  }

  /** @type {string[]} */
  const out = [];
  if (multi.includeEmpty) out.push('');

  const { min, max } = resolveSizeRange(n, multi);
  for (let k = min; k <= max; k += 1) {
    if (multi.order === 'permutation') {
      for (const indexes of permutations(n, k)) {
        out.push(indexes.map((i) => universe[i]).join(','));
      }
    } else {
      for (const indexes of combinations(n, k)) {
        out.push(indexes.map((i) => universe[i]).join(','));
      }
    }
  }

  return out;
}

/**
 * この項目だけで何通りあるかを返す（UI表示用）。
 * @param {number} n
 * @param {MultiSpec} multi
 * @returns {bigint}
 */
export function multiCountForDisplay(n, multi) {
  return countMulti(n, multi);
}
