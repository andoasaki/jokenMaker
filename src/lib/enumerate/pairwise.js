/**
 * ペアワイズ（2因子間網羅）ケース生成。
 * 共有ドロップダウンは1ディメンションとして扱う。
 */

import { LimitError } from '../errors.js';
import { iterateRows } from './count.js';

/** @typedef {import('../../types.js').Plan} Plan */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').EngineContext} EngineContext */
/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} assigned
 * @returns {string|null}
 */
function dimensionValue(dimension, assigned) {
  if (dimension.kind === 'field') {
    return assigned[dimension.fieldIds[0]] ?? null;
  }
  return JSON.stringify(
    dimension.fieldIds
      .slice()
      .sort()
      .map((fieldId) => [fieldId, assigned[fieldId] ?? null]),
  );
}

/**
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @param {{scanLimit?: number}} [options]
 * @returns {Promise<{rows: Object.<string, string|null>[], scanned: number}>}
 */
export async function buildPairwise(plan, specs, ctx, options = {}) {
  const scanLimit = options.scanLimit ?? 300_000;
  const dimensions = plan.order;

  if (dimensions.length === 0) {
    throw new LimitError('ペアワイズ生成には1つ以上の条件が必要です');
  }

  /** @type {Map<string, Map<string, number>>} */
  const valueIds = new Map(dimensions.map((dimension) => [dimension.id, new Map()]));

  /**
   * @param {string} dimensionId
   * @param {string|null} value
   * @returns {number}
   */
  function valueId(dimensionId, value) {
    const map = /** @type {Map<string, number>} */ (valueIds.get(dimensionId));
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
    for (let i = 0; i < dimensions.length; i += 1) {
      const dimensionA = dimensions[i];
      const idA = valueId(dimensionA.id, dimensionValue(dimensionA, values));
      for (let j = i + 1; j < dimensions.length; j += 1) {
        const dimensionB = dimensions[j];
        const idB = valueId(dimensionB.id, dimensionValue(dimensionB, values));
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

    if (dimensions.length === 1) {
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

  if (dimensions.length === 1) {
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
