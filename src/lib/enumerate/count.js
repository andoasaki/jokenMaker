/**
 * 条件ケースの件数計算と列挙。ディメンション単位で展開する。
 */

import { formatCaseId } from '../caseId.js';
import { LimitError } from '../errors.js';
import { resolveCandidateCount, resolveCandidates } from './resolve.js';

/** @typedef {import('../../types.js').Plan} Plan */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').EngineContext} EngineContext */
/** @typedef {import('../../types.js').GeneratedRow} GeneratedRow */
/** @typedef {import('../../types.js').Candidate} Candidate */

/**
 * サフィックスの件数計算に影響する、既に割り当て済みの親項目を求める。
 * @param {Plan} plan
 * @returns {string[][]}
 */
function computeSuffixRelevant(plan) {
  const n = plan.order.length;
  /** @type {string[][]} */
  const result = Array.from({ length: n }, () => []);

  for (let i = n - 1; i >= 0; i -= 1) {
    /** @type {Set<string>} */
    const set = new Set(result[i + 1] || []);
    for (let j = i; j < n; j += 1) {
      for (const arg of plan.order[j].args || []) {
        const parentPosition = plan.fieldPosition.get(arg.from);
        if (parentPosition !== undefined && parentPosition < i) {
          set.add(arg.from);
        }
      }
    }
    result[i] = [...set].sort((a, b) => {
      const pa = plan.fieldPosition.get(a) ?? 0;
      const pb = plan.fieldPosition.get(b) ?? 0;
      return pa - pb || a.localeCompare(b);
    });
  }

  return result;
}

/**
 * ディメンションの値が、後続のディメンションの候補に影響するか。
 * @param {Plan} plan
 * @returns {boolean[]}
 */
function computeAffectsSuffix(plan) {
  const n = plan.order.length;
  const affects = new Array(n).fill(false);

  for (let i = 0; i < n; i += 1) {
    const fieldSet = new Set(plan.order[i].fieldIds);
    for (let j = i + 1; j < n; j += 1) {
      if ((plan.order[j].args || []).some((arg) => fieldSet.has(arg.from))) {
        affects[i] = true;
        break;
      }
    }
  }

  return affects;
}

/**
 * @param {string|null|undefined} value
 * @returns {string}
 */
function encodeValue(value) {
  return value === null || value === undefined ? '\u0000NULL' : `v:${value}`;
}

/**
 * @param {Object.<string, string|null>} assigned
 * @param {Candidate} candidate
 */
function assignCandidate(assigned, candidate) {
  for (const [fieldId, value] of Object.entries(candidate.values)) {
    assigned[fieldId] = value;
  }
}

/**
 * @param {Object.<string, string|null>} assigned
 * @param {Candidate} candidate
 */
function clearCandidate(assigned, candidate) {
  for (const fieldId of Object.keys(candidate.values)) {
    delete assigned[fieldId];
  }
}

/**
 * 件数を返す。条件付きディメンションは親の割り当てごとに再帰集計し、部分木をメモ化する。
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @returns {Promise<bigint>}
 */
export async function countRows(plan, specs, ctx) {
  const suffixRelevant = computeSuffixRelevant(plan);
  const affectsSuffix = computeAffectsSuffix(plan);
  const maxCountIterate = Number(process.env.MAX_COUNT_ITERATE || 1_000_000);
  /** @type {Map<string, bigint>} */
  const memo = new Map();

  /**
   * @param {number} index
   * @param {Object.<string, string|null>} assigned
   * @returns {Promise<bigint>}
   */
  async function rec(index, assigned) {
    if (index === plan.order.length) return 1n;

    const relevant = suffixRelevant[index] || [];
    const memoKey = `${index}|${relevant
      .map((id) => `${id}=${encodeValue(assigned[id])}`)
      .join('&')}`;

    const cached = memo.get(memoKey);
    if (cached !== undefined) return cached;

    const dimension = plan.order[index];
    const candidateCount = await resolveCandidateCount(
      dimension,
      assigned,
      specs[dimension.id],
      ctx,
    );

    /** @type {bigint} */
    let total;

    if (candidateCount === 0n) {
      total = 0n;
    } else if (!affectsSuffix[index]) {
      const subCount = await rec(index + 1, assigned);
      total = candidateCount * subCount;
    } else {
      if (candidateCount > BigInt(maxCountIterate)) {
        throw new LimitError(
          `条件「${dimension.label}」の候補が多すぎます（${candidateCount.toLocaleString()}通り）。条件を絞ってください`,
        );
      }
      const candidates = await resolveCandidates(
        dimension,
        assigned,
        specs[dimension.id],
        ctx,
      );
      total = 0n;
      for (const candidate of candidates) {
        assignCandidate(assigned, candidate);
        total += await rec(index + 1, assigned);
        clearCandidate(assigned, candidate);
      }
    }

    memo.set(memoKey, total);
    return total;
  }

  return rec(0, {});
}

/**
 * 条件ケースを順に列挙する。
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @returns {AsyncGenerator<Object.<string, string|null>>}
 */
export async function* iterateRows(plan, specs, ctx) {
  /** @type {Object.<string, string|null>} */
  const assigned = {};

  /**
   * @param {number} index
   * @returns {AsyncGenerator<Object.<string, string|null>>}
   */
  async function* rec(index) {
    if (index === plan.order.length) {
      yield { ...assigned };
      return;
    }

    const dimension = plan.order[index];
    const candidates = await resolveCandidates(
      dimension,
      assigned,
      specs[dimension.id],
      ctx,
    );

    for (const candidate of candidates) {
      assignCandidate(assigned, candidate);
      yield* rec(index + 1);
      clearCandidate(assigned, candidate);
    }
  }

  yield* rec(0);
}

/**
 * offset/limit を指定して条件ケースを取得する。
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @param {{offset?: number, limit?: number}} [options]
 * @returns {Promise<{rows: GeneratedRow[], scanned: number}>}
 */
export async function collectRows(plan, specs, ctx, options = {}) {
  const offset = Math.max(0, Number(options.offset ?? 0));
  const limit = Math.max(0, Number(options.limit ?? 200));

  /** @type {GeneratedRow[]} */
  const rows = [];
  let index = 0;
  let scanned = 0;

  if (limit === 0) return { rows, scanned };

  for await (const values of iterateRows(plan, specs, ctx)) {
    scanned += 1;
    if (index >= offset) {
      rows.push({ caseId: formatCaseId(index + 1), values });
      if (rows.length >= limit) break;
    }
    index += 1;
  }

  return { rows, scanned };
}

/**
 * 先頭N件を取得する。
 * @param {Plan} plan
 * @param {Specs} specs
 * @param {EngineContext} ctx
 * @param {number} [limit]
 * @returns {Promise<GeneratedRow[]>}
 */
export async function sampleRows(plan, specs, ctx, limit = 5) {
  const { rows } = await collectRows(plan, specs, ctx, { offset: 0, limit });
  return rows;
}
