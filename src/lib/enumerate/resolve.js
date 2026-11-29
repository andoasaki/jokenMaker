/**
 * ディメンションごとに、親の割り当て値から候補値を解決する。
 * - 単一項目: 1項目の値
 * - 共有ドロップダウン: グループ内の全項目を同時に設定
 */

import { SpecError } from '../errors.js';
import { countDateSpec, iterateDateSpec } from './date.js';
import { countMulti, listMultiIndexes } from './multi.js';

/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').FieldSpec} FieldSpec */
/** @typedef {import('../../types.js').EngineContext} EngineContext */
/** @typedef {import('../../types.js').Candidate} Candidate */
/** @typedef {import('../../types.js').Option} Option */

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} assigned
 * @returns {Object.<string, string|null>}
 */
function buildArgValues(dimension, assigned) {
  /** @type {Object.<string, string|null>} */
  const argValues = {};
  for (const arg of dimension.args || []) {
    argValues[arg.name] = assigned[arg.from] ?? null;
  }
  return argValues;
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} assigned
 * @returns {string}
 */
function buildCacheKey(dimension, assigned) {
  /** @type {string[]} */
  const parts = [];
  for (const arg of dimension.args || []) {
    const value = assigned[arg.from] ?? null;
    parts.push(`${arg.name}=${value === null ? '\u0000NULL' : JSON.stringify(value)}`);
  }
  return `${dimension.id}\u0000${parts.join('&')}`;
}

/**
 * 候補の同一性キー。項目ID順に正規化する。
 * @param {Object.<string, string|null>} values
 * @returns {string}
 */
export function candidateKey(values) {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((key) => [key, values[key] ?? null]),
  );
}

/**
 * @param {Object.<string, string|null>} values
 * @param {string|null} optionKey
 * @returns {Candidate}
 */
function makeCandidate(values, optionKey = null) {
  return { values, optionKey, key: candidateKey(values) };
}

/**
 * @param {string} fieldId
 * @param {string|null} value
 * @returns {Candidate}
 */
function fieldCandidate(fieldId, value) {
  return makeCandidate({ [fieldId]: value }, value);
}

/**
 * @param {DimensionConfig} dimension
 * @returns {Candidate}
 */
function nullGroupCandidate(dimension) {
  /** @type {Object.<string, string|null>} */
  const values = {};
  for (const fieldId of dimension.fieldIds) values[fieldId] = null;
  return makeCandidate(values, null);
}

/**
 * @param {DimensionConfig} dimension
 * @param {'empty'|'null'} mode
 * @returns {Candidate}
 */
function emptyMultiCandidate(dimension, mode) {
  /** @type {Object.<string, string|null>} */
  const values = {};
  for (const fieldId of dimension.fieldIds) values[fieldId] = mode === 'null' ? null : '';
  return makeCandidate(values, '');
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} argValues
 * @param {EngineContext} ctx
 * @returns {Promise<Option[]>}
 */
async function getOptions(dimension, argValues, ctx) {
  const result = await ctx.optionProvider(dimension, argValues);
  if (result.truncated) {
    ctx.warnings.add(
      `条件「${dimension.label}」: 選択肢が取得上限に達したため、一部の選択肢のみ使用します`,
    );
  }
  if (result.options.length === 0 && (dimension.args || []).length > 0) {
    ctx.warnings.add(`条件「${dimension.label}」: 親条件によって選択肢が0件です`);
  }
  return result.options;
}

/**
 * @param {string[]} domain
 * @param {FieldSpec} spec
 * @param {boolean} nullable
 * @param {string} label
 * @returns {(string|null)[]}
 */
function resolveScalarValues(domain, spec, nullable, label) {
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
    for (const value of domain) {
      if (selected.has(value)) push(value);
    }
  } else {
    throw new SpecError(`条件「${label}」: 値の指定モードが不正です: ${String(spec.mode)}`);
  }

  if (spec.includeNull && nullable) out.push(null);
  return out;
}

/**
 * @param {string[]} domain
 * @param {FieldSpec} spec
 * @param {string} label
 * @returns {number}
 */
function countScalar(domain, spec, label) {
  if (spec.mode === 'all') return new Set(domain).size;
  if (spec.mode !== 'selected') {
    throw new SpecError(`条件「${label}」: 値の指定モードが不正です: ${String(spec.mode)}`);
  }
  const selected = new Set(spec.values || []);
  let matched = 0;
  for (const value of new Set(domain)) {
    if (selected.has(value)) matched += 1;
  }
  return matched;
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} assigned
 * @param {FieldSpec} spec
 * @param {EngineContext} ctx
 * @returns {Promise<Candidate[]>}
 */
export async function resolveCandidates(dimension, assigned, spec, ctx) {
  const argValues = buildArgValues(dimension, assigned);
  const cacheKey = buildCacheKey(dimension, assigned);
  const cached = ctx.candidateCache.get(cacheKey);
  if (cached !== undefined) return cached;

  /** @type {Candidate[]} */
  let candidates;

  if (dimension.kind === 'field') {
    const field = dimension.field;
    if (!field) throw new SpecError(`条件「${dimension.label}」: 項目定義がありません`);

    if (field.type === 'checkbox') {
      /** @type {(string|null)[]} */
      const values =
        spec.mode === 'all'
          ? ['Y', null]
          : [
              ...((spec.values || []).includes('Y') ? ['Y'] : []),
              ...(spec.includeNull ? [null] : []),
            ];
      candidates = values.map((value) => fieldCandidate(field.id, value));
    } else if (field.type === 'calendar') {
      /** @type {(string|null)[]} */
      const values = Array.from(iterateDateSpec(spec, ctx.config.defaults));
      if (spec.includeNull && field.nullable) values.push(null);
      candidates = values.map((value) => fieldCandidate(field.id, value));
    } else if (field.type === 'radio') {
      const domain = (dimension.options || []).map((option) => option.value);
      const values = resolveScalarValues(domain, spec, dimension.nullable, dimension.label);
      candidates = values.map((value) => fieldCandidate(field.id, value));
    } else {
      throw new SpecError(`条件「${dimension.label}」: 未対応の項目タイプです: ${field.type}`);
    }
  } else if (dimension.kind === 'dropdownGroup') {
    const options = await getOptions(dimension, argValues, ctx);

    if (dimension.type === 'dropdown') {
      const selected = spec.mode === 'selected' ? new Set(spec.values || []) : null;
      const matched = selected
        ? options.filter((option) => selected.has(option.value))
        : options;

      candidates = matched.map((option) => makeCandidate(option.values || {}, option.value));
      if (spec.includeNull && dimension.nullable) {
        candidates.push(nullGroupCandidate(dimension));
      }
    } else if (dimension.type === 'multiSelect') {
      const items = spec.multi?.items ?? 'all';
      const itemSet = items === 'all' ? null : new Set(items);
      const universe = itemSet
        ? options.filter((option) => itemSet.has(option.value))
        : options;

      const indexesList = listMultiIndexes(
        universe.length,
        /** @type {import('../../types.js').MultiSpec} */ (spec.multi),
        { label: `条件「${dimension.label}」` },
      );

      candidates = indexesList.map((indexes) => {
        if (indexes.length === 0) {
          return emptyMultiCandidate(
            dimension,
            ctx.config.defaults.multiSelectEmpty === 'null' ? 'null' : 'empty',
          );
        }
        /** @type {Object.<string, string|null>} */
        const values = {};
        for (const fieldId of dimension.fieldIds) {
          values[fieldId] = indexes
            .map((index) => universe[index].values?.[fieldId] ?? '')
            .join(',');
        }
        const optionKey = indexes.map((index) => universe[index].value).join('||');
        return makeCandidate(values, optionKey);
      });
    } else {
      throw new SpecError(
        `条件「${dimension.label}」: 未対応のグループタイプです: ${dimension.type}`,
      );
    }
  } else {
    throw new SpecError(`条件「${dimension.label}」: 未対応のディメンションです`);
  }

  if (
    candidates.length === 0 &&
    spec.mode === 'selected' &&
    (spec.values || []).length > 0
  ) {
    ctx.warnings.add(`条件「${dimension.label}」: 選択した値が現在の選択肢に存在しません`);
  }
  if (
    dimension.type === 'multiSelect' &&
    candidates.length === 0 &&
    Array.isArray(spec.multi?.items) &&
    spec.multi.items.length > 0
  ) {
    ctx.warnings.add(`条件「${dimension.label}」: 選択した値が現在の選択肢に存在しません`);
  }

  ctx.candidateCache.set(cacheKey, candidates);
  return candidates;
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} assigned
 * @param {FieldSpec} spec
 * @param {EngineContext} ctx
 * @returns {Promise<bigint>}
 */
export async function resolveCandidateCount(dimension, assigned, spec, ctx) {
  const argValues = buildArgValues(dimension, assigned);
  const cacheKey = buildCacheKey(dimension, assigned);

  const cached = ctx.countCache?.get(cacheKey);
  if (cached !== undefined) return cached;

  /** @type {bigint} */
  let count;

  if (dimension.kind === 'field') {
    const field = dimension.field;
    if (!field) throw new SpecError(`条件「${dimension.label}」: 項目定義がありません`);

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
      const domain = (dimension.options || []).map((option) => option.value);
      let n = countScalar(domain, spec, dimension.label);
      if (spec.includeNull && dimension.nullable) n += 1;
      count = BigInt(n);
    } else {
      throw new SpecError(`条件「${dimension.label}」: 未対応の項目タイプです: ${field.type}`);
    }
  } else if (dimension.kind === 'dropdownGroup') {
    const options = await getOptions(dimension, argValues, ctx);

    if (dimension.type === 'dropdown') {
      const selected = spec.mode === 'selected' ? new Set(spec.values || []) : null;
      let n = selected
        ? options.filter((option) => selected.has(option.value)).length
        : options.length;
      if (spec.includeNull && dimension.nullable) n += 1;
      count = BigInt(n);
    } else if (dimension.type === 'multiSelect') {
      const items = spec.multi?.items ?? 'all';
      const itemSet = items === 'all' ? null : new Set(items);
      const universe = itemSet
        ? options.filter((option) => itemSet.has(option.value))
        : options;
      count = countMulti(
        universe.length,
        /** @type {import('../../types.js').MultiSpec} */ (spec.multi),
      );
    } else {
      throw new SpecError(
        `条件「${dimension.label}」: 未対応のグループタイプです: ${dimension.type}`,
      );
    }
  } else {
    throw new SpecError(`条件「${dimension.label}」: 未対応のディメンションです`);
  }

  if (count === 0n) {
    if (spec.mode === 'selected' && (spec.values || []).length > 0) {
      ctx.warnings.add(`条件「${dimension.label}」: 選択した値が現在の選択肢に存在しません`);
    }
    if (
      dimension.type === 'multiSelect' &&
      Array.isArray(spec.multi?.items) &&
      spec.multi.items.length > 0
    ) {
      ctx.warnings.add(`条件「${dimension.label}」: 選択した値が現在の選択肢に存在しません`);
    }
  }

  ctx.countCache?.set(cacheKey, count);
  return count;
}
