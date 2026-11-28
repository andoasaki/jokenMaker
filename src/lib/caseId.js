/**
 * ケースIDの採番。
 */

/**
 * @param {number} index 1始まり
 * @param {string} [prefix]
 * @param {number} [pad]
 * @returns {string}
 */
export function formatCaseId(index, prefix = 'TC', pad = 6) {
  return `${prefix}${String(index).padStart(pad, '0')}`;
}
