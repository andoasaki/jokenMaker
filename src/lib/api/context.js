/**
 * 1リクエスト分のエンジンコンテキスト。
 */

import { LimitError } from '../errors.js';
import { fetchOptions } from '../db/select.js';
import { getCached, setCached } from '../db/optionCache.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').EngineContext} EngineContext */

/**
 * @param {string|null|undefined} value
 * @returns {string}
 */
function encodeKey(value) {
  return value === null || value === undefined ? 'NULL' : JSON.stringify(value);
}

/**
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} argValues
 * @returns {string}
 */
export function makeOptionCacheKey(field, argValues) {
  const parts = (field.args || []).map(
    (arg) => `${arg.name}=${encodeKey(argValues[arg.name])}`,
  );
  return `${field.id}\u0000${field.sql || ''}|${parts.join('&')}`;
}

/**
 * @param {AppConfig} config
 * @param {{refresh?: boolean}} [options]
 * @returns {EngineContext & {optionQueryCount: () => number}}
 */
export function createContext(config, options = {}) {
  const refresh = Boolean(options.refresh);
  /** @type {Map<string, (string|null)[]>} */
  const candidateCache = new Map();
  /** @type {Map<string, bigint>} */
  const countCache = new Map();
  /** @type {Set<string>} */
  const warnings = new Set();
  let optionQueryCount = 0;
  const maxOptionQueries = Number(process.env.MAX_OPTION_QUERIES || 5_000);

  /**
   * @param {FieldConfig} field
   * @param {Object.<string, string|null>} argValues
   * @returns {Promise<import('../../types.js').OptionResult>}
   */
  async function optionProvider(field, argValues) {
    const key = makeOptionCacheKey(field, argValues);

    if (!refresh) {
      const cached = getCached(key);
      if (cached) return cached;
    }

    optionQueryCount += 1;
    if (optionQueryCount > maxOptionQueries) {
      throw new LimitError(
        `選択肢取得の実行回数が上限（${maxOptionQueries.toLocaleString()}回）を超えました。条件を絞ってください`,
      );
    }

    const result = await fetchOptions(field, argValues);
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
