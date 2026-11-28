/**
 * 設定ファイル（YAML）のスキーマ定義と検証。
 */

import { z } from 'zod';
import { ConfigError } from '../errors.js';
import { defaultArgType, isValidArgType } from '../argTypes.js';
import { isValidDate, parseDate } from '../enumerate/date.js';

/**
 * @typedef {import('../../types.js').AppConfig} AppConfig
 * @typedef {import('../../types.js').FieldConfig} FieldConfig
 */

const ARG_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ID_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

const optionSchema = z
  .object({
    value: z.string(),
    label: z.string(),
  })
  .strict();

const argSchema = z
  .object({
    name: z.string().regex(ARG_NAME_RE, '引数名は英数字・アンダースコアで指定してください'),
    from: z.string().min(1),
    type: z.enum(['string', 'decimal', 'date']).optional(),
  })
  .strict();

const baseShape = {
  id: z.string().regex(ID_RE, 'IDは英数字・アンダースコアで指定してください'),
  label: z.string().min(1),
  param: z.string().min(1),
  nullable: z.boolean().optional(),
};

const argsShape = {
  args: z.array(argSchema).optional(),
};

const checkboxSchema = z
  .object({
    ...baseShape,
    type: z.literal('checkbox'),
  })
  .strict();

const calendarSchema = z
  .object({
    ...baseShape,
    type: z.literal('calendar'),
  })
  .strict();

const radioSchema = z
  .object({
    ...baseShape,
    type: z.literal('radio'),
    options: z.array(optionSchema).min(2).max(4),
  })
  .strict();

const dropdownSchema = z
  .object({
    ...baseShape,
    ...argsShape,
    type: z.literal('dropdown'),
    sql: z.string().min(1),
  })
  .strict();

const multiSelectSchema = z
  .object({
    ...baseShape,
    ...argsShape,
    type: z.literal('multiSelect'),
    sql: z.string().min(1),
  })
  .strict();

const fieldSchema = z.discriminatedUnion('type', [
  checkboxSchema,
  calendarSchema,
  radioSchema,
  dropdownSchema,
  multiSelectSchema,
]);

const defaultsSchema = z
  .object({
    dateFormat: z.literal('yyyy/MM/dd'),
    minDate: z.string(),
    maxDate: z.string(),
    emptyLabel: z.string(),
    maxCases: z.number().int().positive(),
    multiSelectEmpty: z.enum(['empty', 'null']).optional().default('empty'),
  })
  .strict();

const rawConfigSchema = z
  .object({
    version: z.literal(1),
    defaults: defaultsSchema,
    fields: z.array(fieldSchema).min(1),
  })
  .strict();

/**
 * 文字列リテラルとコメントを取り除く（SQLの簡易検査用）。
 * @param {string} sql
 * @returns {string}
 */
function stripSqlLiteralsAndComments(sql) {
  return sql
    .replace(/--[^\n\r]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:""|[^"])*"/g, '""');
}

/**
 * SELECT / WITH 以外や更新系キーワードを検出する。
 * @param {string} sql
 * @param {string} context
 */
export function assertReadOnlySql(sql, context) {
  const withoutLeadingComments = sql
    .replace(/^\s*(?:--[^\n\r]*[\n\r]+|\/\*[\s\S]*?\*\/\s*)*/g, '')
    .trim();

  if (!/^(SELECT|WITH)\b/i.test(withoutLeadingComments)) {
    throw new Error(`${context}: SQLはSELECTまたはWITHで始めてください`);
  }

  const stripped = stripSqlLiteralsAndComments(withoutLeadingComments);
  if (stripped.includes(';')) {
    throw new Error(`${context}: 複数ステートメントは使用できません`);
  }

  const forbidden = /\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|GRANT|REVOKE|DENY|BACKUP|RESTORE)\b/i;
  const match = stripped.match(forbidden);
  if (match) {
    throw new Error(`${context}: 更新系キーワード「${match[1]}」は使用できません`);
  }
}

/**
 * Zodのエラーを文字列配列へ変換する。
 * @param {z.ZodError} error
 * @returns {string[]}
 */
function formatZodIssues(error) {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}`;
  });
}

/**
 * 依存関係の循環を検出する。
 * @param {FieldConfig[]} fields
 * @returns {string[]|null} 循環パス。なければnull
 */
function findCycle(fields) {
  /** @type {Map<string, Set<string>>} */
  const deps = new Map();
  for (const field of fields) {
    deps.set(field.id, new Set((field.args || []).map((arg) => arg.from)));
  }

  /** @type {Map<string, 0|1|2>} */
  const state = new Map();
  /** @type {string[]} */
  const stack = [];

  /**
   * @param {string} id
   * @returns {string[]|null}
   */
  function visit(id) {
    state.set(id, 1);
    stack.push(id);
    for (const parent of deps.get(id) || []) {
      if (!deps.has(parent)) continue;
      if (state.get(parent) === 1) {
        const start = stack.indexOf(parent);
        return [...stack.slice(start), parent];
      }
      if (!state.get(parent)) {
        const cycle = visit(parent);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  }

  for (const field of fields) {
    if (!state.get(field.id)) {
      const cycle = visit(field.id);
      if (cycle) return cycle;
    }
  }
  return null;
}

/**
 * 設定を検証し、既定値を補完した設定を返す。
 * @param {unknown} raw
 * @param {string} [source]
 * @returns {AppConfig}
 */
export function validateConfig(raw, source = '設定ファイル') {
  const parsed = rawConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConfigError(`${source}の形式が不正です`, {
      details: formatZodIssues(parsed.error),
    });
  }

  /** @type {AppConfig} */
  const config = parsed.data;
  /** @type {string[]} */
  const errors = [];

  // 既定値の日付範囲
  if (!isValidDate(config.defaults.minDate)) {
    errors.push(`defaults.minDate: 日付の形式が不正です: ${config.defaults.minDate}`);
  }
  if (!isValidDate(config.defaults.maxDate)) {
    errors.push(`defaults.maxDate: 日付の形式が不正です: ${config.defaults.maxDate}`);
  }
  if (errors.length === 0) {
    const min = parseDate(config.defaults.minDate);
    const max = parseDate(config.defaults.maxDate);
    if (min.day > max.day) {
      errors.push('defaults.minDate は defaults.maxDate 以前にしてください');
    }
  }

  /** @type {Map<string, FieldConfig>} */
  const byId = new Map();
  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {Set<string>} */
  const params = new Set();

  for (const field of config.fields) {
    if (ids.has(field.id)) {
      errors.push(`fields: id「${field.id}」が重複しています`);
    }
    ids.add(field.id);

    if (params.has(field.param)) {
      errors.push(`fields: param「${field.param}」が重複しています（項目 ${field.id}）`);
    }
    params.add(field.param);

    field.nullable = Boolean(field.nullable);
    if (field.type === 'dropdown' || field.type === 'multiSelect') {
      field.args = field.args || [];
      try {
        assertReadOnlySql(field.sql, `項目「${field.label}」`);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }

    if (field.type === 'radio') {
      const expected = Array.from({ length: field.options.length }, (_, i) => String(i));
      const actual = field.options.map((option) => option.value);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        errors.push(
          `項目「${field.label}」: ラジオの値は '0' から始まる連番にしてください（実際: ${actual.join(', ')}）`,
        );
      }
      const uniqueValues = new Set(actual);
      if (uniqueValues.size !== actual.length) {
        errors.push(`項目「${field.label}」: ラジオの値が重複しています`);
      }
    }

    byId.set(field.id, field);
  }

  // 引数の参照・型
  for (const field of config.fields) {
    if (field.type !== 'dropdown' && field.type !== 'multiSelect') continue;

    /** @type {Set<string>} */
    const argNames = new Set();
    for (const arg of field.args || []) {
      if (argNames.has(arg.name)) {
        errors.push(`項目「${field.label}」: 引数名「${arg.name}」が重複しています`);
      }
      argNames.add(arg.name);

      const sourceField = byId.get(arg.from);
      if (!sourceField) {
        errors.push(
          `項目「${field.label}」: 引数「${arg.name}」の参照先「${arg.from}」が存在しません`,
        );
        continue;
      }
      if (sourceField.id === field.id) {
        errors.push(`項目「${field.label}」: 自分自身を引数の参照先にはできません`);
        continue;
      }

      const type = arg.type || defaultArgType(sourceField);
      arg.type = type;
      if (!isValidArgType(sourceField, type)) {
        errors.push(
          `項目「${field.label}」: 引数「${arg.name}」の型「${type}」は参照先「${sourceField.label}」では使用できません`,
        );
      }
    }
  }

  const cycle = findCycle(config.fields);
  if (cycle) {
    errors.push(`fields: 依存関係が循環しています（${cycle.join(' → ')}）`);
  }

  if (errors.length > 0) {
    throw new ConfigError(`${source}の検証に失敗しました`, { details: errors });
  }

  return config;
}
