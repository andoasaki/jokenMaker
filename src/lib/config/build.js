/**
 * 設定用テーブルの行から内部設定（項目＋ディメンション）を構築する。
 */

import { ConfigError } from '../errors.js';
import { assertReadOnlySql } from './sql.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').Defaults} Defaults */

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function parseFlag(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value).trim().toUpperCase();
  return text === 'Y' || text === '1' || text === 'TRUE';
}

/**
 * @param {Record<string, any>} row
 * @param {string} name
 * @returns {boolean}
 */
function hasColumn(row, name) {
  if (Object.prototype.hasOwnProperty.call(row, name)) return true;
  const lower = name.toLowerCase();
  return Object.keys(row).some((key) => key.toLowerCase() === lower);
}

/**
 * @param {Record<string, any>} row
 * @param {string} name
 * @returns {any}
 */
function getColumn(row, name) {
  if (Object.prototype.hasOwnProperty.call(row, name)) return row[name];
  const lower = name.toLowerCase();
  const key = Object.keys(row).find((item) => item.toLowerCase() === lower);
  return key === undefined ? undefined : row[key];
}

/**
 * @param {Record<string, any>} row
 * @param {string} name
 * @param {string} context
 * @returns {any}
 */
function requireColumn(row, name, context) {
  if (!hasColumn(row, name)) {
    throw new ConfigError(`${context}: 必須列「${name}」がありません`);
  }
  return getColumn(row, name);
}

/**
 * @param {unknown} value
 * @param {string} context
 * @returns {'checkbox'|'calendar'|'radio'|'dropdown'|'multiSelect'}
 */
function normalizeFieldType(value, context) {
  const text = String(value ?? '').trim().toLowerCase();
  if (text === 'radio' || /^radio\s*\(\s*\d+\s*\)$/.test(text)) return 'radio';
  if (text === 'multi' || text === 'multiselect' || text === 'multi_select') return 'multiSelect';
  if (text === 'checkbox' || text === 'calendar' || text === 'dropdown') return text;
  throw new ConfigError(`${context}: 未対応の操作型です: ${String(value)}`);
}

/**
 * @param {unknown} value
 * @param {string} context
 * @returns {'varchar'|'date'|'decimal'}
 */
function normalizeDataType(value, context) {
  const text = String(value ?? '').trim().toLowerCase();
  if (['string', 'varchar', 'nvarchar', 'char', 'nchar'].includes(text)) return 'varchar';
  if (['date', 'datetime', 'datetime2', 'smalldatetime'].includes(text)) return 'date';
  if (
    ['int', 'integer', 'bigint', 'smallint', 'tinyint', 'decimal', 'numeric', 'number', 'float', 'real', 'money', 'smallmoney'].includes(
      text,
    )
  ) {
    return 'decimal';
  }
  throw new ConfigError(`${context}: 未対応のデータ型です: ${String(value)}`);
}

/**
 * @param {unknown} value
 * @returns {string[]|null}
 */
function splitLabels(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * @param {Record<string, any>} row
 * @param {number} index
 * @returns {FieldConfig}
 */
function normalizeFieldRow(row, index) {
  const context = `検索条件項目 ${index + 1}行目`;

  const id = String(requireColumn(row, 'field_id', context)).trim();
  if (!id) throw new ConfigError(`${context}: field_id が空です`);
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(id)) {
    throw new ConfigError(
      `${context}: field_id は英数字・アンダースコアで指定してください: ${id}`,
    );
  }

  const label = String(requireColumn(row, 'label', context)).trim();
  if (!label) throw new ConfigError(`${context}: label が空です`);

  const isParameter = parseFlag(requireColumn(row, 'is_parameter', context));

  const displayOrderValue = Number(requireColumn(row, 'display_order', context));
  if (!Number.isFinite(displayOrderValue)) {
    throw new ConfigError(`${context}: display_order が数値ではありません`);
  }

  const rawFieldType = String(requireColumn(row, 'field_type', context)).trim();
  const radioCountMatch = /^radio\s*\(\s*(\d+)\s*\)$/i.exec(rawFieldType);
  const radioCount = radioCountMatch ? Number(radioCountMatch[1]) : null;
  const type = normalizeFieldType(rawFieldType, context);
  const dataType = normalizeDataType(requireColumn(row, 'data_type', context), context);

  const rawDropdownId = getColumn(row, 'dropdown_id');
  const dropdownId =
    rawDropdownId === null || rawDropdownId === undefined || String(rawDropdownId).trim() === ''
      ? null
      : String(rawDropdownId).trim();

  const optionLabels = splitLabels(getColumn(row, 'option_labels'));
  const nullable = parseFlag(getColumn(row, 'nullable'));

  if (type === 'calendar' && dataType !== 'date') {
    throw new ConfigError(`${context}: カレンダーの data_type は date にしてください`);
  }

  /** @type {FieldConfig} */
  const field = {
    id,
    label,
    isParameter,
    displayOrder: Math.trunc(displayOrderValue),
    dataType,
    type,
    dropdownId,
    optionLabels,
    nullable,
  };

  if (type === 'radio') {
    if (!optionLabels || optionLabels.length < 2 || optionLabels.length > 4) {
      throw new ConfigError(`${context}: ラジオの option_labels は2〜4個にしてください`);
    }
    if (radioCount !== null) {
      if (radioCount < 2 || radioCount > 4) {
        throw new ConfigError(`${context}: ラジオの選択肢数は2〜4にしてください`);
      }
      if (radioCount !== optionLabels.length) {
        throw new ConfigError(
          `${context}: radio(${radioCount}) と option_labels の数（${optionLabels.length}）が一致しません`,
        );
      }
    }
    field.options = optionLabels.map((item, optionIndex) => ({
      value: String(optionIndex),
      label: item,
    }));
  }

  return field;
}

/**
 * @param {Record<string, any>} row
 * @param {number} index
 * @returns {{dropdownId: string, dropdownName: string|null, optionSql: string, argFieldIds: string[]}}
 */
function normalizeDropdownRow(row, index) {
  const context = `ドロップダウン設定 ${index + 1}行目`;
  const dropdownId = String(requireColumn(row, 'dropdown_id', context)).trim();
  if (!dropdownId) throw new ConfigError(`${context}: dropdown_id が空です`);

  const optionSql = String(requireColumn(row, 'option_sql', context)).trim();
  if (!optionSql) throw new ConfigError(`${context}: option_sql が空です`);
  try {
    assertReadOnlySql(optionSql, `${context}（${dropdownId}）`, { allowMultiple: false });
  } catch (error) {
    throw new ConfigError(error instanceof Error ? error.message : String(error));
  }

  const rawName = getColumn(row, 'dropdown_name');
  const dropdownName =
    rawName === null || rawName === undefined || String(rawName).trim() === ''
      ? null
      : String(rawName).trim();

  const rawArgs = getColumn(row, 'arg_field_ids');
  /** @type {string[]} */
  const argFieldIds = [];
  if (rawArgs !== null && rawArgs !== undefined) {
    const seen = new Set();
    for (const item of String(rawArgs).split(',')) {
      const id = item.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      argFieldIds.push(id);
    }
  }

  return { dropdownId, dropdownName, optionSql, argFieldIds };
}

/**
 * @param {FieldConfig} field
 * @returns {'varchar'|'decimal'|'date'}
 */
function deriveArgType(field) {
  if (field.type === 'calendar') return 'date';
  if (field.type === 'multiSelect') return 'varchar';
  if (field.type === 'checkbox' || field.type === 'radio') return 'varchar';
  return field.dataType;
}

/**
 * @param {DimensionConfig[]} dimensions
 * @param {Map<string, DimensionConfig>} dimensionByFieldId
 */
function assertNoCycles(dimensions, dimensionByFieldId) {
  /** @type {Map<string, string[]>} */
  const deps = new Map();
  for (const dimension of dimensions) {
    /** @type {Set<string>} */
    const parents = new Set();
    for (const arg of dimension.args || []) {
      const parent = dimensionByFieldId.get(arg.from);
      if (!parent) {
        throw new ConfigError(
          `ディメンション「${dimension.label}」: 引数「${arg.name}」の参照先が見つかりません`,
        );
      }
      parents.add(parent.id);
    }
    deps.set(dimension.id, [...parents]);
  }

  /** @type {Map<string, 0|1|2>} */
  const state = new Map();
  /** @type {string[]} */
  const stack = [];

  /**
   * @param {string} id
   * @returns {string[]|null}
   */
  function visit(id) {
    state.set(id, 1);
    stack.push(id);
    for (const parent of deps.get(id) || []) {
      if (state.get(parent) === 1) {
        const start = stack.indexOf(parent);
        return [...stack.slice(start), parent];
      }
      if (!state.get(parent)) {
        const cycle = visit(parent);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  }

  for (const dimension of dimensions) {
    if (!state.get(dimension.id)) {
      const cycle = visit(dimension.id);
      if (cycle) {
        throw new ConfigError(`依存関係が循環しています（${cycle.join(' → ')}）`);
      }
    }
  }
}

/**
 * @returns {Defaults}
 */
export function resolveDefaults() {
  const maxCasesValue = Number(process.env.MAX_CASES || 100_000);
  const maxCases =
    Number.isFinite(maxCasesValue) && maxCasesValue > 0 ? Math.trunc(maxCasesValue) : 100_000;
  const multiSelectEmpty = process.env.MULTI_SELECT_EMPTY === 'null' ? 'null' : 'empty';

  return {
    dateFormat: 'yyyy/MM/dd',
    minDate: '2000/01/01',
    maxDate: '3000/01/01',
    emptyLabel: '(未選択)',
    maxCases,
    multiSelectEmpty,
  };
}

/**
 * @param {Record<string, any>[]} fieldRows
 * @param {Record<string, any>[]} dropdownRows
 * @param {Defaults} [defaults]
 * @returns {AppConfig}
 */
export function buildConfigFromRows(fieldRows, dropdownRows, defaults = resolveDefaults()) {
  if (!Array.isArray(fieldRows)) {
    throw new ConfigError('設定SQLの1つ目の結果セットが配列ではありません');
  }
  if (!Array.isArray(dropdownRows)) {
    throw new ConfigError('設定SQLの2つ目の結果セットが配列ではありません');
  }
  if (fieldRows.length === 0) {
    throw new ConfigError('検索条件項目が0件です');
  }

  /** @type {FieldConfig[]} */
  const fields = fieldRows.map((row, index) => normalizeFieldRow(row, index));

  /** @type {Map<string, FieldConfig>} */
  const fieldById = new Map();
  for (const field of fields) {
    if (fieldById.has(field.id)) {
      throw new ConfigError(`field_id「${field.id}」が重複しています`);
    }
    fieldById.set(field.id, field);
  }

  /** @type {Map<string, ReturnType<typeof normalizeDropdownRow>>} */
  const dropdownById = new Map();
  dropdownRows.forEach((row, index) => {
    const dropdown = normalizeDropdownRow(row, index);
    if (dropdownById.has(dropdown.dropdownId)) {
      throw new ConfigError(`dropdown_id「${dropdown.dropdownId}」が重複しています`);
    }
    dropdownById.set(dropdown.dropdownId, dropdown);
  });

  // 項目とドロップダウンの整合性
  for (const field of fields) {
    const isDropdown = field.type === 'dropdown' || field.type === 'multiSelect';
    if (isDropdown) {
      if (!field.dropdownId) {
        throw new ConfigError(`項目「${field.label}」: dropdown_id がありません`);
      }
      if (!dropdownById.has(field.dropdownId)) {
        throw new ConfigError(
          `項目「${field.label}」: dropdown_id「${field.dropdownId}」の設定がありません`,
        );
      }
    } else {
      if (field.dropdownId) {
        throw new ConfigError(
          `項目「${field.label}」: ${field.type} に dropdown_id は指定できません`,
        );
      }
      if (!field.isParameter) {
        throw new ConfigError(
          `項目「${field.label}」: ラベル項目は dropdown / multiSelect のグループにのみ指定できます`,
        );
      }
    }
  }

  /** @type {Map<string, FieldConfig[]>} */
  const groups = new Map();
  for (const field of fields) {
    if (field.type !== 'dropdown' && field.type !== 'multiSelect') continue;
    const key = /** @type {string} */ (field.dropdownId);
    if (!groups.has(key)) groups.set(key, []);
    /** @type {FieldConfig[]} */ (groups.get(key)).push(field);
  }

  /** @type {DimensionConfig[]} */
  const dimensions = [];

  for (const [dropdownId, groupFieldsRaw] of groups) {
    const dropdown = /** @type {ReturnType<typeof normalizeDropdownRow>} */ (
      dropdownById.get(dropdownId)
    );
    const groupFields = [...groupFieldsRaw].sort(
      (a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id),
    );

    const types = new Set(groupFields.map((field) => field.type));
    if (types.size > 1) {
      throw new ConfigError(
        `ドロップダウン「${dropdownId}」: dropdown と multiSelect が混在しています`,
      );
    }

    const type = /** @type {'dropdown'|'multiSelect'} */ ([...types][0]);
    const parameterFields = groupFields.filter((field) => field.isParameter);
    const labelFields = groupFields.filter((field) => !field.isParameter);

    if (parameterFields.length === 0) {
      throw new ConfigError(
        `ドロップダウン「${dropdownId}」: パラメータ項目が1つもありません`,
      );
    }

    const nullableValues = new Set(parameterFields.map((field) => field.nullable));
    if (nullableValues.size > 1) {
      throw new ConfigError(
        `ドロップダウン「${dropdownId}」: パラメータ項目の nullable が一致していません（${parameterFields
          .map((field) => `${field.id}=${field.nullable}`)
          .join(', ')}）`,
      );
    }
    const nullable = parameterFields[0].nullable;

    /** @type {import('../../types.js').ArgConfig[]} */
    const args = [];
    for (const argId of dropdown.argFieldIds) {
      const parent = fieldById.get(argId);
      if (!parent) {
        throw new ConfigError(
          `ドロップダウン「${dropdownId}」: 引数「${argId}」の項目が存在しません`,
        );
      }
      if (!parent.isParameter) {
        throw new ConfigError(
          `ドロップダウン「${dropdownId}」: 引数「${argId}」はパラメータ項目ではありません`,
        );
      }
      if (groupFields.some((field) => field.id === argId)) {
        throw new ConfigError(
          `ドロップダウン「${dropdownId}」: 自身の項目「${argId}」を引数にすることはできません`,
        );
      }
      args.push({ name: argId, from: argId, type: deriveArgType(parent) });
    }

    const keyFieldIds = [...parameterFields]
      .sort(
        (a, b) =>
          a.id.toLowerCase().localeCompare(b.id.toLowerCase()) || a.id.localeCompare(b.id),
      )
      .map((field) => field.id);

    dimensions.push({
      id: `dd:${dropdownId}`,
      kind: 'dropdownGroup',
      type,
      label: dropdown.dropdownName || parameterFields.map((field) => field.label).join(' / '),
      fieldIds: groupFields.map((field) => field.id),
      parameterFieldIds: parameterFields.map((field) => field.id),
      labelFieldIds: labelFields.map((field) => field.id),
      keyFieldIds,
      nullable,
      dropdownId,
      dropdownName: dropdown.dropdownName,
      sql: dropdown.optionSql,
      args,
      fields: groupFields,
    });
  }

  for (const field of fields) {
    if (field.type === 'dropdown' || field.type === 'multiSelect') continue;
    dimensions.push({
      id: field.id,
      kind: 'field',
      type: field.type,
      label: field.label,
      fieldIds: [field.id],
      parameterFieldIds: [field.id],
      labelFieldIds: [],
      keyFieldIds: [field.id],
      nullable: field.nullable,
      options: field.type === 'radio' ? field.options : undefined,
      field,
      fields: [field],
    });
  }

  const minOrder = (dimension) =>
    Math.min(...dimension.fields.map((field) => field.displayOrder));
  dimensions.sort(
    (a, b) => minOrder(a) - minOrder(b) || a.id.localeCompare(b.id),
  );

  /** @type {Map<string, DimensionConfig>} */
  const dimensionByFieldId = new Map();
  for (const dimension of dimensions) {
    for (const fieldId of dimension.fieldIds) {
      if (dimensionByFieldId.has(fieldId)) {
        throw new ConfigError(`項目「${fieldId}」が複数のディメンションに属しています`);
      }
      dimensionByFieldId.set(fieldId, dimension);
    }
  }

  assertNoCycles(dimensions, dimensionByFieldId);

  fields.sort((a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id));

  return {
    version: 1,
    defaults,
    fields,
    dimensions,
  };
}
