/**
 * 選択肢取得SQLの実行。値は必ず req.input でパラメータ化する。
 */

import { DbError, SpecError } from '../errors.js';
import { parseDate } from '../enumerate/date.js';
import { getPool, sql } from './pool.js';

/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').OptionResult} OptionResult */

/**
 * @param {import('mssql').Request} request
 * @param {import('../../types.js').ArgConfig} arg
 * @param {string|null|undefined} rawValue
 */
function bindArg(request, arg, rawValue) {
  const type = arg.type || 'string';

  if (type === 'string') {
    const value = rawValue === null || rawValue === undefined ? null : String(rawValue);
    request.input(arg.name, sql.NVarChar(sql.MAX), value);
    return;
  }

  if (type === 'decimal') {
    if (rawValue === null || rawValue === undefined) {
      request.input(arg.name, sql.Decimal(25, 10), null);
      return;
    }
    const text = String(rawValue);
    if (!/^-?\d+(\.\d+)?$/.test(text)) {
      throw new SpecError(`引数「${arg.name}」: 数値として解釈できません: ${text}`);
    }
    request.input(arg.name, sql.Decimal(25, 10), text);
    return;
  }

  if (type === 'date') {
    if (rawValue === null || rawValue === undefined) {
      request.input(arg.name, sql.Date, null);
      return;
    }
    const date = parseDate(String(rawValue));
    request.input(arg.name, sql.Date, new Date(Date.UTC(date.y, date.mo - 1, date.d)));
    return;
  }

  throw new SpecError(`引数「${arg.name}」: 未対応の型です: ${type}`);
}

/**
 * @param {FieldConfig} field
 * @param {Object.<string, string|null>} argValues
 * @returns {Promise<OptionResult>}
 */
export async function fetchOptions(field, argValues) {
  if (field.type !== 'dropdown' && field.type !== 'multiSelect') {
    throw new SpecError(`項目「${field.label}」は選択肢取得の対象ではありません`);
  }

  try {
    const pool = await getPool();
    const request = pool.request();

    for (const arg of field.args || []) {
      bindArg(request, arg, argValues[arg.name]);
    }

    const result = await request.query(field.sql);
    const rows = result.recordset || [];

    if (rows.length > 0) {
      if (!Object.prototype.hasOwnProperty.call(rows[0], 'value')) {
        throw new DbError(
          `項目「${field.label}」の選択肢SQLに value 列がありません（AS value で別名を付けてください）`,
        );
      }
      if (!Object.prototype.hasOwnProperty.call(rows[0], 'label')) {
        throw new DbError(
          `項目「${field.label}」の選択肢SQLに label 列がありません（AS label で別名を付けてください）`,
        );
      }
    }

    /** @type {import('../../types.js').Option[]} */
    const options = [];
    /** @type {Set<string>} */
    const seen = new Set();

    for (const row of rows) {
      if (row.value === null || row.value === undefined) continue;
      const value = String(row.value);
      if (seen.has(value)) continue;
      seen.add(value);
      options.push({
        value,
        label: row.label === null || row.label === undefined ? value : String(row.label),
      });
    }

    const maxRows = Number(process.env.MAX_OPTION_ROWS || 10_000);
    const truncated = options.length > maxRows;

    return {
      options: truncated ? options.slice(0, maxRows) : options,
      truncated,
    };
  } catch (error) {
    if (error instanceof SpecError) throw error;
    throw new DbError(`項目「${field.label}」の選択肢取得に失敗しました`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }
}
