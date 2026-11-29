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
    fields: config.fields.map((field) => ({
      id: field.id,
      label: field.label,
      isParameter: field.isParameter,
      displayOrder: field.displayOrder,
      dataType: field.dataType,
      type: field.type,
      dropdownId: field.dropdownId,
      optionLabels: field.optionLabels,
      nullable: field.nullable,
      options: field.options || undefined,
    })),
    dimensions: config.dimensions.map((dimension) => ({
      id: dimension.id,
      kind: dimension.kind,
      type: dimension.type,
      label: dimension.label,
      fieldIds: [...dimension.fieldIds],
      parameterFieldIds: [...dimension.parameterFieldIds],
      labelFieldIds: [...dimension.labelFieldIds],
      keyFieldIds: [...dimension.keyFieldIds],
      nullable: dimension.nullable,
      dropdownId: dimension.dropdownId || null,
      dropdownName: dimension.dropdownName || null,
      hasArgs: (dimension.args || []).length > 0,
      args: (dimension.args || []).map((arg) => ({
        name: arg.name,
        from: arg.from,
        type: arg.type,
      })),
      options: dimension.options || undefined,
    })),
  };
}
