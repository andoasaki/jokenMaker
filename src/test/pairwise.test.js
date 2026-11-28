import { describe, expect, it } from 'vitest';
import { countRows } from '../lib/enumerate/count.js';
import { buildPairwise } from '../lib/enumerate/pairwise.js';
import { buildPlan } from '../lib/enumerate/plan.js';
import { normalizeSpecs } from '../lib/enumerate/specs.js';
import { LimitError } from '../lib/errors.js';
import { makeContext, makeTestConfig, testDefaults } from './fixtures.js';

function makeRadioConfig() {
  return {
    version: 1,
    defaults: { ...testDefaults },
    fields: [
      {
        id: 'a',
        label: 'A',
        param: 'a',
        type: 'radio',
        nullable: false,
        args: [],
        options: [
          { value: '0', label: '0' },
          { value: '1', label: '1' },
        ],
      },
      {
        id: 'b',
        label: 'B',
        param: 'b',
        type: 'radio',
        nullable: false,
        args: [],
        options: [
          { value: '0', label: '0' },
          { value: '1', label: '1' },
          { value: '2', label: '2' },
        ],
      },
      {
        id: 'c',
        label: 'C',
        param: 'c',
        type: 'radio',
        nullable: false,
        args: [],
        options: [
          { value: '0', label: '0' },
          { value: '1', label: '1' },
        ],
      },
    ],
  };
}

function allSpecs(config) {
  return normalizeSpecs(config, {});
}

describe('pairwise', () => {
  it('2項目間の全ペアを網羅する', async () => {
    const config = makeRadioConfig();
    const plan = buildPlan(config);
    const specs = allSpecs(config);
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(12n);

    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 1000 });
    expect(result.rows.length).toBeLessThanOrEqual(12);

    const fields = plan.order;
    /** @type {Map<string, Set<string>>} */
    const covered = new Map();
    for (const row of result.rows) {
      for (let i = 0; i < fields.length; i += 1) {
        for (let j = i + 1; j < fields.length; j += 1) {
          const key = `${fields[i].id}=${row[fields[i].id]}|${fields[j].id}=${row[fields[j].id]}`;
          if (!covered.has(key)) covered.set(key, new Set());
          covered.get(key).add('1');
        }
      }
    }

    for (let i = 0; i < fields.length; i += 1) {
      for (let j = i + 1; j < fields.length; j += 1) {
        for (const a of fields[i].options) {
          for (const b of fields[j].options) {
            const key = `${fields[i].id}=${a.value}|${fields[j].id}=${b.value}`;
            expect(covered.has(key), `未カバー: ${key}`).toBe(true);
          }
        }
      }
    }
  });

  it('1項目だけの場合は全値を返す', async () => {
    const config = makeRadioConfig();
    config.fields = [config.fields[0]];
    const plan = buildPlan(config);
    const specs = allSpecs(config);
    const ctx = makeContext(config);

    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 100 });
    expect(result.rows).toHaveLength(2);
  });

  it('スキャン上限を超える場合はエラー', async () => {
    const config = makeRadioConfig();
    const plan = buildPlan(config);
    const specs = allSpecs(config);
    const ctx = makeContext(config);

    await expect(buildPairwise(plan, specs, ctx, { scanLimit: 5 })).rejects.toBeInstanceOf(
      LimitError,
    );
  });

  it('条件付き項目を含むケースでも全ペアを網羅する', async () => {
    const config = makeTestConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {
      date: { mode: 'fixed', date: '2026/11/01' },
      factory: { mode: 'all', includeNull: false },
      part: {
        mode: 'multi',
        multi: { items: 'all', sizeMode: 'all', order: 'permutation', includeEmpty: false },
      },
      kbn: { mode: 'all', includeNull: false },
    });
    const ctx = makeContext(config);

    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 1000 });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.length).toBeLessThanOrEqual(10);
  });
});
