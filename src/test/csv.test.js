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
    {
      id: 'date',
      label: '日付',
      isParameter: true,
      displayOrder: 1,
      dataType: 'date',
      type: 'calendar',
      dropdownId: null,
      optionLabels: null,
      nullable: false,
    },
    {
      id: 'factoryCd',
      label: '工場',
      isParameter: true,
      displayOrder: 2,
      dataType: 'varchar',
      type: 'dropdown',
      dropdownId: 'D_KOUJYO',
      optionLabels: null,
      nullable: false,
    },
    {
      id: 'HINBAN',
      label: '品番',
      isParameter: true,
      displayOrder: 3,
      dataType: 'varchar',
      type: 'multiSelect',
      dropdownId: 'D_HINBAN',
      optionLabels: null,
      nullable: false,
    },
    {
      id: 'HINMEI',
      label: '品名',
      isParameter: false,
      displayOrder: 4,
      dataType: 'varchar',
      type: 'multiSelect',
      dropdownId: 'D_HINBAN',
      optionLabels: null,
      nullable: false,
    },
    {
      id: 'onlyActive',
      label: '有効のみ',
      isParameter: true,
      displayOrder: 5,
      dataType: 'varchar',
      type: 'checkbox',
      dropdownId: null,
      optionLabels: ['yes', 'no'],
      nullable: false,
    },
  ],
  dimensions: [],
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

  it('ヘッダーはパラメータ項目のみで作る', () => {
    expect(buildHeader(config, 'param')).toBe('caseId,date,factoryCd,HINBAN,onlyActive');
    expect(buildHeader(config, 'label')).toBe('caseId,日付,工場,品番,有効のみ');
  });

  it('ラベル項目はCSVに含めない', () => {
    const row = {
      caseId: 'TC000001',
      values: {
        date: '2026/11/01',
        factoryCd: 'A',
        HINBAN: 'HIN001,HIN002',
        HINMEI: '部品1,部品2',
        onlyActive: 'Y',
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
        factoryCd: 'A',
        HINBAN: '',
        HINMEI: '',
        onlyActive: null,
      },
    };
    expect(buildCsvRow(row, config)).toBe('TC000001,2026/11/01,A,,');
  });

  it('BOMを持つ', () => {
    expect(CSV_BOM).toBe('\uFEFF');
  });
});
