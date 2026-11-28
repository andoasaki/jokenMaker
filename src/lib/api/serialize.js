/**
 * BigIntを含む件数をJSONへ変換する。
 */

/**
 * @param {bigint|number} value
 * @returns {number|string}
 */
export function serializeCount(value) {
  if (typeof value === 'bigint') {
    if (value <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(value);
    }
    return value.toString();
  }
  return value;
}
