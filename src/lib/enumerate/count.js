/**
 * 条件ケースの件数計算と列挙。
 */

import { formatCaseId } from '../caseId.js';
import { LimitError } from '../errors.js';
import { resolveCandidateCount, resolveCandidates } from './resolve.js';

/** @typedef {import('../../types.js').Plan} Plan */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').EngineContext} EngineContext */
/** @typedef {import('../../types.js').GeneratedRow} GeneratedRow */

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
      const field = plan.order[j];
      for (const parent of plan.deps.get(field.id) || []) {
        const position = plan.position.get(parent);
        if (position !== undefined && position < i) {
          set.add(parent);
        }
      }
    }
    result[i] = [...set].sort(
      (a, b) => (plan.position.get(a) || 0) - (plan.position.get(b) || 0),
    );
  }

  return result;
}

/**
 * 各項目の値が、後続の項目の候補に影響するか。
 * 影響しない場合は、部分木の件数を候補数で掛け算できる。
 * @param {Plan} plan
 * @returns {boolean[]}
 */
function computeAffectsSuffix(plan) {
  const n = plan.order.length;
  const affects = new Array(n).fill(false);

  for (let i = 0; i < n; i += 1) {
    const id = plan.order[i].id;
    for (let j = i + 1; j < n; j += 1) {
      if ((plan.deps.get(plan.order[j].id) || []).includes(id)) {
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
 * 件数を返す。条件付き項目は親の割り当てごとに再帰集計し、部分木をメモ化する。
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

    const field = plan.order[index];
    const candidateCount = await resolveCandidateCount(field, assigned, specs[field.id], ctx);

    /** @type {bigint} */
    let total;

    if (candidateCount === 0n) {
      total = 0n;
    } else if (!affectsSuffix[index]) {
      // この項目の値は後続の候補に影響しないため、部分木の件数を掛け算する
      const subCount = await rec(index + 1, assigned);
      total = candidateCount * subCount;
    } else {
      if (candidateCount > BigInt(maxCountIterate)) {
        throw new LimitError(
          `項目「${field.label}」の候補が多すぎます（${candidateCount.toLocaleString()}通り）。条件を絞ってください`,
        );
      }
      const candidates = await resolveCandidates(field, assigned, specs[field.id], ctx);
      total = 0n;
      for (const value of candidates) {
        assigned[field.id] = value;
        total += await rec(index + 1, assigned);
      }
      delete assigned[field.id];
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

    const field = plan.order[index];
    const candidates = await resolveCandidates(field, assigned, specs[field.id], ctx);

    for (const value of candidates) {
      assigned[field.id] = value;
      yield* rec(index + 1);
    }
    delete assigned[field.id];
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
