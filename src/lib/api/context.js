/**
 * 1リクエスト分のエンジンコンテキスト。
 */

import { LimitError } from '../errors.js';
import { fetchOptions } from '../db/select.js';
import { getCached, setCached } from '../db/optionCache.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').EngineContext} EngineContext */

/**
 * @param {string|null|undefined} value
 * @returns {string}
 */
function encodeKey(value) {
  return value === null || value === undefined ? 'NULL' : JSON.stringify(value);
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} argValues
 * @returns {string}
 */
export function makeOptionCacheKey(dimension, argValues) {
  const parts = (dimension.args || []).map(
    (arg) => `${arg.name}=${encodeKey(argValues[arg.name])}`,
  );
  return `${dimension.id}\u0000${dimension.sql || ''}|${parts.join('&')}`;
}

/**
 * @param {AppConfig} config
 * @param {{refresh?: boolean}} [options]
 * @returns {EngineContext & {optionQueryCount: () => number}}
 */
export function createContext(config, options = {}) {
  const refresh = Boolean(options.refresh);
  /** @type {Map<string, import('../../types.js').Candidate[]>} */
  const candidateCache = new Map();
  /** @type {Map<string, bigint>} */
  const countCache = new Map();
  /** @type {Set<string>} */
  const warnings = new Set();
  let optionQueryCount = 0;
  const maxOptionQueries = Number(process.env.MAX_OPTION_QUERIES || 5_000);

  /**
   * @param {DimensionConfig} dimension
   * @param {Object.<string, string|null>} argValues
   * @returns {Promise<import('../../types.js').OptionResult>}
   */
  async function optionProvider(dimension, argValues) {
    const key = makeOptionCacheKey(dimension, argValues);

    if (!refresh) {
      const cached = getCached(key);
      if (cached) {
        for (const warning of cached.warnings || []) warnings.add(warning);
        return cached;
      }
    }

    optionQueryCount += 1;
    if (optionQueryCount > maxOptionQueries) {
      throw new LimitError(
        `選択肢取得の実行回数が上限（${maxOptionQueries.toLocaleString()}回）を超えました。条件を絞ってください`,
      );
    }

    const result = await fetchOptions(dimension, argValues);
    for (const warning of result.warnings || []) warnings.add(warning);
    setCached(key, result);
    return result;
  }

  return {
    config,
    optionProvider,
    candidateCache,
    countCache,
    warnings,
    optionQueryCount: () => optionQueryCount,
  };
}
