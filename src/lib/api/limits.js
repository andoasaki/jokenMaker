/**
 * 生成上限などの設定値。
 */

/** @typedef {import('../../types.js').AppConfig} AppConfig */

/**
 * @param {AppConfig} config
 * @returns {number}
 */
export function getMaxCases(config) {
  const value = Number(process.env.MAX_CASES || config.defaults.maxCases);
  if (!Number.isFinite(value) || value < 1) return config.defaults.maxCases;
  return Math.trunc(value);
}

/**
 * @returns {number}
 */
export function getPairwiseScanLimit() {
  const value = Number(process.env.PAIRWISE_SCAN_LIMIT || 300_000);
  if (!Number.isFinite(value) || value < 1) return 300_000;
  return Math.trunc(value);
}

/**
 * @returns {number}
 */
export function getMaxParentCombos() {
  const value = Number(process.env.MAX_PARENT_COMBOS || 1_000);
  if (!Number.isFinite(value) || value < 1) return 1_000;
  return Math.trunc(value);
}
