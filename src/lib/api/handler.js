/**
 * APIルート共通処理。
 */

import { SpecError } from '../errors.js';
import { loadConfig } from '../config/load.js';
import { buildPlan } from '../enumerate/plan.js';
import { normalizeSpecs } from '../enumerate/specs.js';
import { createContext } from './context.js';

/**
 * @param {Request} request
 * @returns {Promise<Record<string, unknown>>}
 */
export async function readJson(request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new SpecError('リクエストボディはJSONオブジェクトで指定してください');
    }
    return /** @type {Record<string, unknown>} */ (body);
  } catch (error) {
    if (error instanceof SpecError) throw error;
    throw new SpecError('リクエストボディのJSON解析に失敗しました');
  }
}

/**
 * 設定・プラン・specs・コンテキストをまとめて準備する。
 * @param {Record<string, unknown>} body
 * @param {{refresh?: boolean}} [options]
 * @returns {Promise<{
 *   config: import('../../types.js').AppConfig,
 *   plan: import('../../types.js').Plan,
 *   specs: import('../../types.js').Specs,
 *   ctx: import('../../types.js').EngineContext
 * }>}
 */
export async function prepare(body, options = {}) {
  const config = await loadConfig();
  const plan = buildPlan(config);
  const specs = normalizeSpecs(config, body.specs);
  const ctx = createContext(config, { refresh: Boolean(options.refresh) });
  return { config, plan, specs, ctx };
}

/**
 * @param {Record<string, unknown>} body
 * @returns {'full'|'pairwise'}
 */
export function getMode(body) {
  return body.mode === 'pairwise' ? 'pairwise' : 'full';
}
