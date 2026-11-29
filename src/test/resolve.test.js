import { describe, expect, it } from 'vitest';
import { buildConfigFromRows } from '../lib/config/build.js';
import { collectRows, countRows } from '../lib/enumerate/count.js';
import { buildPlan } from '../lib/enumerate/plan.js';
import { normalizeSpecs } from '../lib/enumerate/specs.js';
import {
  dropdownRow,
  fakeOptionProvider,
  fieldRow,
  makeContext,
  makeOption,
  makeOneShotConfig,
  makeSharedMultiConfig,
  makeTestConfig,
  makeTestRows,
  testDefaults,
} from './fixtures.js';

function baseSpecs(config) {
  return normalizeSpecs(config, {
    ST_BI: { mode: 'fixed', date: '2026/11/01' },
    'dd:D_KOUJYO': { mode: 'all', includeNull: false },
    'dd:D_HINBAN': {
      mode: 'multi',
      multi: {
        items: 'all',
        sizeMode: 'all',
        order: 'permutation',
        includeEmpty: false,
      },
    },
    CHK: { mode: 'all' },
    RAD: { mode: 'all' },
  });
}

describe('resolve/count', () => {
  it('依存関係をディメンション単位でトポロジカルソートする', () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const ids = plan.order.map((dimension) => dimension.id);
    expect(ids.indexOf('dd:D_KOUJYO')).toBeLessThan(ids.indexOf('dd:D_HINBAN'));
  });

  it('共有ドロップダウンと複数選択をディメンション単位で集計する', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    const ctx = makeContext(config);

    // 工場A: 品番 2行の順列 4通り、工場B: 1行 1通り → 5
    // 1 × 5 × CHK2 × RAD3 = 30
    expect(await countRows(plan, specs, ctx)).toBe(30n);
  });

  it('共有ドロップダウンのラベル項目も同じ行から設定する', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    const ctx = makeContext(config);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 10 });
    expect(rows).toHaveLength(10);
    expect(rows[0].values.KOUJYO_CD).toBe('A');
    expect(rows[0].values.KOUJYO).toBe('A工場');
    expect(rows[0].values.HINBAN).toBe('H001');
    expect(rows[0].values.HINMEI).toBe('部品1');
  });

  it('親がNULLで子が0行の場合、空選択がなければケースを作らない', async () => {
    const rows = makeTestRows();
    rows.fields[1].nullable = 1;
    const config = buildConfigFromRows(rows.fields, rows.dropdowns, { ...testDefaults });
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      ST_BI: { mode: 'fixed', date: '2026/11/01' },
      'dd:D_KOUJYO': { mode: 'all', includeNull: true },
      'dd:D_HINBAN': {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      },
      CHK: { mode: 'all' },
      RAD: { mode: 'all' },
    });
    const ctx = makeContext(config);

    // A:4, B:1, NULL:0 → 5 × 2 × 3 = 30
    expect(await countRows(plan, specs, ctx)).toBe(30n);
  });

  it('親がNULLで子が0行でも、空選択を含める場合は1ケース作る', async () => {
    const rows = makeTestRows();
    rows.fields[1].nullable = 1;
    const config = buildConfigFromRows(rows.fields, rows.dropdowns, { ...testDefaults });
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      ST_BI: { mode: 'fixed', date: '2026/11/01' },
      'dd:D_KOUJYO': { mode: 'all', includeNull: true },
      'dd:D_HINBAN': {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: true,
        },
      },
      CHK: { mode: 'all' },
      RAD: { mode: 'all' },
    });
    const ctx = makeContext(config);

    // A: 4+空1=5, B: 1+空1=2, NULL: 空1 → 8 × 2 × 3 = 48
    expect(await countRows(plan, specs, ctx)).toBe(48n);

    const { rows: result } = await collectRows(plan, specs, ctx, { offset: 0, limit: 100 });
    const nullParent = result.find((row) => row.values.KOUJYO_CD === null);
    expect(nullParent).toBeTruthy();
    expect(nullParent.values.HINBAN).toBe('');
    expect(nullParent.values.HINMEI).toBe('');
  });

  it('一発版はグループ全体で1ディメンション、件数は行数分', async () => {
    const config = makeOneShotConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      'dd:D_ALL': { mode: 'all', includeNull: false },
    });
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(3n);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 10 });
    expect(rows).toHaveLength(3);
    expect(rows[0].values).toEqual({
      KOUJYO_CD: 'A',
      KOUJYO: 'A工場',
      HKN_CD: '01',
      HKN: '棚1',
    });
    expect(new Set(rows.map((row) => `${row.values.KOUJYO_CD}:${row.values.HKN_CD}`)).size).toBe(3);
  });

  it('一発版の複合キーは field_id 順で作られる', async () => {
    const config = makeOneShotConfig();
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_ALL');
    const result = await fakeOptionProvider(group, {});
    expect(result.options[0].value).toBe(
      '[["HKN_CD","01"],["KOUJYO_CD","A"]]',
    );
    expect(result.options[0].label).toBe('A工場 / 棚1');
  });

  it('共有複数選択は行の順列で件数を計算し、各項目をカンマ結合する', async () => {
    const config = makeSharedMultiConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      'dd:D_MULTI': {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      },
      CHK: { mode: 'all' },
    });
    const ctx = makeContext(config);

    // 3行の順列 15通り × CHK2 = 30（項目数2では掛けない）
    expect(await countRows(plan, specs, ctx)).toBe(30n);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 40 });
    expect(rows[0].values.HINBAN).toBe('H001');
    expect(rows[0].values.HINMEI).toBe('部品1');
  });

  it('複数選択の選択行を指定すると、各項目が同じ順序でカンマ結合される', async () => {
    const config = makeSharedMultiConfig();
    const plan = buildPlan(config);
    const group = config.dimensions.find((dimension) => dimension.id === 'dd:D_MULTI');
    const options = (await fakeOptionProvider(group, {})).options;

    const specs = normalizeSpecs(config, {
      'dd:D_MULTI': {
        mode: 'multi',
        multi: {
          items: [options[0].value, options[1].value],
          sizeMode: 'range',
          sizeMin: 2,
          sizeMax: 2,
          order: 'permutation',
          includeEmpty: false,
        },
      },
      CHK: { mode: 'all' },
    });
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(4n);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 10 });
    expect(rows[0].values.HINBAN).toBe('H001,H002');
    expect(rows[0].values.HINMEI).toBe('部品1,部品2');
    expect(rows[1].values.HINBAN).toBe('H001,H002');
    expect(rows[1].values.HINMEI).toBe('部品1,部品2');
    expect(rows[2].values.HINBAN).toBe('H002,H001');
    expect(rows[2].values.HINMEI).toBe('部品2,部品1');
  });

  it('複数選択の選択数範囲を指定できる', async () => {
    const config = makeSharedMultiConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      'dd:D_MULTI': {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'range',
          sizeMin: 2,
          sizeMax: 2,
          order: 'combination',
          includeEmpty: false,
        },
      },
      CHK: { mode: 'all' },
    });
    const ctx = makeContext(config);

    // 3行から2個の組合せ 3通り × CHK2 = 6
    expect(await countRows(plan, specs, ctx)).toBe(6n);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 10 });
    expect(rows[0].values.HINBAN).toBe('H001,H002');
    expect(rows[0].values.HINMEI).toBe('部品1,部品2');
  });

  it('複数選択の候補が多い場合も、件数計算では値を実体化しない', async () => {
    const config = buildConfigFromRows(
      [
        fieldRow({
          field_id: 'BIG',
          label: '大きい複数選択',
          field_type: 'multiSelect',
          dropdown_id: 'D_BIG',
        }),
      ],
      [dropdownRow({ dropdown_id: 'D_BIG', option_sql: 'SELECT BIG FROM M_BIG' })],
      { ...testDefaults },
    );
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config, async (dimension) => ({
      options: Array.from({ length: 10 }, (_, index) =>
        makeOption(dimension, { BIG: `V${index}` }),
      ),
      truncated: false,
      warnings: [],
    }));

    expect(await countRows(plan, specs, ctx)).toBe(9864100n);
    expect(ctx.candidateCache.size).toBe(0);
  });

  it('カレンダーの件数計算では日付配列を実体化しない', async () => {
    const config = buildConfigFromRows(
      [
        fieldRow({
          field_id: 'DATE',
          label: '日付',
          field_type: 'calendar',
          data_type: 'date',
        }),
      ],
      [],
      { ...testDefaults },
    );
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      DATE: {
        mode: 'range',
        range: {
          from: '2026/11/01',
          to: '2026/11/30',
          repeat: { unit: 'day', interval: 1 },
        },
      },
    });
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(30n);
    expect(ctx.candidateCache.size).toBe(0);
  });

  it('既定のspecをディメンションIDで補完する', () => {
    const config = makeTestConfig();
    const specs = normalizeSpecs(config, {});
    expect(specs['dd:D_KOUJYO'].mode).toBe('all');
    expect(specs['dd:D_HINBAN'].mode).toBe('multi');
    expect(specs['dd:D_HINBAN'].multi.order).toBe('permutation');
    expect(specs.RAD.mode).toBe('all');
  });

  it('不正な条件指定を拒否する', () => {
    const config = makeTestConfig();
    expect(() =>
      normalizeSpecs(config, { ST_BI: { mode: 'fixed', date: '1999/12/31' } }),
    ).toThrow(/最小値/);
    expect(() =>
      normalizeSpecs(config, {
        'dd:D_HINBAN': {
          mode: 'multi',
          multi: {
            items: 'all',
            sizeMode: 'range',
            sizeMin: 0,
            sizeMax: 1,
            order: 'permutation',
          },
        },
      }),
    ).toThrow(/1以上/);
    expect(() =>
      normalizeSpecs(config, {
        'dd:D_HINBAN': {
          mode: 'multi',
          multi: {
            items: 'all',
            sizeMode: 'fixed',
            size: 1,
            order: 'permutation',
          },
        },
      }),
    ).toThrow(/sizeMode/);
    expect(() =>
      normalizeSpecs(config, { 'dd:D_KOUJYO': { mode: 'all', includeNull: true } }),
    ).toThrow(/NULLを含めることはできません/);
    expect(() =>
      normalizeSpecs(config, { RAD: { mode: 'all', includeNull: true } }),
    ).toThrow(/NULLを含めることはできません/);
  });
});
