/**
 * クライアントへ渡す設定情報の整形。SQLや接続情報は含めない。
 */

/** @typedef {import('../../types.js').AppConfig} AppConfig */

/**
 * @param {AppConfig} config
 * @returns {object}
 */
export function sanitizeConfig(config) {
  return {
    version: config.version,
    defaults: { ...config.defaults },
    fields: config.fields.map((field) => {
      const { sql: _sql, ...rest } = field;
      return {
        ...rest,
        args: field.args || [],
        hasArgs: (field.args || []).length > 0,
      };
    }),
  };
}
