/**
 * テスト用の設定・フェイク選択肢プロバイダ。
 */

export const testDefaults = {
  dateFormat: 'yyyy/MM/dd',
  minDate: '2000/01/01',
  maxDate: '3000/01/01',
  emptyLabel: '(未選択)',
  maxCases: 100000,
  multiSelectEmpty: 'empty',
};

/**
 * resolve/count/pairwise テスト用の設定。
 * 本番の設定検証は通さず、依存関係の確認に必要な形だけ持たせる。
 */
export function makeTestConfig() {
  return {
    version: 1,
    defaults: { ...testDefaults },
    fields: [
      {
        id: 'date',
        label: '日付',
        param: 'date',
        type: 'calendar',
        nullable: false,
        args: [],
      },
      {
        id: 'factory',
        label: '工場',
        param: 'factoryCd',
        type: 'dropdown',
        nullable: true,
        args: [],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'part',
        label: '品番',
        param: 'HINBAN',
        type: 'multiSelect',
        nullable: false,
        args: [{ name: 'factoryCd', from: 'factory', type: 'string' }],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'kbn',
        label: '区分',
        param: 'kbn',
        type: 'radio',
        nullable: false,
        args: [],
        options: [
          { value: '0', label: '通常' },
          { value: '1', label: '特別' },
        ],
      },
    ],
  };
}

/**
 * @param {import('../types.js').FieldConfig} field
 * @param {Object.<string, string|null>} argValues
 * @returns {Promise<import('../types.js').OptionResult>}
 */
export async function fakeOptionProvider(field, argValues) {
  if (field.id === 'factory') {
    return {
      options: [
        { value: 'A', label: 'A工場' },
        { value: 'B', label: 'B工場' },
      ],
      truncated: false,
    };
  }

  if (field.id === 'part') {
    if (argValues.factoryCd === 'A') {
      return {
        options: [
          { value: 'P1', label: '品番1' },
          { value: 'P2', label: '品番2' },
        ],
        truncated: false,
      };
    }
    if (argValues.factoryCd === 'B') {
      return {
        options: [{ value: 'P3', label: '品番3' }],
        truncated: false,
      };
    }
    return { options: [], truncated: false };
  }

  throw new Error(`unexpected option request: ${field.id}`);
}

/**
 * @param {import('../types.js').AppConfig} config
 * @param {(field: import('../types.js').FieldConfig, argValues: Object.<string, string|null>) => Promise<import('../types.js').OptionResult>} [provider]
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
