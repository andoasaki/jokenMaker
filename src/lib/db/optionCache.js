/**
 * 選択肢取得結果のプロセス内キャッシュ。
 */

/** @typedef {import('../../types.js').OptionResult} OptionResult */

const TTL_MS = Number(process.env.OPTION_CACHE_TTL_MS || 300_000);
const MAX_ENTRIES = Number(process.env.OPTION_CACHE_MAX || 1_000);

/**
 * @type {Map<string, {value: OptionResult, expiresAt: number}>}
 */
const cache = new Map();

/**
 * @param {string} key
 * @returns {OptionResult|null}
 */
export function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

/**
 * @param {string} key
 * @param {OptionResult} value
 */
export function setCached(key, value) {
  const now = Date.now();
  for (const [k, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(k);
  }
  while (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: now + TTL_MS });
}

/**
 * @param {string} key
 */
export function deleteCached(key) {
  cache.delete(key);
}

export function clearOptionCache() {
  cache.clear();
}
