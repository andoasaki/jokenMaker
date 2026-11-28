/**
 * 項目タイプごとに、親の割り当て値から候補値を解決する。
 */

import { SpecError } from '../errors.js';
import { countDateSpec, iterateDateSpec } from './date.js';
import { countMulti, listMulti, selectUniverse } from './multi.js';

/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').FieldSpec} FieldSpec */
/** @typedef {import('../../types.js').EngineContext} EngineContext */
/** @typedef {import('../../types.js').Option} Option */

/**
 * 引数値を組み立てる。
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} assigned
 * @returns {Object.<string, string|null>}
 */
function buildArgValues(field, assigned) {
  /** @type {Object.<string, string|null>} */
  const argValues = {};
  for (const arg of field.args || []) {
    argValues[arg.name] = assigned[arg.from] ?? null;
  }
  return argValues;
}

/**
 * 候補キャッシュのキー。引数の値のみに依存する。
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} assigned
 * @returns {string}
 */
function buildCacheKey(field, assigned) {
  /** @type {string[]} */
  const parts = [];
  for (const arg of field.args || []) {
    const value = assigned[arg.from] ?? null;
    parts.push(`${arg.name}=${value === null ? '\u0000NULL' : JSON.stringify(value)}`);
  }
  return `${field.id}\u0000${parts.join('&')}`;
}

/**
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} argValues
 * @param {EngineContext} ctx
 * @returns {Promise<Option[]>}
 */
async function getOptions(field, argValues, ctx) {
  const result = await ctx.optionProvider(field, argValues);
  if (result.truncated) {
    ctx.warnings.add(
      `項目「${field.label}」: 選択肢が取得上限に達したため、一部の選択肢のみ使用します`,
    );
  }
  if (result.options.length === 0 && (field.args || []).length > 0) {
    ctx.warnings.add(`項目「${field.label}」: 親条件によって選択肢が0件です`);
  }
  return result.options;
}

/**
 * @param {string[]} domain
 * @param {FieldSpec} spec
 * @param {boolean} nullable
 * @param {string} fieldLabel
 * @returns {(string|null)[]}
 */
function resolveScalar(domain, spec, nullable, fieldLabel) {
  /** @type {(string|null)[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();

  /** @param {string} value */
  const push = (value) => {
    if (seen.has(value)) return;
    seen.add(value);
    out.push(value);
  };

  if (spec.mode === 'all') {
    for (const value of domain) push(value);
  } else if (spec.mode === 'selected') {
    const selected = new Set(spec.values || []);
    let matched = 0;
    for (const value of domain) {
      if (selected.has(value)) {
        push(value);
        matched += 1;
      }
    }
    // 親条件によっては選択した値が存在しないことがある。その場合は0件として扱う。
  } else {
    throw new SpecError(`項目「${fieldLabel}」: 値の指定モードが不正です: ${String(spec.mode)}`);
  }

  if (spec.includeNull && nullable) {
    out.push(null);
  }

  return out;
}

/**
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} assigned
 * @param {FieldSpec} spec
 * @param {EngineContext} ctx
 * @returns {Promise<(string|null)[]>}
 */
export async function resolveCandidates(field, assigned, spec, ctx) {
  const argValues = buildArgValues(field, assigned);
  const cacheKey = buildCacheKey(field, assigned);
  const cached = ctx.candidateCache.get(cacheKey);
  if (cached !== undefined) return cached;

  /** @type {(string|null)[]} */
  let candidates;

  if (field.type === 'checkbox') {
    if (spec.mode === 'all') {
      candidates = ['Y', null];
    } else {
      /** @type {(string|null)[]} */
      const out = [];
      if ((spec.values || []).includes('Y')) out.push('Y');
      if (spec.includeNull) out.push(null);
      candidates = out;
    }
  } else if (field.type === 'calendar') {
    /** @type {(string|null)[]} */
    const out = Array.from(iterateDateSpec(spec, ctx.config.defaults));
    if (spec.includeNull && field.nullable) out.push(null);
    candidates = out;
  } else if (field.type === 'radio') {
    candidates = resolveScalar(
      field.options.map((option) => option.value),
      spec,
      Boolean(field.nullable),
      field.label,
    );
  } else if (field.type === 'dropdown') {
    const options = await getOptions(field, argValues, ctx);
    candidates = resolveScalar(
      options.map((option) => option.value),
      spec,
      Boolean(field.nullable),
      field.label,
    );
  } else if (field.type === 'multiSelect') {
    const options = await getOptions(field, argValues, ctx);
    const values = options.map((option) => option.value);
    const universe = selectUniverse(values, spec.multi?.items ?? 'all');
    if ((field.args || []).length > 0 && universe.length === 0) {
      ctx.warnings.add(
        `項目「${field.label}」: 親条件によって選択可能な値が0件です`,
      );
    }
    candidates = listMulti(values, /** @type {import('../../types.js').MultiSpec} */ (spec.multi), {
      fieldLabel: field.label,
    });
    if (ctx.config.defaults.multiSelectEmpty === 'null') {
      candidates = candidates.map((value) => (value === '' ? null : value));
    }
  } else {
    throw new SpecError(`未対応の項目タイプです: ${String(field.type)}`);
  }

  if (candidates.length === 0 && spec.mode === 'selected' && (spec.values || []).length > 0) {
    ctx.warnings.add(`項目「${field.label}」: 選択した値が現在の選択肢に存在しません`);
  }
  if (
    field.type === 'multiSelect' &&
    candidates.length === 0 &&
    Array.isArray(spec.multi?.items) &&
    spec.multi.items.length > 0
  ) {
    ctx.warnings.add(`項目「${field.label}」: 選択した値が現在の選択肢に存在しません`);
  }

  ctx.candidateCache.set(cacheKey, candidates);
  return candidates;
}

/**
 * スカラー項目の候補数を返す（値の配列は作らない）。
 * @param {string[]} domain
 * @param {FieldSpec} spec
 * @param {string} fieldLabel
 * @returns {number}
 */
function countScalar(domain, spec, fieldLabel) {
  if (spec.mode === 'all') return domain.length;
  if (spec.mode !== 'selected') {
    throw new SpecError(`項目「${fieldLabel}」: 値の指定モードが不正です: ${String(spec.mode)}`);
  }

  const selected = new Set(spec.values || []);
  const uniqueDomain = new Set(domain);
  let matched = 0;
  for (const value of uniqueDomain) {
    if (selected.has(value)) matched += 1;
  }
  return matched;
}

/**
 * 複数選択の選択肢を検証し、重複を除去する。
 * @param {string[]} values
 * @param {string} fieldLabel
 * @returns {string[]}
 */
function normalizeMultiValues(values, fieldLabel) {
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {string[]} */
  const out = [];
  for (const value of values) {
    if (typeof value !== 'string') {
      throw new SpecError(`項目「${fieldLabel}」: 選択肢の値が文字列ではありません`);
    }
    if (value === '') {
      throw new SpecError(`項目「${fieldLabel}」: 選択肢の値が空です`);
    }
    if (value.includes(',')) {
      throw new SpecError(
        `項目「${fieldLabel}」: 選択肢の値にカンマが含まれています（${value}）。カンマ区切り形式では使用できません`,
      );
    }
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/**
 * 候補数を返す。複数選択やカレンダーでは値の配列を生成しない。
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} assigned
 * @param {FieldSpec} spec
 * @param {EngineContext} ctx
 * @returns {Promise<bigint>}
 */
export async function resolveCandidateCount(field, assigned, spec, ctx) {
  const argValues = buildArgValues(field, assigned);
  const cacheKey = buildCacheKey(field, assigned);

  const cached = ctx.countCache?.get(cacheKey);
  if (cached !== undefined) return cached;

  /** @type {bigint} */
  let count;

  if (field.type === 'checkbox') {
    if (spec.mode === 'all') {
      count = 2n;
    } else {
      const hasY = (spec.values || []).includes('Y') ? 1n : 0n;
      const hasNull = spec.includeNull ? 1n : 0n;
      count = hasY + hasNull;
    }
  } else if (field.type === 'calendar') {
    let n = countDateSpec(spec, ctx.config.defaults);
    if (spec.includeNull && field.nullable) n += 1;
    count = BigInt(n);
  } else if (field.type === 'radio') {
    const domain = field.options.map((option) => option.value);
    let n = countScalar(domain, spec, field.label);
    if (spec.includeNull && field.nullable) n += 1;
    count = BigInt(n);
  } else if (field.type === 'dropdown') {
    const options = await getOptions(field, argValues, ctx);
    const domain = options.map((option) => option.value);
    let n = countScalar(domain, spec, field.label);
    if (spec.includeNull && field.nullable) n += 1;
    count = BigInt(n);
  } else if (field.type === 'multiSelect') {
    const options = await getOptions(field, argValues, ctx);
    const values = normalizeMultiValues(
      options.map((option) => option.value),
      field.label,
    );
    const universe = selectUniverse(values, spec.multi?.items ?? 'all');
    count = countMulti(
      universe.length,
      /** @type {import('../../types.js').MultiSpec} */ (spec.multi),
    );
  } else {
    throw new SpecError(`未対応の項目タイプです: ${String(field.type)}`);
  }

  if (count === 0n) {
    if (spec.mode === 'selected' && (spec.values || []).length > 0) {
      ctx.warnings.add(`項目「${field.label}」: 選択した値が現在の選択肢に存在しません`);
    }
    if (
      field.type === 'multiSelect' &&
      Array.isArray(spec.multi?.items) &&
      spec.multi.items.length > 0
    ) {
      ctx.warnings.add(`項目「${field.label}」: 選択した値が現在の選択肢に存在しません`);
    }
  }

  ctx.countCache?.set(cacheKey, count);
  return count;
}
