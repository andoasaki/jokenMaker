import { NextResponse } from 'next/server';
import { getMode, prepare, readJson } from '@/lib/api/handler.js';
import { getMaxCases, getPairwiseScanLimit } from '@/lib/api/limits.js';
import { getPairwise, makePairwiseKey, setPairwise } from '@/lib/api/pairwiseCache.js';
import { serializeCount } from '@/lib/api/serialize.js';
import { formatCaseId } from '@/lib/caseId.js';
import { collectRows, countRows } from '@/lib/enumerate/count.js';
import { buildPairwise } from '@/lib/enumerate/pairwise.js';
import { LimitError, toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { config, plan, specs, ctx } = await prepare(body);
    const mode = getMode(body);
    const maxCases = getMaxCases(config);

    const offset = Math.max(0, Math.trunc(Number(body.offset || 0)));
    const limit = Math.min(500, Math.max(1, Math.trunc(Number(body.limit || 200))));

    const fullTotal = await countRows(plan, specs, ctx);

    if (fullTotal === 0n) {
      return NextResponse.json(
        {
          mode,
          total: 0,
          offset,
          limit,
          rows: [],
          warnings: [...ctx.warnings],
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    /** @type {Array<{caseId: string, values: Object.<string, string|null>}>} */
    let rows;
    /** @type {bigint} */
    let total;

    if (mode === 'full') {
      total = fullTotal;
      if (total > BigInt(maxCases)) {
        throw new LimitError(
          `生成件数が上限（${maxCases.toLocaleString()}件）を超えています。条件を絞るか、ペアワイズを利用してください`,
        );
      }
      const result = await collectRows(plan, specs, ctx, { offset, limit });
      rows = result.rows;
    } else {
      const scanLimit = getPairwiseScanLimit();
      if (fullTotal > BigInt(scanLimit)) {
        throw new LimitError(
          `直積がペアワイズのスキャン上限（${scanLimit.toLocaleString()}件）を超えています。条件を絞ってください`,
        );
      }

      const key = makePairwiseKey(config, specs);
      let cached = getPairwise(key);
      if (!cached) {
        const result = await buildPairwise(plan, specs, ctx, { scanLimit });
        cached = { rows: result.rows, total: result.rows.length };
        setPairwise(key, cached);
      }

      total = BigInt(cached.rows.length);
      if (total > BigInt(maxCases)) {
        throw new LimitError(
          `ペアワイズ生成件数が上限（${maxCases.toLocaleString()}件）を超えています。条件を絞ってください`,
        );
      }

      rows = cached.rows.slice(offset, offset + limit).map((values, index) => ({
        caseId: formatCaseId(offset + index + 1),
        values,
      }));
    }

    return NextResponse.json(
      {
        mode,
        total: serializeCount(total),
        offset,
        limit,
        rows,
        warnings: [...ctx.warnings],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
