import { describe, expect, it } from 'vitest';
import { buildConfigFromRows } from '../lib/config/build.js';
import { countRows } from '../lib/enumerate/count.js';
import { buildPairwise } from '../lib/enumerate/pairwise.js';
import { buildPlan } from '../lib/enumerate/plan.js';
import { normalizeSpecs } from '../lib/enumerate/specs.js';
import { LimitError } from '../lib/errors.js';
import {
  dropdownRow,
  fieldRow,
  makeContext,
  makeOneShotConfig,
  makeRadioConfig,
  testDefaults,
} from './fixtures.js';

function dimensionValue(dimension, values) {
  if (dimension.kind === 'field') {
    return values[dimension.fieldIds[0]] ?? null;
  }
  return JSON.stringify(
    dimension.fieldIds
      .slice()
      .sort()
      .map((fieldId) => [fieldId, values[fieldId] ?? null]),
  );
}

describe('pairwise', () => {
  it('ディメンション間の全ペアを網羅する', async () => {
    const config = makeRadioConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config);

    expect(await countRows(plan, specs, ctx)).toBe(12n);

    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 1000 });
    expect(result.rows.length).toBeLessThanOrEqual(12);

    const dimensions = plan.order;
    for (let i = 0; i < dimensions.length; i += 1) {
      for (let j = i + 1; j < dimensions.length; j += 1) {
        for (const a of dimensions[i].options) {
          for (const b of dimensions[j].options) {
            const found = result.rows.some(
              (row) =>
                dimensionValue(dimensions[i], row) === a.value &&
                dimensionValue(dimensions[j], row) === b.value,
            );
            expect(found, `未カバー: ${dimensions[i].id}=${a.value} / ${dimensions[j].id}=${b.value}`).toBe(
              true,
            );
          }
        }
      }
    }
  });

  it('1ディメンションだけの場合は全値を返す', async () => {
    const config = buildConfigFromRows(
      [
        fieldRow({
          field_id: 'A',
          label: 'A',
          field_type: 'radio(2)',
          data_type: 'varchar',
          option_labels: '0,1',
        }),
      ],
      [],
      { ...testDefaults },
    );
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config);

    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 100 });
    expect(result.rows).toHaveLength(2);
  });

  it('スキャン上限を超える場合はエラー', async () => {
    const config = makeRadioConfig();
    const plan = buildPlan(config);
    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config);

    await expect(buildPairwise(plan, specs, ctx, { scanLimit: 5 })).rejects.toBeInstanceOf(
      LimitError,
    );
  });

  it('共有ドロップダウンは1ディメンションとしてペアワイズする', async () => {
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
      fieldRow({
        field_id: 'KBN',
        label: '区分',
        display_order: 5,
        field_type: 'radio(2)',
        data_type: 'varchar',
        option_labels: '通常,特別',
      }),
    ];
    const dropdowns = [
      dropdownRow({
        dropdown_id: 'D_ALL',
        dropdown_name: '工場＋保管場所',
        option_sql: 'SELECT KOUJYO_CD, KOUJYO, HKN_CD, HKN FROM M_HKN',
      }),
    ];

    const config = buildConfigFromRows(fields, dropdowns, { ...testDefaults });
    const plan = buildPlan(config);
    expect(plan.order).toHaveLength(2);

    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config);
    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 100 });

    // グループ3行 × ラジオ2 = 6。グループ内の項目同士は独立に変化しない
    expect(result.rows).toHaveLength(6);
    expect(await countRows(plan, specs, ctx)).toBe(6n);
  });

  it('一発版の設定でも共有グループを1ディメンションとして扱う', async () => {
    const config = makeOneShotConfig();
    const plan = buildPlan(config);
    expect(plan.order).toHaveLength(1);
    const specs = normalizeSpecs(config, {});
    const ctx = makeContext(config);
    const result = await buildPairwise(plan, specs, ctx, { scanLimit: 100 });
    expect(result.rows).toHaveLength(3);
  });
});
