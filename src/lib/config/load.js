/**
 * YAML設定ファイルの読み込み。mtimeが変わった場合に再読み込みする。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { ConfigError } from '../errors.js';
import { validateConfig } from './schema.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */

/**
 * @type {{path: string, mtimeMs: number, config: AppConfig|null}}
 */
let cache = { path: '', mtimeMs: -1, config: null };

/**
 * 設定ファイルの既定パス。
 * @returns {string}
 */
function defaultConfigPath() {
  return path.resolve(
    /* turbopackIgnore: true */
    process.env.CONFIG_PATH || path.join(process.cwd(), 'config', 'search-fields.yaml'),
  );
}

/**
 * @returns {Promise<AppConfig>}
 */
export async function loadConfig() {
  const filePath = defaultConfigPath();

  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch (error) {
    const code = /** @type {{code?: string}} */ (error).code;
    if (code === 'ENOENT') {
      throw new ConfigError(`設定ファイルが見つかりません: ${filePath}`);
    }
    throw new ConfigError(`設定ファイルを確認できません: ${filePath}`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  if (cache.path === filePath && cache.mtimeMs === stat.mtimeMs && cache.config) {
    return cache.config;
  }

  let text;
  try {
    text = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    throw new ConfigError(`設定ファイルを読み込めません: ${filePath}`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  let raw;
  try {
    raw = YAML.parse(text);
  } catch (error) {
    throw new ConfigError(`YAMLの解析に失敗しました: ${filePath}`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  const config = validateConfig(raw, filePath);
  cache = { path: filePath, mtimeMs: stat.mtimeMs, config };
  return config;
}

/**
 * テスト用にキャッシュを破棄する。
 */
export function clearConfigCache() {
  cache = { path: '', mtimeMs: -1, config: null };
}
