/**
 * SQL Server接続プール。Next.jsのHMRで再接続しないよう globalThis に保持する。
 */

import sql from 'mssql';
import { DbError } from '../errors.js';

/**
 * @returns {string}
 */
function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new DbError(`環境変数 ${name} が設定されていません`);
  }
  return value;
}

/**
 * @returns {import('mssql').ConnectionPool}
 */
function getGlobalPoolPromise() {
  const globalStore = /** @type {{__jokenMssqlPool?: Promise<import('mssql').ConnectionPool>}} */ (
    globalThis
  );

  if (!globalStore.__jokenMssqlPool) {
    const config = {
      server: requireEnv('DB_SERVER'),
      port: Number(process.env.DB_PORT || 1433),
      database: requireEnv('DB_DATABASE'),
      user: requireEnv('DB_USER'),
      password: requireEnv('DB_PASSWORD'),
      options: {
        encrypt: process.env.DB_ENCRYPT !== 'false',
        trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
        enableArithAbort: true,
        useUTC: true,
      },
      pool: {
        max: Number(process.env.DB_POOL_MAX || 5),
        min: 0,
        idleTimeoutMillis: 30_000,
      },
      requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT || 30_000),
      connectionTimeout: Number(process.env.DB_CONNECT_TIMEOUT || 15_000),
    };

    globalStore.__jokenMssqlPool = new sql.ConnectionPool(config)
      .connect()
      .catch((error) => {
        globalStore.__jokenMssqlPool = undefined;
        throw new DbError('SQL Serverへの接続に失敗しました', {
          details: [error instanceof Error ? error.message : String(error)],
        });
      });
  }

  return globalStore.__jokenMssqlPool;
}

/**
 * @returns {Promise<import('mssql').ConnectionPool>}
 */
export async function getPool() {
  return getGlobalPoolPromise();
}

/**
 * テスト・終了処理用。
 */
export async function closePool() {
  const globalStore = /** @type {{__jokenMssqlPool?: Promise<import('mssql').ConnectionPool>}} */ (
    globalThis
  );
  if (globalStore.__jokenMssqlPool) {
    try {
      const pool = await globalStore.__jokenMssqlPool;
      await pool.close();
    } catch {
      // ignore
    }
    globalStore.__jokenMssqlPool = undefined;
  }
}

export { sql };
