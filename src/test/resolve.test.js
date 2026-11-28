import { describe, expect, it } from 'vitest';
import { countRows, collectRows } from '../lib/enumerate/count.js';
import { buildPlan } from '../lib/enumerate/plan.js';
import { normalizeSpecs } from '../lib/enumerate/specs.js';
import { makeContext, makeTestConfig, testDefaults } from './fixtures.js';

function baseSpecs(config) {
  return normalizeSpecs(config, {
    date: { mode: 'fixed', date: '2026/11/01' },
    factory: { mode: 'all', includeNull: false },
    part: {
      mode: 'multi',
      multi: {
        items: 'all',
        sizeMode: 'all',
        order: 'permutation',
        includeEmpty: false,
      },
    },
    kbn: { mode: 'all', includeNull: false },
  });
}

describe('resolve/count', () => {
  it('依存関係をトポロジカルソートする', () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const ids = plan.order.map((field) => field.id);
    expect(ids.indexOf('factory')).toBeLessThan(ids.indexOf('part'));
  });

  it('条件付き項目を含む直積件数を計算する', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    const ctx = makeContext(config);

    // factory A: part 4通り, factory B: part 1通り, kbn 2通り
    expect(await countRows(plan, specs, ctx)).toBe(10n);
  });

  it('条件付き項目の値を親ごとに展開する', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    const ctx = makeContext(config);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 20 });
    expect(rows).toHaveLength(10);
    expect(rows[0].caseId).toBe('TC000001');
    expect(rows[0].values.factory).toBe('A');
    expect(rows[0].values.part).toBe('P1');
    expect(rows[8].values.factory).toBe('B');
    expect(rows[8].values.part).toBe('P3');

    const partValues = new Set(rows.map((row) => row.values.part));
    expect(partValues.has('P1,P2')).toBe(true);
    expect(partValues.has('P2,P1')).toBe(true);
  });

  it('親がNULLで子が0行の場合、空選択がなければケースを作らない', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    specs.factory = { mode: 'all', includeNull: true };
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(10n);
  });

  it('親がNULLで子が0行でも、空選択を含める場合は1ケース作る', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    specs.factory = { mode: 'all', includeNull: true };
    specs.part.multi.includeEmpty = true;
    const ctx = makeContext(config);

    // A: 非空4 + 空1 = 5, B: 1 + 空1 = 2, NULL: 空1 → 8 × kbn 2 = 16
    expect(await countRows(plan, specs, ctx)).toBe(16n);
  });

  it('multiSelectEmpty: null の場合は空選択をNULLにする', async () => {
    const config = makeTestConfig();
    config.defaults.multiSelectEmpty = 'null';
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    specs.factory = { mode: 'all', includeNull: true };
    specs.part.multi.includeEmpty = true;
    const ctx = makeContext(config);

    const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit: 20 });
    expect(rows).toHaveLength(16);
    const nullParentRow = rows.find((row) => row.values.factory === null);
    expect(nullParentRow).toBeTruthy();
    expect(nullParentRow.values.part).toBeNull();
  });

  it('複数選択の対象を絞り込める', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = baseSpecs(config);
    specs.part.multi.items = ['P1'];
    const ctx = makeContext(config);

    // A: P1 の1通り, B: 対象なし → 1 × kbn 2 = 2
    expect(await countRows(plan, specs, ctx)).toBe(2n);
  });

  it('複数選択の候補が多い場合も、件数計算では値を実体化しない', async () => {
    const config = {
      version: 1,
      defaults: { ...testDefaults },
      fields: [
        {
          id: 'big',
          label: '大きい複数選択',
          param: 'big',
          type: 'multiSelect',
          nullable: false,
          args: [],
          sql: 'SELECT 1 AS value, 1 AS label',
        },
      ],
    };
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      big: {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      },
    });
    const ctx = makeContext(config, async () => ({
      options: Array.from({ length: 10 }, (_, index) => ({
        value: `V${index}`,
        label: `V${index}`,
      })),
      truncated: false,
    }));

    expect(await countRows(plan, specs, ctx)).toBe(9864100n);
    expect(ctx.candidateCache.size).toBe(0);
  });

  it('カレンダーの件数計算では日付配列を実体化しない', async () => {
    const config = {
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
      ],
    };
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      date: {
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

  it('既定のspecを補完する', () => {
    const config = makeTestConfig();
    const specs = normalizeSpecs(config, {});
    expect(specs.factory.mode).toBe('all');
    expect(specs.part.mode).toBe('multi');
    expect(specs.part.multi.order).toBe('permutation');
    expect(specs.kbn.mode).toBe('all');
  });

  it('不正な条件指定を拒否する', () => {
    const config = makeTestConfig();
    expect(() =>
      normalizeSpecs(config, { date: { mode: 'fixed', date: '1999/12/31' } }),
    ).toThrow(/最小値/);
    expect(() =>
      normalizeSpecs(config, {
        part: {
          mode: 'multi',
          multi: { items: 'all', sizeMode: 'fixed', size: 0, order: 'permutation' },
        },
      }),
    ).toThrow(/1以上/);
    expect(() =>
      normalizeSpecs(config, { kbn: { mode: 'all', includeNull: true } }),
    ).toThrow(/nullable/);
  });
});
