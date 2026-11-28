/**
 * 項目の依存関係を解決し、展開順序を決める。
 */

import { ConfigError } from '../errors.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').Plan} Plan */

/**
 * @param {AppConfig} config
 * @returns {Plan}
 */
export function buildPlan(config) {
  /** @type {Map<string, FieldConfig>} */
  const byId = new Map(config.fields.map((field) => [field.id, field]));
  /** @type {Map<string, number>} */
  const position = new Map(config.fields.map((field, index) => [field.id, index]));
  /** @type {Map<string, string[]>} */
  const deps = new Map();

  for (const field of config.fields) {
    const parents = new Set((field.args || []).map((arg) => arg.from));
    deps.set(field.id, [...parents]);
  }

  /** @type {Map<string, number>} */
  const indegree = new Map();
  /** @type {Map<string, string[]>} */
  const children = new Map(config.fields.map((field) => [field.id, []]));

  for (const field of config.fields) {
    const parents = deps.get(field.id) || [];
    indegree.set(field.id, parents.length);
    for (const parent of parents) {
      const list = children.get(parent);
      if (list) list.push(field.id);
    }
  }

  /** @type {string[]} */
  const queue = config.fields
    .filter((field) => (indegree.get(field.id) || 0) === 0)
    .map((field) => field.id);

  /** @type {FieldConfig[]} */
  const order = [];

  while (queue.length > 0) {
    queue.sort((a, b) => (position.get(a) || 0) - (position.get(b) || 0));
    const id = /** @type {string} */ (queue.shift());
    const field = byId.get(id);
    if (!field) continue;
    order.push(field);

    for (const child of children.get(id) || []) {
      const next = (indegree.get(child) || 0) - 1;
      indegree.set(child, next);
      if (next === 0) queue.push(child);
    }
  }

  if (order.length !== config.fields.length) {
    const missing = config.fields.filter((field) => !order.includes(field)).map((field) => field.id);
    throw new ConfigError(`依存関係が循環しています: ${missing.join(', ')}`);
  }

  return { config, order, byId, deps, position };
}

/**
 * 指定した項目とその祖先だけを含むサブプランを作る。
 * 条件付き項目の親候補を列挙する用途で使用する。
 * @param {Plan} plan
 * @param {string[]} ids
 * @returns {Plan}
 */
export function buildSubPlan(plan, ids) {
  /** @type {Set<string>} */
  const included = new Set(ids);
  /** @type {string[]} */
  const stack = [...ids];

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
    order: plan.order.filter((field) => included.has(field.id)),
  };
}

/**
 * 項目の直接の親IDを返す。
 * @param {FieldConfig} field
 * @returns {string[]}
 */
export function parentIdsOf(field) {
  return [...new Set((field.args || []).map((arg) => arg.from))];
}
