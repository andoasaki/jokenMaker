import { describe, expect, it } from 'vitest';
import { sanitizeConfig } from '../lib/config/sanitize.js';
import { validateConfig } from '../lib/config/schema.js';
import { ConfigError } from '../lib/errors.js';
import { testDefaults } from './fixtures.js';

function validRaw() {
  return {
    version: 1,
    defaults: { ...testDefaults },
    fields: [
      {
        id: 'factory',
        label: '工場',
        param: 'factoryCd',
        type: 'dropdown',
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'part',
        label: '品番',
        param: 'HINBAN',
        type: 'multiSelect',
        args: [{ name: 'factoryCd', from: 'factory' }],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'category',
        label: '分類',
        param: 'BUNRUI',
        type: 'dropdown',
        args: [{ name: 'hinbanList', from: 'part' }],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'kbn',
        label: '区分',
        param: 'kbn',
        type: 'radio',
        options: [
          { value: '0', label: '通常' },
          { value: '1', label: '特別' },
        ],
      },
      { id: 'flag', label: 'フラグ', param: 'flag', type: 'checkbox' },
      { id: 'date', label: '日付', param: 'date', type: 'calendar' },
    ],
  };
}

describe('config validation', () => {
  it('正しい設定を読み込み、既定値を補完する', () => {
    const config = validateConfig(validRaw());
    expect(config.fields).toHaveLength(6);
    const part = config.fields.find((field) => field.id === 'part');
    expect(part.args).toHaveLength(1);
    expect(part.args[0].type).toBe('string');
    expect(part.nullable).toBe(false);
    const category = config.fields.find((field) => field.id === 'category');
    expect(category.args[0].type).toBe('string');
  });

  it('クライアント向け設定からSQLを除去する', () => {
    const config = validateConfig(validRaw());
    const sanitized = sanitizeConfig(config);
    for (const field of sanitized.fields) {
      expect(Object.prototype.hasOwnProperty.call(field, 'sql')).toBe(false);
    }
    const part = sanitized.fields.find((field) => field.id === 'part');
    expect(part.hasArgs).toBe(true);
  });

  it('ラジオの値が連番でない場合はエラー', () => {
    const raw = validRaw();
    raw.fields[3].options = [
      { value: '1', label: '特別' },
      { value: '0', label: '通常' },
    ];
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });

  it('引数型が親項目と合わない場合はエラー', () => {
    const raw = validRaw();
    raw.fields[1].args = [{ name: 'flag', from: 'flag', type: 'decimal' }];
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });

  it('依存関係が循環している場合はエラー', () => {
    const raw = validRaw();
    raw.fields.push(
      {
        id: 'x',
        label: 'X',
        param: 'x',
        type: 'dropdown',
        args: [{ name: 'y', from: 'y', type: 'string' }],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
      {
        id: 'y',
        label: 'Y',
        param: 'y',
        type: 'dropdown',
        args: [{ name: 'x', from: 'x', type: 'string' }],
        sql: 'SELECT 1 AS value, 1 AS label',
      },
    );
    try {
      validateConfig(raw);
      expect.fail('エラーになるはず');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect(error.details.some((detail) => detail.includes('循環'))).toBe(true);
    }
  });

  it('SELECT以外のSQLはエラー', () => {
    const raw = validRaw();
    raw.fields[0].sql = 'UPDATE M_FACTORY SET NAME = 1';
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });

  it('複数ステートメントはエラー', () => {
    const raw = validRaw();
    raw.fields[0].sql = 'SELECT 1 AS value, 1 AS label; SELECT 2';
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });

  it('ID・パラメータ名の重複はエラー', () => {
    const raw = validRaw();
    raw.fields[1].id = 'factory';
    expect(() => validateConfig(raw)).toThrow(ConfigError);

    const raw2 = validRaw();
    raw2.fields[1].param = 'factoryCd';
    expect(() => validateConfig(raw2)).toThrow(ConfigError);
  });

  it('参照先が存在しない場合はエラー', () => {
    const raw = validRaw();
    raw.fields[1].args[0].from = 'unknown';
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });

  it('ラジオの選択肢数が範囲外の場合はエラー', () => {
    const raw = validRaw();
    raw.fields[3].options = [{ value: '0', label: '通常' }];
    expect(() => validateConfig(raw)).toThrow(ConfigError);
  });
});
