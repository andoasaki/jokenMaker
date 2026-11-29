/**
 * 選択肢取得SQLの実行と、結果行から選択肢へのマッピング。
 * 値は必ず req.input でパラメータ化する。
 * 共有ドロップダウンは、グループ内の全項目（パラメータ＋ラベル）の列を読み取る。
 */

import { DbError, SpecError } from '../errors.js';
import { parseDate } from '../enumerate/date.js';
import { getPool, sql } from './pool.js';

/** @typedef {import('../../types.js').DimensionConfig} DimensionConfig */
/** @typedef {import('../../types.js').OptionResult} OptionResult */
/** @typedef {import('../../types.js').Option} Option */

/**
 * @param {import('mssql').Request} request
 * @param {import('../../types.js').ArgConfig} arg
 * @param {string|null|undefined} rawValue
 */
function bindArg(request, arg, rawValue) {
  const type = arg.type || 'varchar';

  if (type === 'varchar' || type === 'string') {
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
 * @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
function toLowerRow(row) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    out[key.toLowerCase()] = value;
  }
  return out;
}

/**
 * 選択肢SQLの結果行から、複合キー・ラベル・全項目値を作る。
 * 列順には依存せず、列名で値を取得する。
 * @param {DimensionConfig} dimension
 * @param {Record<string, any>[]} rows
 * @returns {{options: Option[], warnings: string[]}}
 */
export function buildOptionsFromRows(dimension, rows) {
  if (!rows || rows.length === 0) {
    return { options: [], warnings: [] };
  }

  const firstRowKeys = new Set(Object.keys(rows[0]).map((key) => key.toLowerCase()));
  const missing = dimension.fields
    .filter((field) => !firstRowKeys.has(field.id.toLowerCase()))
    .map((field) => field.id);
  if (missing.length > 0) {
    throw new DbError(
      `ディメンション「${dimension.label}」の選択肢SQLに必要な列がありません: ${missing.join(', ')}`,
    );
  }

  /** @type {Option[]} */
  const options = [];
  /** @type {Set<string>} */
  const seenKeys = new Set();
  let duplicateCount = 0;

  for (const row of rows) {
    const lower = toLowerRow(row);

    /** @type {Object.<string, string|null>} */
    const values = {};
    for (const field of dimension.fields) {
      const raw = lower[field.id.toLowerCase()];

      if (field.isParameter) {
        if (raw === null || raw === undefined) {
          throw new DbError(
            `ディメンション「${dimension.label}」: 選択肢SQLの列「${field.id}」がNULLです`,
          );
        }
        values[field.id] = String(raw);
      } else {
        values[field.id] = raw === null || raw === undefined ? '' : String(raw);
      }

      if (
        dimension.type === 'multiSelect' &&
        field.isParameter &&
        String(values[field.id] ?? '').includes(',')
      ) {
        throw new SpecError(
          `ディメンション「${dimension.label}」: 複数選択のパラメータ値にカンマが含まれています（${field.id}）`,
        );
      }
    }

    const key = JSON.stringify(
      dimension.keyFieldIds.map((fieldId) => [fieldId, values[fieldId] ?? null]),
    );

    if (seenKeys.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(key);

    const labelParts = dimension.labelFieldIds
      .map((fieldId) => values[fieldId] ?? '')
      .filter((value) => value !== '');
    const parameterParts = dimension.parameterFieldIds
      .map((fieldId) => values[fieldId] ?? '')
      .filter((value) => value !== '');
    const label =
      labelParts.length > 0
        ? labelParts.join(' / ')
        : parameterParts.length > 0
          ? parameterParts.join(' / ')
          : key;

    options.push({ value: key, label, values });
  }

  const warnings = [];
  if (duplicateCount > 0) {
    // 同じ複合キーでラベル・値が異なる行があるか確認する
    let mismatch = false;
    const byKey = new Map(options.map((option) => [option.value, option]));
    for (const row of rows) {
      const lower = toLowerRow(row);
      /** @type {Object.<string, string|null>} */
      const values = {};
      for (const field of dimension.fields) {
        const raw = lower[field.id.toLowerCase()];
        values[field.id] =
          raw === null || raw === undefined ? (field.isParameter ? null : '') : String(raw);
      }
      const key = JSON.stringify(
        dimension.keyFieldIds.map((fieldId) => [fieldId, values[fieldId] ?? null]),
      );
      const existing = byKey.get(key);
      if (existing && JSON.stringify(existing.values) !== JSON.stringify(values)) {
        mismatch = true;
        break;
      }
    }

    warnings.push(
      `ディメンション「${dimension.label}」: 複合キーが重複する選択肢を ${duplicateCount} 件除外しました${
        mismatch ? '（同じキーでラベル・値が異なります）' : ''
      }`,
    );
  }

  return { options, warnings };
}

/**
 * @param {DimensionConfig} dimension
 * @param {Object.<string, string|null>} argValues
 * @returns {Promise<OptionResult>}
 */
export async function fetchOptions(dimension, argValues) {
  if (dimension.kind !== 'dropdownGroup' || !dimension.sql) {
    throw new SpecError(`ディメンション「${dimension.label}」は選択肢取得の対象ではありません`);
  }

  try {
    const pool = await getPool();
    const request = pool.request();

    for (const arg of dimension.args || []) {
      bindArg(request, arg, argValues[arg.name]);
    }

    const result = await request.query(dimension.sql);
    const rows = result.recordset || [];
    const { options, warnings } = buildOptionsFromRows(dimension, rows);

    const maxRows = Number(process.env.MAX_OPTION_ROWS || 10_000);
    const truncated = options.length > maxRows;

    return {
      options: truncated ? options.slice(0, maxRows) : options,
      truncated,
      warnings,
    };
  } catch (error) {
    if (error instanceof SpecError || error instanceof DbError) throw error;
    throw new DbError(`ディメンション「${dimension.label}」の選択肢取得に失敗しました`, {
      details: [error instanceof Error ? error.message : String(error)],
    });
  }
}
