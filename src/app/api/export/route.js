import { getMode, prepare, readJson } from '@/lib/api/handler.js';
import { getMaxCases, getPairwiseScanLimit } from '@/lib/api/limits.js';
import { getPairwise, makePairwiseKey, setPairwise } from '@/lib/api/pairwiseCache.js';
import { formatCaseId } from '@/lib/caseId.js';
import { buildCsvRow, buildHeader, CSV_BOM } from '@/lib/csv/serialize.js';
import { countRows, iterateRows } from '@/lib/enumerate/count.js';
import { buildPairwise } from '@/lib/enumerate/pairwise.js';
import { LimitError, toErrorResponse } from '@/lib/errors.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * @returns {string}
 */
function timestampForFilename() {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${y}${mo}${d}_${h}${mi}${s}`;
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function yieldToEventLoop(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request) {
  try {
    const body = await readJson(request);
    const { config, plan, specs, ctx } = await prepare(body);
    const mode = getMode(body);
    const maxCases = getMaxCases(config);
    const headerMode = body.header === 'label' ? 'label' : 'param';

    const fullTotal = await countRows(plan, specs, ctx);
    const empty = fullTotal === 0n;

    /** @type {Object.<string, string|null>[]|null} */
    let pairwiseRows = null;

    if (empty) {
      // 0件の場合はヘッダーのみ出力する
    } else if (mode === 'full') {
      if (fullTotal > BigInt(maxCases)) {
        throw new LimitError(
          `生成件数が上限（${maxCases.toLocaleString()}件）を超えています。条件を絞るか、ペアワイズを利用してください`,
        );
      }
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
      if (BigInt(cached.rows.length) > BigInt(maxCases)) {
        throw new LimitError(
          `ペアワイズ生成件数が上限（${maxCases.toLocaleString()}件）を超えています。条件を絞ってください`,
        );
      }
      pairwiseRows = cached.rows;
    }

    const headerLine = `${buildHeader(config, headerMode)}\r\n`;
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(encoder.encode(`${CSV_BOM}${headerLine}`));

          if (empty) {
            // ヘッダーのみ
          } else if (pairwiseRows) {
            for (let i = 0; i < pairwiseRows.length; i += 1) {
              const row = { caseId: formatCaseId(i + 1), values: pairwiseRows[i] };
              controller.enqueue(encoder.encode(`${buildCsvRow(row, config)}\r\n`));
              if ((i + 1) % 1000 === 0) await yieldToEventLoop();
            }
          } else {
            let index = 0;
            for await (const values of iterateRows(plan, specs, ctx)) {
              index += 1;
              const row = { caseId: formatCaseId(index), values };
              controller.enqueue(encoder.encode(`${buildCsvRow(row, config)}\r\n`));
              if (index % 1000 === 0) await yieldToEventLoop();
            }
          }

          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });

    const filename = `joken_${timestampForFilename()}.csv`;

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
