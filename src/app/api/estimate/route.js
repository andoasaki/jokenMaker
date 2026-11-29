import { NextResponse } from 'next/server';
import { getMode, prepare, readJson } from '@/lib/api/handler.js';
import { getMaxCases, getPairwiseScanLimit } from '@/lib/api/limits.js';
import { makePairwiseKey, setPairwise } from '@/lib/api/pairwiseCache.js';
import { serializeCount } from '@/lib/api/serialize.js';
import { formatCaseId } from '@/lib/caseId.js';
import { countRows, sampleRows } from '@/lib/enumerate/count.js';
import { buildPairwise } from '@/lib/enumerate/pairwise.js';
import { resolveCandidateCount } from '@/lib/enumerate/resolve.js';
import { toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { config, plan, specs, ctx } = await prepare(body);
    const mode = getMode(body);
    const maxCases = getMaxCases(config);

    const fullTotal = await countRows(plan, specs, ctx);

    /** @type {Object.<string, string|null>[]|null} */
    let pairwiseRows = null;
    let pairwiseComputed = false;
    let total = fullTotal;

    if (mode === 'pairwise') {
      const scanLimit = getPairwiseScanLimit();
      if (fullTotal === 0n) {
        pairwiseRows = [];
        pairwiseComputed = true;
        total = 0n;
      } else if (fullTotal > BigInt(scanLimit)) {
        ctx.warnings.add(
          `直積がスキャン上限（${scanLimit.toLocaleString()}件）を超えるため、ペアワイズ件数は未計算です。条件を絞ってください`,
        );
      } else {
        const result = await buildPairwise(plan, specs, ctx, { scanLimit });
        pairwiseRows = result.rows;
        pairwiseComputed = true;
        total = BigInt(pairwiseRows.length);
        setPairwise(makePairwiseKey(config, specs), {
          rows: pairwiseRows,
          total: pairwiseRows.length,
        });
      }
    }

    if (total > BigInt(maxCases)) {
      ctx.warnings.add(`生成件数が上限（${maxCases.toLocaleString()}件）を超えています`);
    }
    if (total === 0n) {
      ctx.warnings.add('条件に一致するケースがありません');
    }

    /** @type {Array<{id: string, label: string, type: string, dependent: boolean, count: number|string|null, fieldIds: string[], parameterFieldIds: string[], labelFieldIds: string[], error?: string}>} */
    const dimensionSummaries = [];
    for (const dimension of config.dimensions) {
      const base = {
        id: dimension.id,
        label: dimension.label,
        type: dimension.type,
        fieldIds: [...dimension.fieldIds],
        parameterFieldIds: [...dimension.parameterFieldIds],
        labelFieldIds: [...dimension.labelFieldIds],
      };

      if ((dimension.args || []).length > 0) {
        dimensionSummaries.push({
          ...base,
          dependent: true,
          count: null,
        });
        continue;
      }

      try {
        const count = await resolveCandidateCount(
          dimension,
          {},
          specs[dimension.id],
          ctx,
        );
        dimensionSummaries.push({
          ...base,
          dependent: false,
          count: serializeCount(count),
        });
      } catch (error) {
        dimensionSummaries.push({
          ...base,
          dependent: false,
          count: null,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /** @type {Array<{caseId: string, values: Object.<string, string|null>}>} */
    let samples = [];
    if (pairwiseRows) {
      samples = pairwiseRows.slice(0, 5).map((values, index) => ({
        caseId: formatCaseId(index + 1),
        values,
      }));
    } else if (total > 0n && total <= BigInt(maxCases)) {
      samples = await sampleRows(plan, specs, ctx, 5);
    }

    return NextResponse.json(
      {
        mode,
        total: serializeCount(total),
        fullTotal: serializeCount(fullTotal),
        pairwiseComputed,
        maxCases,
        sampleRows: samples,
        dimensionSummaries,
        warnings: [...ctx.warnings],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
