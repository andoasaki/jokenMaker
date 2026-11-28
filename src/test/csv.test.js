import { describe, expect, it } from 'vitest';
import {
  buildCsvRow,
  buildHeader,
  csvEscape,
  CSV_BOM,
} from '../lib/csv/serialize.js';

const config = {
  version: 1,
  defaults: {
    dateFormat: 'yyyy/MM/dd',
    minDate: '2000/01/01',
    maxDate: '3000/01/01',
    emptyLabel: '(未選択)',
    maxCases: 100000,
  },
  fields: [
    { id: 'date', label: '日付', param: 'date', type: 'calendar' },
    { id: 'factory', label: '工場', param: 'factoryCd', type: 'dropdown' },
    { id: 'part', label: '品番', param: 'HINBAN', type: 'multiSelect' },
    { id: 'flag', label: '有効のみ', param: 'onlyActive', type: 'checkbox' },
  ],
};

describe('csv', () => {
  it('カンマ・引用符・改行をエスケープする', () => {
    expect(csvEscape('abc')).toBe('abc');
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('a"b')).toBe('"a""b"');
    expect(csvEscape('a\nb')).toBe('"a\nb"');
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });

  it('ヘッダーをパラメータ名または表示名で作る', () => {
    expect(buildHeader(config, 'param')).toBe('caseId,date,factoryCd,HINBAN,onlyActive');
    expect(buildHeader(config, 'label')).toBe('caseId,日付,工場,品番,有効のみ');
  });

  it('複数選択のカンマをクォートする', () => {
    const row = {
      caseId: 'TC000001',
      values: {
        date: '2026/11/01',
        factory: 'A',
        part: 'HIN001,HIN002',
        flag: 'Y',
      },
    };
    expect(buildCsvRow(row, config)).toBe(
      'TC000001,2026/11/01,A,"HIN001,HIN002",Y',
    );
  });

  it('NULLは空セルにする', () => {
    const row = {
      caseId: 'TC000001',
      values: {
        date: '2026/11/01',
        factory: 'A',
        part: '',
        flag: null,
      },
    };
    expect(buildCsvRow(row, config)).toBe('TC000001,2026/11/01,A,,');
  });

  it('BOMを持つ', () => {
    expect(CSV_BOM).toBe('\uFEFF');
  });
});
