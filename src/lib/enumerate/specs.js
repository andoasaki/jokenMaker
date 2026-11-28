/**
 * 実行時の条件指定（specs）の正規化と検証。
 */

import { SpecError } from '../errors.js';
import {
  assertDateInBounds,
  normalizeRepeat,
  parseDate,
  todayString,
} from './date.js';

/** @typedef {import('../../types.js').AppConfig} AppConfig */
/** @typedef {import('../../types.js').FieldConfig} FieldConfig */
/** @typedef {import('../../types.js').FieldSpec} FieldSpec */
/** @typedef {import('../../types.js').Specs} Specs */
/** @typedef {import('../../types.js').Defaults} Defaults */

/**
 * 項目タイプごとの既定spec。
 * @param {FieldConfig} field
 * @param {Defaults} defaults
 * @returns {FieldSpec}
 */
export function defaultSpecFor(field, defaults) {
  switch (field.type) {
    case 'checkbox':
      return { mode: 'all' };
    case 'calendar':
      return { mode: 'fixed', date: todayString() };
    case 'radio':
    case 'dropdown':
      return { mode: 'all', includeNull: false };
    case 'multiSelect':
      return {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      };
    default:
      throw new SpecError(`未対応の項目タイプです: ${String(field.type)}`);
  }
}

/**
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {string[]}
 */
function toStringArray(value, fieldLabel) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new SpecError(`項目「${fieldLabel}」: values は配列で指定してください`);
  }
  return value.map((item) => String(item));
}

/**
 * @param {FieldConfig} field
 * @param {boolean} includeNull
 */
function assertNullable(field, includeNull) {
  if (includeNull && !field.nullable) {
    throw new SpecError(
      `項目「${field.label}」: NULLを含めるには設定ファイルで nullable: true にしてください`,
    );
  }
}

/**
 * @param {FieldConfig} field
 * @param {unknown} raw
 * @param {Defaults} defaults
 * @returns {FieldSpec}
 */
function normalizeFieldSpec(field, raw, defaults) {
  if (raw !== undefined && (raw === null || typeof raw !== 'object' || Array.isArray(raw))) {
    throw new SpecError(`項目「${field.label}」: 条件指定の形式が不正です`);
  }

  const input = /** @type {Record<string, unknown>} */ (raw || {});

  if (field.type === 'checkbox') {
    const mode = input.mode ?? 'all';
    if (mode === 'all') {
      return { mode: 'all' };
    }
    if (mode !== 'selected') {
      throw new SpecError(`項目「${field.label}」: checkbox の mode が不正です: ${String(mode)}`);
    }
    const values = toStringArray(input.values, field.label).filter((value) => value === 'Y');
    const includeNull = Boolean(input.includeNull);
    if (values.length === 0 && !includeNull) {
      throw new SpecError(`項目「${field.label}」: 'Y' または NULL のどちらかを選択してください`);
    }
    return { mode: 'selected', values, includeNull };
  }

  if (field.type === 'calendar') {
    const mode = input.mode ?? 'fixed';
    const includeNull = Boolean(input.includeNull);
    assertNullable(field, includeNull);

    if (mode === 'fixed') {
      const date = typeof input.date === 'string' && input.date ? input.date : todayString();
      assertDateInBounds(date, defaults);
      return { mode: 'fixed', date, includeNull };
    }

    if (mode === 'range') {
      const range = /** @type {Record<string, unknown>} */ (input.range || {});
      const from = typeof range.from === 'string' ? range.from : '';
      const to = typeof range.to === 'string' ? range.to : '';
      if (!from || !to) {
        throw new SpecError(`項目「${field.label}」: 範囲の開始日と終了日を指定してください`);
      }
      assertDateInBounds(from, defaults);
      assertDateInBounds(to, defaults);
      if (parseDate(from).day > parseDate(to).day) {
        throw new SpecError(`項目「${field.label}」: 開始日が終了日より後です`);
      }
      const repeat = normalizeRepeat(
        /** @type {import('../../types.js').RepeatSpec|undefined} */ (range.repeat),
      );
      return { mode: 'range', range: { from, to, repeat }, includeNull };
    }

    throw new SpecError(`項目「${field.label}」: calendar の mode が不正です: ${String(mode)}`);
  }

  if (field.type === 'radio' || field.type === 'dropdown') {
    const mode = input.mode ?? 'all';
    const includeNull = Boolean(input.includeNull);
    assertNullable(field, includeNull);

    if (mode === 'all') {
      return { mode: 'all', includeNull };
    }
    if (mode !== 'selected') {
      throw new SpecError(
        `項目「${field.label}」: ${field.type} の mode が不正です: ${String(mode)}`,
      );
    }
    const values = toStringArray(input.values, field.label);
    if (values.length === 0 && !includeNull) {
      throw new SpecError(`項目「${field.label}」: 少なくとも1つの値を選択してください`);
    }
    return { mode: 'selected', values, includeNull };
  }

  if (field.type === 'multiSelect') {
    const mode = input.mode ?? 'multi';
    if (mode !== 'multi') {
      throw new SpecError(
        `項目「${field.label}」: multiSelect の mode が不正です: ${String(mode)}`,
      );
    }
    const multiInput = /** @type {Record<string, unknown>} */ (input.multi || {});
    const rawItems = multiInput.items;
    /** @type {'all'|string[]} */
    let items;
    if (rawItems === undefined || rawItems === 'all' || rawItems === null) {
      items = 'all';
    } else {
      items = toStringArray(rawItems, field.label);
    }

    const sizeMode = multiInput.sizeMode ?? 'all';
    if (sizeMode !== 'all' && sizeMode !== 'fixed') {
      throw new SpecError(`項目「${field.label}」: sizeMode が不正です: ${String(sizeMode)}`);
    }

    /** @type {number|undefined} */
    let size;
    if (sizeMode === 'fixed') {
      size = Number(multiInput.size);
      if (!Number.isInteger(size) || size < 1) {
        throw new SpecError(`項目「${field.label}」: 選択数は1以上の整数で指定してください`);
      }
    }

    const order = multiInput.order ?? 'permutation';
    if (order !== 'permutation' && order !== 'combination') {
      throw new SpecError(`項目「${field.label}」: 順序モードが不正です: ${String(order)}`);
    }

    return {
      mode: 'multi',
      multi: {
        items,
        sizeMode,
        ...(sizeMode === 'fixed' ? { size } : {}),
        order,
        includeEmpty: Boolean(multiInput.includeEmpty),
      },
    };
  }

  throw new SpecError(`未対応の項目タイプです: ${String(field.type)}`);
}

/**
 * @param {AppConfig} config
 * @param {unknown} input
 * @returns {Specs}
 */
export function normalizeSpecs(config, input) {
  const source = /** @type {Record<string, unknown>} */ (input || {});
  /** @type {Specs} */
  const specs = {};

  for (const field of config.fields) {
    const raw = source[field.id];
    if (raw === undefined) {
      specs[field.id] = defaultSpecFor(field, config.defaults);
      continue;
    }
    specs[field.id] = normalizeFieldSpec(field, raw, config.defaults);
  }

  return specs;
}
