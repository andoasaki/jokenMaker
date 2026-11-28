import { describe, expect, it } from 'vitest';
import {
  countDateSpec,
  iterateDateRange,
  iterateDateSpec,
  parseDate,
  sampleDateSpec,
} from '../lib/enumerate/date.js';

const defaults = {
  dateFormat: 'yyyy/MM/dd',
  minDate: '2000/01/01',
  maxDate: '3000/01/01',
  emptyLabel: '(未選択)',
  maxCases: 100000,
};

describe('date engine', () => {
  it('固定日を1件返す', () => {
    const spec = { mode: 'fixed', date: '2026/11/01' };
    expect([...iterateDateSpec(spec, defaults)]).toEqual(['2026/11/01']);
    expect(countDateSpec(spec, defaults)).toBe(1);
  });

  it('日次範囲は開始・終了を含む', () => {
    expect([...iterateDateRange('2026/11/01', '2026/11/03', { unit: 'day', interval: 1 }, defaults)]).toEqual([
      '2026/11/01',
      '2026/11/02',
      '2026/11/03',
    ]);
  });

  it('日次範囲の間隔を指定できる', () => {
    expect([...iterateDateRange('2026/11/01', '2026/11/07', { unit: 'day', interval: 2 }, defaults)]).toEqual([
      '2026/11/01',
      '2026/11/03',
      '2026/11/05',
      '2026/11/07',
    ]);
  });

  it('毎週月曜を列挙する', () => {
    expect(
      [...iterateDateRange('2026/11/01', '2026/11/30', { unit: 'week', interval: 1, weekday: 1 }, defaults)],
    ).toEqual(['2026/11/02', '2026/11/09', '2026/11/16', '2026/11/23', '2026/11/30']);
  });

  it('2週ごとの月曜を列挙する', () => {
    expect(
      [...iterateDateRange('2026/11/01', '2026/11/30', { unit: 'week', interval: 2, weekday: 1 }, defaults)],
    ).toEqual(['2026/11/02', '2026/11/16', '2026/11/30']);
  });

  it('毎月1日を列挙する（開始日より前の月はスキップ）', () => {
    expect(
      [...iterateDateRange('2026/11/15', '2027/02/01', { unit: 'month', interval: 1, day: 1, invalidDay: 'skip' }, defaults)],
    ).toEqual(['2026/12/01', '2027/01/01', '2027/02/01']);
  });

  it('毎月末を列挙する', () => {
    expect(
      [...iterateDateRange('2026/11/01', '2027/01/31', { unit: 'month', interval: 1, day: 'end', invalidDay: 'skip' }, defaults)],
    ).toEqual(['2026/11/30', '2026/12/31', '2027/01/31']);
  });

  it('存在しない日は既定でスキップする', () => {
    expect(
      [...iterateDateRange('2027/01/01', '2027/03/31', { unit: 'month', interval: 1, day: 31, invalidDay: 'skip' }, defaults)],
    ).toEqual(['2027/01/31', '2027/03/31']);
  });

  it('存在しない日を月末に丸められる', () => {
    expect(
      [...iterateDateRange('2027/01/01', '2027/03/31', { unit: 'month', interval: 1, day: 31, invalidDay: 'endOfMonth' }, defaults)],
    ).toEqual(['2027/01/31', '2027/02/28', '2027/03/31']);
  });

  it('うるう年の2月29日を扱える', () => {
    expect(parseDate('2028/02/29').d).toBe(29);
    expect(
      [...iterateDateRange('2028/02/01', '2028/02/29', { unit: 'month', interval: 1, day: 29, invalidDay: 'skip' }, defaults)],
    ).toEqual(['2028/02/29']);
  });

  it('範囲外の日付を拒否する', () => {
    expect(() => parseDate('1999/12/31')).not.toThrow();
    expect(() => [
      ...iterateDateRange('1999/12/31', '2000/01/01', undefined, defaults),
    ]).toThrow(/最小値より前/);
    expect(() => [
      ...iterateDateRange('2000/01/01', '3000/01/02', undefined, defaults),
    ]).toThrow(/最大値より後/);
  });

  it('不正な日付を拒否する', () => {
    expect(() => parseDate('2026/02/30')).toThrow(/日が不正/);
    expect(() => parseDate('2026-11-01')).toThrow(/形式が不正/);
  });

  it('開始日が終了日より後ならエラー', () => {
    expect(() => [...iterateDateRange('2026/11/02', '2026/11/01', undefined, defaults)]).toThrow(
      /開始日が終了日より後/,
    );
  });

  it('サンプルは先頭N件を返す', () => {
    expect(
      sampleDateSpec(
        {
          mode: 'range',
          range: { from: '2026/11/01', to: '2026/11/30', repeat: { unit: 'day', interval: 1 } },
        },
        defaults,
        3,
      ),
    ).toEqual(['2026/11/01', '2026/11/02', '2026/11/03']);
  });
});
