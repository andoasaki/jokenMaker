/**
 * 画面共通の表示ヘルパー。
 */

/**
 * @param {string} type
 * @returns {string}
 */
export function typeLabel(type) {
  switch (type) {
    case 'checkbox':
      return 'チェックボックス';
    case 'calendar':
      return 'カレンダー';
    case 'radio':
      return 'ラジオボタン';
    case 'dropdown':
      return 'ドロップダウン';
    case 'multiSelect':
      return '複数選択';
    default:
      return type;
  }
}

/**
 * 件数を3桁区切りで表示する。
 * @param {number|string|null|undefined} value
 * @returns {string}
 */
export function formatCount(value) {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'number') return value.toLocaleString('ja-JP');
  if (typeof value === 'bigint') {
    return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  return String(value);
}

/**
 * @param {unknown} error
 * @returns {string}
 */
export function errorMessage(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && 'message' in error) {
    return String(/** @type {{message: unknown}} */ (error).message);
  }
  return String(error);
}

/**
 * APIエラーレスポンスから表示用メッセージを作る。
 * @param {any} data
 * @param {string} fallback
 * @returns {{message: string, details: string[]}}
 */
export function parseApiError(data, fallback) {
  const message = data?.error?.message || fallback;
  const details = Array.isArray(data?.error?.details) ? data.error.details : [];
  return { message, details };
}
