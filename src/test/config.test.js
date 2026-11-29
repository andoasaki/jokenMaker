import { describe, expect, it } from 'vitest';
import { buildConfigFromRows } from '../lib/config/build.js';
import { sanitizeConfig } from '../lib/config/sanitize.js';
import { ConfigError } from '../lib/errors.js';
import {
  fieldRow,
  dropdownRow,
  makeOneShotConfig,
  makeSharedMultiConfig,
  makeTestConfig,
  makeTestRows,
  testDefaults,
} from './fixtures.js';

function build(rows) {
  return buildConfigFromRows(rows.fields, rows.dropdowns, { ...testDefaults });
}

describe('config build', () => {
  it('パラメータ項目とラベル項目を読み込む', () => {
    const config = makeTestConfig();

    expect(config.fields.map((field) => field.id)).toEqual([
      'ST_BI',
      'KOUJYO_CD',
      'KOUJYO',
      'HINBAN',
      'HINMEI',
      'CHK',
      'RAD',
    ]);

    const factory = config.fields.find((field) => field.id === 'KOUJYO');
    expect(factory.isParameter).toBe(false);
    expect(factory.dropdownId).toBe('D_KOUJYO');

    const rad = config.dimensions.find((dimension) => dimension.id === 'RAD');
    expect(rad.options.map((option) => option.value)).toEqual(['0', '1', '2']);
    expect(rad.options.map((option) => option.label)).toEqual(['A', 'B', 'C']);

    const chk = config.fields.find((field) => field.id === 'CHK');
    expect(chk.optionLabels).toEqual(['yes', 'no']);
  });

  it('共有ドロップダウンを1ディメンションにグループ化する', () => {
    const config = makeTestConfig();

    const factory = config.dimensions.find((dimension) => dimension.id === 'dd:D_KOUJYO');
    expect(factory.kind).toBe('dropdownGroup');
    expect(factory.type).toBe('dropdown');
    expect(factory.parameterFieldIds).toEqual(['KOUJYO_CD']);
    expect(factory.labelFieldIds).toEqual(['KOUJYO']);
    expect(factory.keyFieldIds).toEqual(['KOUJYO_CD']);
    expect(factory.nullable).toBe(false);
    expect(factory.args).toEqual([]);

    const hinban = config.dimensions.find((dimension) => dimension.id === 'dd:D_HINBAN');
    expect(hinban.type).toBe('multiSelect');
    expect(hinban.parameterFieldIds).toEqual(['HINBAN']);
    expect(hinban.labelFieldIds).toEqual(['HINMEI']);
    expect(hinban.nullable).toBe(true);
    expect(hinban.args).toEqual([
      { name: 'KOUJYO_CD', from: 'KOUJYO_CD', type: 'varchar' },
    ]);
  });

  it('複合キーは表示順ではなく field_id 順で正規化する', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    expect(group.parameterFieldIds).toEqual(['KOUJYO_CD', 'HKN_CD']);
    expect(group.keyFieldIds).toEqual(['HKN_CD', 'KOUJYO_CD']);
    expect(group.labelFieldIds).toEqual(['KOUJYO', 'HKN']);
  });

  it('複数選択の共有グループも1ディメンションにする', () => {
    const config = makeSharedMultiConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_MULTI');
    expect(group.type).toBe('multiSelect');
    expect(group.parameterFieldIds).toEqual(['HINBAN']);
    expect(group.labelFieldIds).toEqual(['HINMEI']);
  });

  it('クライアント向け設定からSQLを除去する', () => {
    const sanitized = sanitizeConfig(makeOneShotConfig());
    for (const dimension of sanitized.dimensions) {
      expect(Object.prototype.hasOwnProperty.call(dimension, 'sql')).toBe(false);
    }
    const group = sanitized.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');
    expect(group.hasArgs).toBe(false);
    expect(group.parameterFieldIds).toEqual(['KOUJYO_CD', 'HKN_CD']);
    expect(group.labelFieldIds).toEqual(['KOUJYO', 'HKN']);
    const field = sanitized.fields.find((item) => item.id === 'KOUJYO');
    expect(field.isParameter).toBe(false);
  });

  it('field_id の重複はエラー', () => {
    const rows = makeTestRows();
    rows.fields[1].field_id = 'ST_BI';
    expect(() => build(rows)).toThrow(ConfigError);
  });

  it('dropdown_id の重複はエラー', () => {
    const rows = makeTestRows();
    rows.dropdowns.push({ ...rows.dropdowns[0] });
    expect(() => build(rows)).toThrow(ConfigError);
  });

  it('同じグループに dropdown と multiSelect が混在するとエラー', () => {
    const rows = makeTestRows();
    rows.fields[2].field_type = 'multiSelect';
    expect(() => build(rows)).toThrow(/混在/);
  });

  it('ラベル項目は dropdown / multiSelect グループのみ', () => {
    const rows = makeTestRows();
    rows.fields.push(
      fieldRow({
        field_id: 'LABEL_ONLY',
        label: '表示のみ',
        is_parameter: null,
        display_order: 8,
        field_type: 'checkbox',
      }),
    );
    expect(() => build(rows)).toThrow(/ラベル項目/);
  });

  it('非ドロップダウン項目に dropdown_id は指定できない', () => {
    const rows = makeTestRows();
    rows.fields[5].dropdown_id = 'D_KOUJYO';
    expect(() => build(rows)).toThrow(/dropdown_id/);
  });

  it('dropdown_id の参照先がない場合はエラー', () => {
    const rows = makeTestRows();
    rows.fields[1].dropdown_id = 'D_UNKNOWN';
    expect(() => build(rows)).toThrow(/設定がありません/);
  });

  it('自己依存はエラー', () => {
    const rows = makeTestRows();
    rows.dropdowns[1].arg_field_ids = 'HINBAN';
    expect(() => build(rows)).toThrow(/自身の項目/);
  });

  it('ラベル項目を引数にするとエラー', () => {
    const rows = makeTestRows();
    rows.dropdowns[1].arg_field_ids = 'KOUJYO';
    expect(() => build(rows)).toThrow(/パラメータ項目ではありません/);
  });

  it('パラメータ項目の nullable 不一致はエラー', () => {
    const rows = {
      fields: [
        fieldRow({
          field_id: 'A',
          field_type: 'dropdown',
          dropdown_id: 'D',
          nullable: 0,
        }),
        fieldRow({
          field_id: 'B',
          field_type: 'dropdown',
          dropdown_id: 'D',
          nullable: 1,
        }),
      ],
      dropdowns: [dropdownRow({ dropdown_id: 'D' })],
    };
    expect(() => build(rows)).toThrow(/nullable/);
  });

  it('ラベルの個数が不正な場合はエラー', () => {
    const rows = makeTestRows();
    rows.fields[6].option_labels = 'A';
    expect(() => build(rows)).toThrow(/2〜4/);
  });

  it('radio(n) とラベル数が一致しない場合はエラー', () => {
    const rows = makeTestRows();
    rows.fields[6].field_type = 'radio(2)';
    expect(() => build(rows)).toThrow(/一致しません/);
  });

  it('選択肢SQLがSELECT以外の場合はエラー', () => {
    const rows = makeTestRows();
    rows.dropdowns[0].option_sql = 'UPDATE M_KOUJYO SET X = 1';
    expect(() => build(rows)).toThrow(ConfigError);
  });

  it('必須列が不足している場合はエラー', () => {
    const rows = makeTestRows();
    delete rows.fields[0].is_parameter;
    expect(() => build(rows)).toThrow(/is_parameter/);
  });
});
