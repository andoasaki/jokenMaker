/**
 * アプリ共通のエラークラス。
 */

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {{status?: number, code?: string, details?: string[]}} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = options.status ?? 500;
    this.code = options.code ?? 'APP_ERROR';
    this.details = options.details ?? [];
  }
}

export class ConfigError extends AppError {
  /**
   * @param {string} message
   * @param {{details?: string[]}} [options]
   */
  constructor(message, options = {}) {
    super(message, { status: 500, code: 'CONFIG_ERROR', details: options.details });
  }
}

export class SpecError extends AppError {
  /**
   * @param {string} message
   * @param {{details?: string[]}} [options]
   */
  constructor(message, options = {}) {
    super(message, { status: 400, code: 'SPEC_ERROR', details: options.details });
  }
}

export class LimitError extends AppError {
  /**
   * @param {string} message
   * @param {{details?: string[]}} [options]
   */
  constructor(message, options = {}) {
    super(message, { status: 400, code: 'LIMIT_ERROR', details: options.details });
  }
}

export class DbError extends AppError {
  /**
   * @param {string} message
   * @param {{details?: string[]}} [options]
   */
  constructor(message, options = {}) {
    super(message, { status: 502, code: 'DB_ERROR', details: options.details });
  }
}

/**
 * エラーをJSONレスポンスへ変換する。
 * @param {unknown} error
 * @returns {Response}
 */
export function toErrorResponse(error) {
  const err = error instanceof AppError
    ? error
    : new AppError(error instanceof Error ? error.message : String(error));

  if (err.status >= 500) {
    console.error('[joken-maker]', err);
  }

  return Response.json(
    {
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    },
    { status: err.status, headers: { 'Cache-Control': 'no-store' } },
  );
}
