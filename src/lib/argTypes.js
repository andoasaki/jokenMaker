/**
 * 条件付きドロップダウンの引数型に関するユーティリティ。
 */

/** @typedef {import('../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../types.js').ArgType} ArgType */

/**
 * 親項目の種類に対する既定の引数型。
 * @param {FieldConfig} sourceField
 * @returns {ArgType}
 */
export function defaultArgType(sourceField) {
  switch (sourceField.type) {
    case 'calendar':
      return 'date';
    case 'checkbox':
    case 'radio':
    case 'multiSelect':
      return 'string';
    case 'dropdown':
    default:
      return 'string';
  }
}

/**
 * 親項目の種類に対して指定可能な引数型。
 * @param {FieldConfig} sourceField
 * @returns {ArgType[]}
 */
export function allowedArgTypes(sourceField) {
  switch (sourceField.type) {
    case 'calendar':
      return ['date'];
    case 'checkbox':
    case 'radio':
    case 'multiSelect':
      return ['string'];
    case 'dropdown':
      return ['string', 'decimal'];
    default:
      return [];
  }
}

/**
 * 引数型が親項目の種類と整合するか。
 * @param {FieldConfig} sourceField
 * @param {string} type
 * @returns {boolean}
 */
export function isValidArgType(sourceField, type) {
  return allowedArgTypes(sourceField).includes(/** @type {ArgType} */ (type));
}
