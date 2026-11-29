/**
 * テスト用の設定・フェイク選択肢プロバイダ。
 */

import { buildConfigFromRows } from '../lib/config/build.js';

export const testDefaults = {
  dateFormat: 'yyyy/MM/dd',
  minDate: '2000/01/01',
  maxDate: '3000/01/01',
  emptyLabel: '(未選択)',
  maxCases: 100000,
  multiSelectEmpty: 'empty',
};

/**
 * @param {Record<string, any>} [overrides]
 * @returns {Record<string, any>}
 */
export function fieldRow(overrides = {}) {
  return {
    field_id: 'FIELD',
    label: '項目',
    is_parameter: 'Y',
    display_order: 1,
    field_type: 'checkbox',
    data_type: 'varchar',
    dropdown_id: null,
    option_labels: null,
    nullable: 0,
    ...overrides,
  };
}

/**
 * @param {Record<string, any>} [overrides]
 * @returns {Record<string, any>}
 */
export function dropdownRow(overrides = {}) {
  return {
    dropdown_id: 'D',
    dropdown_name: null,
    option_sql: 'SELECT 1 AS FIELD',
    arg_field_ids: null,
    ...overrides,
  };
}

/**
 * @returns {{fields: Record<string, any>[], dropdowns: Record<string, any>[]}}
 */
export function makeTestRows() {
  return {
    fields: [
      fieldRow({
        field_id: 'ST_BI',
        label: '開始日',
        display_order: 1,
        field_type: 'calendar',
        data_type: 'date',
      }),
      fieldRow({
        field_id: 'KOUJYO_CD',
        label: '工場CD',
        display_order: 2,
        field_type: 'dropdown',
        data_type: 'varchar',
        dropdown_id: 'D_KOUJYO',
      }),
      fieldRow({
        field_id: 'KOUJYO',
        label: '工場名',
        is_parameter: null,
        display_order: 3,
        field_type: 'dropdown',
        data_type: 'varchar',
        dropdown_id: 'D_KOUJYO',
      }),
      fieldRow({
        field_id: 'HINBAN',
        label: '品番',
        display_order: 4,
        field_type: 'multiSelect',
        data_type: 'varchar',
        dropdown_id: 'D_HINBAN',
        nullable: 1,
      }),
      fieldRow({
        field_id: 'HINMEI',
        label: '品名',
        is_parameter: null,
        display_order: 5,
        field_type: 'multiSelect',
        data_type: 'varchar',
        dropdown_id: 'D_HINBAN',
      }),
      fieldRow({
        field_id: 'CHK',
        label: 'チェックボックス',
        display_order: 6,
        field_type: 'checkbox',
        data_type: 'varchar',
        option_labels: 'yes,no',
      }),
      fieldRow({
        field_id: 'RAD',
        label: 'ラジオボタン',
        display_order: 7,
        field_type: 'radio(3)',
        data_type: 'varchar',
        option_labels: 'A,B,C',
      }),
    ],
    dropdowns: [
      dropdownRow({
        dropdown_id: 'D_KOUJYO',
        dropdown_name: '工場一覧',
        option_sql: 'SELECT KOUJYO_CD, KOUJYO FROM M_KOUJYO',
      }),
      dropdownRow({
        dropdown_id: 'D_HINBAN',
        dropdown_name: '品番一覧',
        option_sql:
          'SELECT HINBAN, HINMEI FROM M_HINBAN WHERE KOUJYO_CD = @KOUJYO_CD',
        arg_field_ids: 'KOUJYO_CD',
      }),
    ],
  };
}

/**
 * @returns {import('../types.js').AppConfig}
 */
export function makeTestConfig() {
  const { fields, dropdowns } = makeTestRows();
  return buildConfigFromRows(fields, dropdowns, { ...testDefaults });
}

/**
 * 一発版（工場＋保管場所が同じドロップダウン）の設定。
 * @returns {import('../types.js').AppConfig}
 */
export function makeOneShotConfig() {
  const fields = [
    fieldRow({
      field_id: 'KOUJYO_CD',
      label: '工場CD',
      display_order: 1,
      field_type: 'dropdown',
      data_type: 'varchar',
      dropdown_id: 'D_ALL',
    }),
    fieldRow({
      field_id: 'KOUJYO',
      label: '工場名',
      is_parameter: null,
      display_order: 2,
      field_type: 'dropdown',
      data_type: 'varchar',
      dropdown_id: 'D_ALL',
    }),
    fieldRow({
      field_id: 'HKN_CD',
      label: '保管場所CD',
      display_order: 3,
      field_type: 'dropdown',
      data_type: 'varchar',
      dropdown_id: 'D_ALL',
    }),
    fieldRow({
      field_id: 'HKN',
      label: '保管場所名',
      is_parameter: null,
      display_order: 4,
      field_type: 'dropdown',
      data_type: 'varchar',
      dropdown_id: 'D_ALL',
    }),
  ];

  const dropdowns = [
    dropdownRow({
      dropdown_id: 'D_ALL',
      dropdown_name: '工場＋保管場所',
      option_sql: 'SELECT KOUJYO_CD, KOUJYO, HKN_CD, HKN FROM M_HKN',
    }),
  ];

  return buildConfigFromRows(fields, dropdowns, { ...testDefaults });
}

/**
 * 共有複数選択の設定。
 * @returns {import('../types.js').AppConfig}
 */
export function makeSharedMultiConfig() {
  const fields = [
    fieldRow({
      field_id: 'HINBAN',
      label: '品番',
      display_order: 1,
      field_type: 'multiSelect',
      data_type: 'varchar',
      dropdown_id: 'D_MULTI',
    }),
    fieldRow({
      field_id: 'HINMEI',
      label: '品名',
      is_parameter: null,
      display_order: 2,
      field_type: 'multiSelect',
      data_type: 'varchar',
      dropdown_id: 'D_MULTI',
    }),
    fieldRow({
      field_id: 'CHK',
      label: 'チェックボックス',
      display_order: 3,
      field_type: 'checkbox',
      data_type: 'varchar',
    }),
  ];

  const dropdowns = [
    dropdownRow({
      dropdown_id: 'D_MULTI',
      dropdown_name: '品番一覧',
      option_sql: 'SELECT HINBAN, HINMEI FROM M_HINBAN',
    }),
  ];

  return buildConfigFromRows(fields, dropdowns, { ...testDefaults });
}

/**
 * ラジオのみの設定（ペアワイズ用）。
 * @returns {import('../types.js').AppConfig}
 */
export function makeRadioConfig() {
  const fields = [
    fieldRow({
      field_id: 'A',
      label: 'A',
      display_order: 1,
      field_type: 'radio(2)',
      data_type: 'varchar',
      option_labels: '0,1',
    }),
    fieldRow({
      field_id: 'B',
      label: 'B',
      display_order: 2,
      field_type: 'radio(3)',
      data_type: 'varchar',
      option_labels: '0,1,2',
    }),
    fieldRow({
      field_id: 'C',
      label: 'C',
      display_order: 3,
      field_type: 'radio(2)',
      data_type: 'varchar',
      option_labels: '0,1',
    }),
  ];
  return buildConfigFromRows(fields, [], { ...testDefaults });
}

/**
 * @param {import('../types.js').DimensionConfig} dimension
 * @param {Object.<string, string|null>} values
 * @returns {import('../types.js').Option}
 */
export function makeOption(dimension, values) {
  const key = JSON.stringify(
    dimension.keyFieldIds.map((fieldId) => [fieldId, values[fieldId] ?? null]),
  );
  const labelParts = dimension.labelFieldIds
    .map((fieldId) => values[fieldId] ?? '')
    .filter((value) => value !== '');
  const parameterParts = dimension.parameterFieldIds
    .map((fieldId) => values[fieldId] ?? '')
    .filter((value) => value !== '');
  const label =
    labelParts.length > 0
      ? labelParts.join(' / ')
      : parameterParts.length > 0
        ? parameterParts.join(' / ')
        : key;
  return { value: key, label, values };
}

/**
 * @param {import('../types.js').DimensionConfig} dimension
 * @param {Object.<string, string|null>} argValues
 * @returns {Promise<import('../types.js').OptionResult>}
 */
export async function fakeOptionProvider(dimension, argValues) {
  if (dimension.id === 'dd:D_KOUJYO') {
    return {
      options: [
        makeOption(dimension, { KOUJYO_CD: 'A', KOUJYO: 'A工場' }),
        makeOption(dimension, { KOUJYO_CD: 'B', KOUJYO: 'B工場' }),
      ],
      truncated: false,
      warnings: [],
    };
  }

  if (dimension.id === 'dd:D_HINBAN') {
    if (argValues.KOUJYO_CD === 'A') {
      return {
        options: [
          makeOption(dimension, { HINBAN: 'H001', HINMEI: '部品1' }),
          makeOption(dimension, { HINBAN: 'H002', HINMEI: '部品2' }),
        ],
        truncated: false,
        warnings: [],
      };
    }
    if (argValues.KOUJYO_CD === 'B') {
      return {
        options: [makeOption(dimension, { HINBAN: 'H101', HINMEI: '部品101' })],
        truncated: false,
        warnings: [],
      };
    }
    return { options: [], truncated: false, warnings: [] };
  }

  if (dimension.id === 'dd:D_ALL') {
    return {
      options: [
        makeOption(dimension, {
          KOUJYO_CD: 'A',
          KOUJYO: 'A工場',
          HKN_CD: '01',
          HKN: '棚1',
        }),
        makeOption(dimension, {
          KOUJYO_CD: 'A',
          KOUJYO: 'A工場',
          HKN_CD: '02',
          HKN: '棚2',
        }),
        makeOption(dimension, {
          KOUJYO_CD: 'B',
          KOUJYO: 'B工場',
          HKN_CD: '03',
          HKN: '棚3',
        }),
      ],
      truncated: false,
      warnings: [],
    };
  }

  if (dimension.id === 'dd:D_MULTI') {
    return {
      options: [
        makeOption(dimension, { HINBAN: 'H001', HINMEI: '部品1' }),
        makeOption(dimension, { HINBAN: 'H002', HINMEI: '部品2' }),
        makeOption(dimension, { HINBAN: 'H003', HINMEI: '部品3' }),
      ],
      truncated: false,
      warnings: [],
    };
  }

  throw new Error(`unexpected option request: ${dimension.id}`);
}

/**
 * @param {import('../types.js').AppConfig} config
 * @param {(dimension: import('../types.js').DimensionConfig, argValues: Object.<string, string|null>) => Promise<import('../types.js').OptionResult>} [provider]
 * @returns {import('../types.js').EngineContext}
 */
export function makeContext(config, provider = fakeOptionProvider) {
  return {
    config,
    optionProvider: provider,
    candidateCache: new Map(),
    countCache: new Map(),
    warnings: new Set(),
  };
}
