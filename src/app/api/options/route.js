import { NextResponse } from 'next/server';
import { prepare, readJson } from '@/lib/api/handler.js';
import { getMaxParentCombos } from '@/lib/api/limits.js';
import { iterateRows } from '@/lib/enumerate/count.js';
import { buildSubPlan } from '@/lib/enumerate/plan.js';
import { SpecError, toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * @param {import('../../../types.js').DimensionConfig} dimension
 * @param {Object.<string, string|null>} values
 * @returns {Object.<string, string|null>}
 */
function toArgValues(dimension, values) {
  /** @type {Object.<string, string|null>} */
  const argValues = {};
  for (const arg of dimension.args || []) {
    argValues[arg.name] = values[arg.from] ?? null;
  }
  return argValues;
}

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { config, plan, specs, ctx } = await prepare(body, {
      refresh: Boolean(body.refresh),
    });

    const dimensionId = String(body.dimensionId || '');
    const dimension = config.dimensions.find((item) => item.id === dimensionId);
    if (!dimension) {
      throw new SpecError(`条件が見つかりません: ${dimensionId}`);
    }
    if (dimension.kind !== 'dropdownGroup') {
      throw new SpecError(`条件「${dimension.label}」は選択肢取得の対象ではありません`);
    }

    // 親値を明示指定された場合
    if (body.parents && typeof body.parents === 'object' && !Array.isArray(body.parents)) {
      const parents = /** @type {Record<string, string|null>} */ (body.parents);
      /** @type {Object.<string, string|null>} */
      const values = {};
      for (const arg of dimension.args || []) {
        values[arg.from] = parents[arg.from] ?? null;
      }
      const argValues = toArgValues(dimension, values);
      const result = await ctx.optionProvider(dimension, argValues);
      return NextResponse.json(
        {
          options: result.options,
          comboCount: 1,
          truncated: result.truncated,
          warnings: [...ctx.warnings],
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // 引数なし
    if ((dimension.args || []).length === 0) {
      const result = await ctx.optionProvider(dimension, {});
      return NextResponse.json(
        {
          options: result.options,
          comboCount: 1,
          truncated: result.truncated,
          warnings: [...ctx.warnings],
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // 引数あり: 現在のspecsから親ディメンションの組み合わせを列挙し、選択肢をunionする
    const maxCombos = getMaxParentCombos();
    const parentDimensionIds = [
      ...new Set(
        (dimension.args || [])
          .map((arg) => plan.dimensionByFieldId.get(arg.from)?.id)
          .filter((id) => id !== undefined),
      ),
    ];
    const subPlan = buildSubPlan(plan, /** @type {string[]} */ (parentDimensionIds));

    /** @type {Object.<string, string|null>[]} */
    const combos = [];
    /** @type {Set<string>} */
    const seenCombos = new Set();
    let comboTruncated = false;

    for await (const values of iterateRows(subPlan, specs, ctx)) {
      const argValues = toArgValues(dimension, values);
      const key = JSON.stringify(
        (dimension.args || []).map((arg) => argValues[arg.name] ?? null),
      );
      if (seenCombos.has(key)) continue;
      seenCombos.add(key);
      combos.push(argValues);
      if (combos.length >= maxCombos) {
        comboTruncated = true;
        break;
      }
    }

    /** @type {Map<string, import('../../../types.js').Option>} */
    const merged = new Map();
    let optionsTruncated = false;
    let mismatch = false;
    const maxUnionRows = Number(process.env.MAX_OPTION_UNION_ROWS || 20_000);

    for (const argValues of combos) {
      const result = await ctx.optionProvider(dimension, argValues);
      if (result.truncated) optionsTruncated = true;
      for (const option of result.options) {
        const existing = merged.get(option.value);
        if (existing) {
          if (
            existing.label !== option.label ||
            JSON.stringify(existing.values) !== JSON.stringify(option.values)
          ) {
            mismatch = true;
          }
          continue;
        }
        merged.set(option.value, option);
        if (merged.size >= maxUnionRows) {
          optionsTruncated = true;
          break;
        }
      }
      if (optionsTruncated) break;
    }

    if (comboTruncated) {
      ctx.warnings.add(
        `親条件の組み合わせが上限（${maxCombos.toLocaleString()}件）を超えたため、一部の選択肢のみ取得しました`,
      );
    }
    if (optionsTruncated) {
      ctx.warnings.add(
        `選択肢の統合結果が上限（${maxUnionRows.toLocaleString()}件）を超えたため、一部のみ表示しています`,
      );
    }
    if (mismatch) {
      ctx.warnings.add(
        `同じ複合キーでラベル・値が異なる選択肢がありました。最初の選択肢を採用しています`,
      );
    }

    return NextResponse.json(
      {
        options: [...merged.values()],
        comboCount: combos.length,
        truncated: comboTruncated || optionsTruncated,
        warnings: [...ctx.warnings],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
