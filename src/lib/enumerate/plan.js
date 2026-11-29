/**
 * ディメンションの依存関係を解決し、展開順序を決める。
 */

import { ConfigError } from '../errors.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').Plan} Plan */

/**
 * @param {AppConfig} config
 * @returns {Plan}
 */
export function buildPlan(config) {
  const dimensions = config.dimensions;

  /** @type {Map<string, DimensionConfig>} */
  const byDimensionId = new Map(dimensions.map((dimension) => [dimension.id, dimension]));
  /** @type {Map<string, DimensionConfig>} */
  const dimensionByFieldId = new Map();
  for (const dimension of dimensions) {
    for (const fieldId of dimension.fieldIds) {
      dimensionByFieldId.set(fieldId, dimension);
    }
  }

  /** @type {Map<string, string[]>} */
  const deps = new Map();
  /** @type {Map<string, string[]>} */
  const children = new Map(dimensions.map((dimension) => [dimension.id, []]));
  /** @type {Map<string, number>} */
  const indegree = new Map();

  for (const dimension of dimensions) {
    /** @type {Set<string>} */
    const parents = new Set();
    for (const arg of dimension.args || []) {
      const parent = dimensionByFieldId.get(arg.from);
      if (!parent) {
        throw new ConfigError(
          `ディメンション「${dimension.label}」: 引数「${arg.name}」の参照先が見つかりません`,
        );
      }
      parents.add(parent.id);
    }
    const parentIds = [...parents];
    deps.set(dimension.id, parentIds);
    indegree.set(dimension.id, parentIds.length);
    for (const parentId of parentIds) {
      const list = children.get(parentId);
      if (list) list.push(dimension.id);
    }
  }

  const initialPosition = new Map(
    config.dimensions.map((dimension, index) => [dimension.id, index]),
  );

  /** @type {string[]} */
  const queue = dimensions
    .filter((dimension) => (indegree.get(dimension.id) || 0) === 0)
    .map((dimension) => dimension.id);

  /** @type {DimensionConfig[]} */
  const order = [];

  while (queue.length > 0) {
    queue.sort((a, b) => (initialPosition.get(a) || 0) - (initialPosition.get(b) || 0));
    const id = /** @type {string} */ (queue.shift());
    const dimension = byDimensionId.get(id);
    if (!dimension) continue;
    order.push(dimension);

    for (const child of children.get(id) || []) {
      const next = (indegree.get(child) || 0) - 1;
      indegree.set(child, next);
      if (next === 0) queue.push(child);
    }
  }

  if (order.length !== dimensions.length) {
    const missing = dimensions
      .filter((dimension) => !order.includes(dimension))
      .map((dimension) => dimension.id);
    throw new ConfigError(`依存関係が循環しています: ${missing.join(', ')}`);
  }

  /** @type {Map<string, number>} */
  const position = new Map(order.map((dimension, index) => [dimension.id, index]));
  /** @type {Map<string, number>} */
  const fieldPosition = new Map();
  for (const dimension of order) {
    for (const fieldId of dimension.fieldIds) {
      fieldPosition.set(fieldId, /** @type {number} */ (position.get(dimension.id)));
    }
  }

  return {
    config,
    order,
    byDimensionId,
    dimensionByFieldId,
    deps,
    position,
    fieldPosition,
  };
}

/**
 * 指定したディメンションとその祖先だけを含むサブプランを作る。
 * @param {Plan} plan
 * @param {string[]} dimensionIds
 * @returns {Plan}
 */
export function buildSubPlan(plan, dimensionIds) {
  /** @type {Set<string>} */
  const included = new Set(dimensionIds);
  /** @type {string[]} */
  const stack = [...dimensionIds];

  while (stack.length > 0) {
    const id = /** @type {string} */ (stack.pop());
    for (const parent of plan.deps.get(id) || []) {
      if (!included.has(parent)) {
        included.add(parent);
        stack.push(parent);
      }
    }
  }

  return {
    ...plan,
    order: plan.order.filter((dimension) => included.has(dimension.id)),
  };
}

/**
 * ディメンションの直接の親ディメンションIDを返す。
 * @param {Plan} plan
 * @param {DimensionConfig} dimension
 * @returns {string[]}
 */
export function parentDimensionIds(plan, dimension) {
  /** @type {Set<string>} */
  const parents = new Set();
  for (const arg of dimension.args || []) {
    const parent = plan.dimensionByFieldId.get(arg.from);
    if (parent) parents.add(parent.id);
  }
  return [...parents];
}
