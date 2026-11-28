/**
 * ペアワイズ生成結果の短時間キャッシュ（ページング用）。
 */

const TTL_MS = Number(process.env.PAIRWISE_CACHE_TTL_MS || 300_000);
const MAX_ENTRIES = Number(process.env.PAIRWISE_CACHE_MAX || 20);
const MAX_ROWS = Number(process.env.PAIRWISE_CACHE_MAX_ROWS || 50_000);

/**
 * @typedef {Object} PairwiseCacheValue
 * @property {Object.<string, string|null>[]} rows
 * @property {number} total
 */

/**
 * @type {Map<string, {value: PairwiseCacheValue, expiresAt: number}>}
 */
const cache = new Map();

/**
 * @param {import('../../types.js').AppConfig} config
 * @param {import('../../types.js').Specs} specs
 * @returns {string}
 */
export function makePairwiseKey(config, specs) {
  return JSON.stringify({ config, specs });
}

/**
 * @param {string} key
 * @returns {PairwiseCacheValue|null}
 */
export function getPairwise(key) {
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
 * @param {PairwiseCacheValue} value
 */
export function setPairwise(key, value) {
  // 大きすぎる結果はメモリを圧迫するためキャッシュしない
  if (value.total > MAX_ROWS) return;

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

export function clearPairwiseCache() {
  cache.clear();
}
