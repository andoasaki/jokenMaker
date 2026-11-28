/**
 * ペアワイズ（2因子間網羅）ケース生成。
 *
 * 直積をスキャンし、未カバーの値ペアを1つ以上含む行を採用する。
 * 最後に逆順で冗長行を削除する。
 */

import { LimitError } from '../errors.js';
import { iterateRows } from './count.js';

/** @typedef {import('../../types.js').Plan} Plan */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').EngineContext} EngineContext */

/**
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @param {{scanLimit?: number}} [options]
 * @returns {Promise<{rows: Object.<string, string|null>[], scanned: number}>}
 */
export async function buildPairwise(plan, specs, ctx, options = {}) {
  const scanLimit = options.scanLimit ?? 300_000;
  const fields = plan.order;

  if (fields.length === 0) {
    throw new LimitError('ペアワイズ生成には1つ以上の項目が必要です');
  }

  /** @type {Map<string, Map<string, number>>} */
  const valueIds = new Map(fields.map((field) => [field.id, new Map()]));

  /**
   * @param {string} fieldId
   * @param {string|null} value
   * @returns {number}
   */
  function valueId(fieldId, value) {
    const map = /** @type {Map<string, number>} */ (valueIds.get(fieldId));
    const key = value === null || value === undefined ? '\u0000NULL' : `v:${value}`;
    const existing = map.get(key);
    if (existing !== undefined) return existing;
    const id = map.size;
    map.set(key, id);
    return id;
  }

  /**
   * @param {Object.<string, string|null>} values
   * @returns {string[]}
   */
  function pairsOf(values) {
    /** @type {string[]} */
    const pairs = [];
    for (let i = 0; i < fields.length; i += 1) {
      const fieldA = fields[i];
      const idA = valueId(fieldA.id, values[fieldA.id] ?? null);
      for (let j = i + 1; j < fields.length; j += 1) {
        const fieldB = fields[j];
        const idB = valueId(fieldB.id, values[fieldB.id] ?? null);
        pairs.push(`${i}:${idA}|${j}:${idB}`);
      }
    }
    return pairs;
  }

  /** @type {Set<string>} */
  const covered = new Set();
  /** @type {Object.<string, string|null>[]} */
  const selected = [];
  let scanned = 0;

  for await (const values of iterateRows(plan, specs, ctx)) {
    scanned += 1;
    if (scanned > scanLimit) {
      throw new LimitError(
        `ペアワイズ生成のスキャン上限（${scanLimit.toLocaleString()}件）を超えました。条件を絞ってください`,
      );
    }

    if (fields.length === 1) {
      selected.push(values);
      continue;
    }

    const pairs = pairsOf(values);
    let hasNew = false;
    for (const pair of pairs) {
      if (!covered.has(pair)) {
        hasNew = true;
        break;
      }
    }

    if (hasNew) {
      selected.push(values);
      for (const pair of pairs) covered.add(pair);
    }
  }

  if (fields.length === 1) {
    return { rows: selected, scanned };
  }

  // 冗長行の削除
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @type {string[][]} */
  const pairLists = selected.map((values) => {
    const pairs = pairsOf(values);
    for (const pair of pairs) {
      counts.set(pair, (counts.get(pair) || 0) + 1);
    }
    return pairs;
  });

  const keep = new Array(selected.length).fill(true);
  for (let i = selected.length - 1; i >= 0; i -= 1) {
    const pairs = pairLists[i];
    const removable = pairs.every((pair) => (counts.get(pair) || 0) > 1);
    if (removable) {
      keep[i] = false;
      for (const pair of pairs) {
        counts.set(pair, (counts.get(pair) || 0) - 1);
      }
    }
  }

  const rows = selected.filter((_, index) => keep[index]);
  return { rows, scanned };
}
