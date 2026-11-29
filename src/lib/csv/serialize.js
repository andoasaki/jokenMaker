/**
 * CSVシリアライズ。RFC 4180準拠。
 */

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').GeneratedRow} GeneratedRow */

export const CSV_BOM = '\uFEFF';

/**
 * @param {unknown} value
 * @returns {string}
 */
export function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * ヘッダー行を返す。
 * @param {AppConfig} config
 * @param {'param'|'label'} [headerMode]
 * @returns {string}
 */
export function buildHeader(config, headerMode = 'param') {
  const parameterFields = config.fields.filter((field) => field.isParameter);
  const columns = [
    'caseId',
    ...parameterFields.map((field) => (headerMode === 'label' ? field.label : field.id)),
  ];
  return columns.map(csvEscape).join(',');
}

/**
 * 1行をCSV文字列へ変換する。
 * @param {GeneratedRow} row
 * @param {AppConfig} config
 * @returns {string}
 */
export function buildCsvRow(row, config) {
  const parameterFields = config.fields.filter((field) => field.isParameter);
  const values = [row.caseId, ...parameterFields.map((field) => row.values[field.id])];
  return values.map(csvEscape).join(',');
}
