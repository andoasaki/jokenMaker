import { describe, expect, it } from 'vitest';
import { buildOptionsFromRows } from '../lib/db/select.js';
import { DbError, SpecError } from '../lib/errors.js';
import { makeOneShotConfig, makeSharedMultiConfig } from './fixtures.js';

describe('option rows', () => {
  it('列順に依存せず、field_id と同名の列から値を取得する', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    const result = buildOptionsFromRows(group, [
      { KOUJYO_CD: 'A', HKN_CD: '01', HKN: '棚1', KOUJYO: 'A工場' },
      { HKN: '棚3', KOUJYO_CD: 'B', KOUJYO: 'B工場', HKN_CD: '03' },
    ]);

    expect(result.options).toHaveLength(2);
    expect(result.options[0].value).toBe('[["HKN_CD","01"],["KOUJYO_CD","A"]]');
    expect(result.options[0].label).toBe('A工場 / 棚1');
    expect(result.options[0].values).toEqual({
      KOUJYO_CD: 'A',
      KOUJYO: 'A工場',
      HKN_CD: '01',
      HKN: '棚1',
    });
    expect(result.warnings).toEqual([]);
  });

  it('必要な列が不足している場合はエラー', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    expect(() =>
      buildOptionsFromRows(group, [
        { KOUJYO_CD: 'A', KOUJYO: 'A工場', HKN_CD: '01' },
      ]),
    ).toThrow(/必要な列/);
  });

  it('パラメータ列がNULLの場合はエラー', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    expect(() =>
      buildOptionsFromRows(group, [
        { KOUJYO_CD: null, KOUJYO: 'A工場', HKN_CD: '01', HKN: '棚1' },
      ]),
    ).toThrow(DbError);
  });

  it('ラベル列がNULLの場合は空文字として扱う', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    const result = buildOptionsFromRows(group, [
      { KOUJYO_CD: 'A', KOUJYO: null, HKN_CD: '01', HKN: null },
    ]);
    expect(result.options[0].label).toBe('A / 01');
    expect(result.options[0].values.KOUJYO).toBe('');
  });

  it('複合キーが重複する場合は1件にまとめ、警告する', () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');

    const result = buildOptionsFromRows(group, [
      { KOUJYO_CD: 'A', KOUJYO: 'A工場', HKN_CD: '01', HKN: '棚1' },
      { KOUJYO_CD: 'A', KOUJYO: 'A工場（別名）', HKN_CD: '01', HKN: '棚1' },
    ]);

    expect(result.options).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/重複/);
  });

  it('複数選択グループの値にカンマが含まれる場合はエラー', () => {
    const config = makeSharedMultiConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_MULTI');

    expect(() =>
      buildOptionsFromRows(group, [{ HINBAN: 'H001,H002', HINMEI: '部品' }]),
    ).toThrow(SpecError);
  });

  it('複数選択グループは各項目の値を保持する', () => {
    const config = makeSharedMultiConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_MULTI');

    const result = buildOptionsFromRows(group, [
      { HINBAN: 'H001', HINMEI: '部品1' },
      { HINMEI: '部品2', HINBAN: 'H002' },
    ]);

    expect(result.options).toHaveLength(2);
    expect(result.options[0].value).toBe('[["HINBAN","H001"]]');
    expect(result.options[0].label).toBe('部品1');
    expect(result.options[0].values).toEqual({ HINBAN: 'H001', HINMEI: '部品1' });
  });
});
