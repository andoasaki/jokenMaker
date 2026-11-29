import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTestRows } from './fixtures.js';

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));

vi.mock('../lib/db/pool.js', () => ({
  getPool: async () => ({
    request: () => ({ query: queryMock }),
  }),
}));

import {
  clearConfigCache,
  loadConfig,
  reloadConfig,
} from '../lib/config/load.js';

describe('config load', () => {
  beforeEach(() => {
    queryMock.mockReset();
    clearConfigCache();
    const rows = makeTestRows();
    queryMock.mockResolvedValue({
      recordsets: [rows.fields, rows.dropdowns],
    });
  });

  it('設定SQLを実行し、2つの結果セットから設定を構築する', async () => {
    const config = await loadConfig();

    expect(queryMock).toHaveBeenCalledTimes(1);
    const sqlText = queryMock.mock.calls[0][0];
    expect(sqlText).toContain('SEARCH_CONDITION');
    expect(sqlText).toContain('DROPDOWN_CONFIG');

    expect(config.fields).toHaveLength(7);
    expect(config.dimensions).toHaveLength(5);
    expect(config.dimensions.map((dimension) => dimension.id)).toContain('dd:D_KOUJYO');
  });

  it('同一設定ファイル・同一mtimeではキャッシュを使う', async () => {
    await loadConfig();
    await loadConfig();
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it('reloadConfig でキャッシュを破棄して再実行する', async () => {
    await loadConfig();
    await reloadConfig();
    expect(queryMock).toHaveBeenCalledTimes(2);
  });

  it('結果セットが2つ未満の場合はエラー', async () => {
    queryMock.mockResolvedValue({ recordsets: [[]] });
    await expect(loadConfig()).rejects.toThrow(/2つの結果セット/);
  });
});
