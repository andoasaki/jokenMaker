/**
 * 設定用テーブルから設定を読み込む。
 * 設定SQLは config/sql/load-config.sql（1ファイル・2結果セット）。
 * 実ファイルは config/sql/load-config.example.sql をコピーして作成する。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { getPool } from '../db/pool.js';
import { ConfigError } from '../errors.js';
import { buildConfigFromRows, resolveDefaults } from './build.js';
import { assertReadOnlySql } from './sql.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */

/**
 * @type {{path: string, mtimeMs: number, config: AppConfig|null}}
 */
let cache = { path: '', mtimeMs: -1, config: null };

/**
 * @returns {string}
 */
function resolveConfigSqlPath() {
  return path.resolve(
    /* turbopackIgnore: true */
    process.env.CONFIG_SQL_PATH || path.join(process.cwd(), 'config', 'sql', 'load-config.sql'),
  );
}

/**
 * @returns {Promise<AppConfig>}
 */
export async function loadConfig() {
  const sqlPath = resolveConfigSqlPath();

  let stat;
  try {
    stat = await fs.stat(sqlPath);
  } catch (error) {
    const code = /** @type {{code?: string}} */ (error).code;
    if (code === 'ENOENT') {
      throw new ConfigError(`設定SQLが見つかりません: ${sqlPath}`, {
        details: [
          'config/sql/load-config.example.sql をコピーして config/sql/load-config.sql を作成してください（CONFIG_SQL_PATH で変更可能）',
        ],
      });
    }
    throw new ConfigError(`設定SQLを確認できません: ${sqlPath}`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  if (cache.path === sqlPath && cache.mtimeMs === stat.mtimeMs && cache.config) {
    return cache.config;
  }

  let sqlText;
  try {
    sqlText = await fs.readFile(sqlPath, 'utf8');
  } catch (error) {
    throw new ConfigError(`設定SQLを読み込めません: ${sqlPath}`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  try {
    assertReadOnlySql(sqlText, '設定SQL', { allowMultiple: true });
  } catch (error) {
    throw new ConfigError(error instanceof Error ? error.message : String(error));
  }

  let result;
  try {
    const pool = await getPool();
    const request = pool.request();
    result = await request.query(sqlText);
  } catch (error) {
    throw new ConfigError('設定SQLの実行に失敗しました', {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }

  const recordsets = result.recordsets || [];
  if (recordsets.length < 2) {
    throw new ConfigError(
      '設定SQLは2つの結果セットを返してください（1つ目: 検索条件項目、2つ目: ドロップダウン設定）',
      {
        details: [`実際の結果セット数: ${recordsets.length}`],
      },
    );
  }

  const config = buildConfigFromRows(recordsets[0] || [], recordsets[1] || [], resolveDefaults());
  cache = { path: sqlPath, mtimeMs: stat.mtimeMs, config };
  return config;
}

/**
 * 設定キャッシュを破棄して再読み込みする。
 * @returns {Promise<AppConfig>}
 */
export async function reloadConfig() {
  cache = { path: '', mtimeMs: -1, config: null };
  return loadConfig();
}

/**
 * テスト用にキャッシュを破棄する。
 */
export function clearConfigCache() {
  cache = { path: '', mtimeMs: -1, config: null };
}
