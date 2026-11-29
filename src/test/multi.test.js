import { describe, expect, it } from 'vitest';
import {
  combinationCount,
  countMulti,
  listMulti,
  listMultiIndexes,
  permutationCount,
  resolveSizeRange,
  selectUniverse,
} from '../lib/enumerate/multi.js';
import { LimitError } from '../lib/errors.js';

const base = {
  items: 'all',
  sizeMode: 'all',
  order: 'permutation',
  includeEmpty: false,
};

describe('multi select engine', () => {
  it('順列の件数を計算する', () => {
    expect(permutationCount(3, 1)).toBe(3n);
    expect(permutationCount(3, 2)).toBe(6n);
    expect(permutationCount(3, 3)).toBe(6n);
    expect(countMulti(3, base)).toBe(15n);
    expect(permutationCount(10, 10)).toBe(3628800n);
    expect(countMulti(10, base)).toBe(9864100n);
  });

  it('組合せの件数を計算する', () => {
    expect(combinationCount(3, 1)).toBe(3n);
    expect(combinationCount(3, 2)).toBe(3n);
    expect(combinationCount(3, 3)).toBe(1n);
    expect(countMulti(3, { ...base, order: 'combination' })).toBe(7n);
  });

  it('空選択を含められる', () => {
    expect(countMulti(3, { ...base, includeEmpty: true })).toBe(16n);
  });

  it('選択数を範囲で指定できる', () => {
    const multi = { ...base, sizeMode: 'range', sizeMin: 2, sizeMax: 3 };
    expect(countMulti(5, multi)).toBe(80n);
    expect(resolveSizeRange(5, multi)).toEqual({ min: 2, max: 3 });
    expect(resolveSizeRange(3, { ...multi, sizeMax: 5 })).toEqual({ min: 2, max: 3 });
    expect(() => resolveSizeRange(1, multi)).toThrow(/超えています/);
    expect(() =>
      resolveSizeRange(3, { ...multi, sizeMin: 3, sizeMax: 2 }),
    ).toThrow(/上限/);
  });

  it('範囲指定の件数は下限〜上限の順列・組合せの合計になる', () => {
    const multi = { ...base, sizeMode: 'range', sizeMin: 2, sizeMax: 2 };
    expect(countMulti(3, multi)).toBe(6n);

    const combination = { ...multi, order: 'combination' };
    expect(countMulti(3, combination)).toBe(3n);
    expect(countMulti(3, { ...combination, sizeMin: 1, sizeMax: 2 })).toBe(6n);
  });

  it('sizeMode が不正な場合はエラー', () => {
    expect(() => resolveSizeRange(3, { ...base, sizeMode: 'fixed' })).toThrow(/不正/);
  });

  it('順列の値を辞書順に生成する', () => {
    const values = listMulti(['A', 'B', 'C'], { ...base, sizeMode: 'range', sizeMin: 2, sizeMax: 2 });
    expect(values).toEqual(['A,B', 'A,C', 'B,A', 'B,C', 'C,A', 'C,B']);
  });

  it('組合せの値を生成する', () => {
    const values = listMulti(['A', 'B', 'C'], {
      ...base,
      sizeMode: 'range',
      sizeMin: 2,
      sizeMax: 2,
      order: 'combination',
    });
    expect(values).toEqual(['A,B', 'A,C', 'B,C']);
  });

  it('空選択を先頭に追加する', () => {
    const values = listMulti(['A'], { ...base, includeEmpty: true });
    expect(values[0]).toBe('');
    expect(values).toEqual(['', 'A']);
  });

  it('対象値を選択肢の順序で絞り込む', () => {
    expect(selectUniverse(['A', 'B', 'C'], ['C', 'A'])).toEqual(['A', 'C']);
    expect(selectUniverse(['A', 'B', 'C'], 'all')).toEqual(['A', 'B', 'C']);
  });

  it('値にカンマが含まれる場合はエラー', () => {
    expect(() =>
      listMulti(['A,B'], base, { fieldLabel: '品番' }),
    ).toThrow(/カンマ/);
  });

  it('空の選択肢値はエラー', () => {
    expect(() => listMulti([''], base, { fieldLabel: '品番' })).toThrow(/空/);
  });

  it('選択数が対象行数を超える場合はエラー', () => {
    expect(() =>
      listMulti(['A'], { ...base, sizeMode: 'range', sizeMin: 2, sizeMax: 2 }, { fieldLabel: '品番' }),
    ).toThrow(/超えています/);
  });

  it('行インデックスの順列を生成する', () => {
    const indexes = listMultiIndexes(3, base);
    expect(indexes).toHaveLength(15);
    expect(indexes[0]).toEqual([0]);
    expect(indexes).toContainEqual([0, 1, 2]);
    expect(indexes).toContainEqual([2, 1, 0]);
  });

  it('行インデックスの空選択を先頭に追加する', () => {
    const indexes = listMultiIndexes(3, { ...base, includeEmpty: true });
    expect(indexes).toHaveLength(16);
    expect(indexes[0]).toEqual([]);
  });

  it('対象行が0件の場合は空選択のみ', () => {
    expect(listMultiIndexes(0, base)).toEqual([]);
    expect(listMultiIndexes(0, { ...base, includeEmpty: true })).toEqual([[]]);
  });

  it('行インデックスの組合せを生成する', () => {
    const indexes = listMultiIndexes(3, {
      ...base,
      sizeMode: 'range',
      sizeMin: 2,
      sizeMax: 2,
      order: 'combination',
    });
    expect(indexes).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
  });

  it('生成上限を超える場合はエラー', () => {
    expect(() => listMultiIndexes(10, base, { maxMaterialize: 1000 })).toThrow(
      LimitError,
    );
  });
});
