import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearOptionCache } from '../lib/db/optionCache.js';
import { clearPairwiseCache } from '../lib/api/pairwiseCache.js';
import { fakeOptionProvider, makeTestConfig } from './fixtures.js';

const state = vi.hoisted(() => ({ config: null, provider: null }));

vi.mock('../lib/config/load.js', () => ({
  loadConfig: async () => state.config,
  reloadConfig: async () => state.config,
  clearConfigCache: () => {},
}));

vi.mock('../lib/db/select.js', () => ({
  fetchOptions: (dimension, argValues) => state.provider(dimension, argValues),
  buildOptionsFromRows: () => ({ options: [], warnings: [] }),
}));

function request(body) {
  return new Request('http://localhost/api/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const specs = {
  ST_BI: { mode: 'fixed', date: '2026/11/01' },
  'dd:D_KOUJYO': { mode: 'all', includeNull: false },
  'dd:D_HINBAN': {
    mode: 'multi',
    multi: {
      items: 'all',
      sizeMode: 'all',
      order: 'permutation',
      includeEmpty: false,
    },
  },
  CHK: { mode: 'all' },
  RAD: { mode: 'all' },
};

describe('api routes', () => {
  beforeEach(() => {
    state.config = makeTestConfig();
    state.provider = fakeOptionProvider;
    clearOptionCache();
    clearPairwiseCache();
  });

  it('GET /api/fields は項目とディメンションを返す', async () => {
    const { GET } = await import('../app/api/fields/route.js');
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.fields).toHaveLength(7);
    expect(data.dimensions).toHaveLength(5);
    const group = data.dimensions.find((dimension) => dimension.id === 'dd:D_KOUJYO');
    expect(group.parameterFieldIds).toEqual(['KOUJYO_CD']);
    expect(group.labelFieldIds).toEqual(['KOUJYO']);
    expect(Object.prototype.hasOwnProperty.call(group, 'sql')).toBe(false);
  });

  it('POST /api/estimate はディメンション単位の件数を返す', async () => {
    const { POST } = await import('../app/api/estimate/route.js');
    const response = await POST(request({ specs, mode: 'full' }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.total).toBe(30);
    expect(data.dimensionSummaries).toHaveLength(5);
    const factory = data.dimensionSummaries.find((item) => item.id === 'dd:D_KOUJYO');
    expect(factory.count).toBe(2);
    expect(factory.parameterFieldIds).toEqual(['KOUJYO_CD']);
  });

  it('POST /api/generate はラベル項目も含む行を返す', async () => {
    const { POST } = await import('../app/api/generate/route.js');
    const response = await POST(
      request({ specs, mode: 'full', offset: 0, limit: 3 }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.rows).toHaveLength(3);
    expect(data.rows[0].values).toMatchObject({
      KOUJYO_CD: 'A',
      KOUJYO: 'A工場',
      HINBAN: 'H001',
      HINMEI: '部品1',
    });
  });

  it('POST /api/export はパラメータ項目のみのCSVを返す', async () => {
    const { POST } = await import('../app/api/export/route.js');
    const response = await POST(
      request({ specs, mode: 'full', header: 'param' }),
    );
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toContain('caseId,ST_BI,KOUJYO_CD,HINBAN,CHK,RAD');
    expect(text).toContain('TC000001,2026/11/01,A,H001,Y,0');
    expect(text).not.toContain('A工場');
    expect(text).not.toContain('HINMEI');
  });

  it('POST /api/options は親条件の組み合わせをunionする', async () => {
    const { POST } = await import('../app/api/options/route.js');

    const factoryResponse = await POST(
      request({ dimensionId: 'dd:D_KOUJYO', specs }),
    );
    const factory = await factoryResponse.json();
    expect(factory.options).toHaveLength(2);
    expect(factory.options[0].label).toBe('A工場');
    expect(factory.options[0].values.KOUJYO_CD).toBe('A');

    const hinbanResponse = await POST(
      request({ dimensionId: 'dd:D_HINBAN', specs }),
    );
    const hinban = await hinbanResponse.json();
    expect(hinban.comboCount).toBe(2);
    expect(hinban.options).toHaveLength(3);
    expect(hinban.options.map((option) => option.values.HINBAN)).toEqual([
      'H001',
      'H002',
      'H101',
    ]);
  });

  it('POST /api/generate は共有複数選択をカンマ結合する', async () => {
    const { POST } = await import('../app/api/generate/route.js');
    const response = await POST(
      request({
        specs: {
          'dd:D_KOUJYO': {
            mode: 'selected',
            values: ['[["KOUJYO_CD","A"]]'],
            includeNull: false,
          },
          'dd:D_HINBAN': {
            mode: 'multi',
            multi: {
              items: 'all',
              sizeMode: 'range',
              sizeMin: 2,
              sizeMax: 2,
              order: 'permutation',
              includeEmpty: false,
            },
          },
          CHK: { mode: 'all' },
        },
        mode: 'full',
        offset: 0,
        limit: 2,
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.rows[0].values.HINBAN).toBe('H001,H002');
    expect(data.rows[0].values.HINMEI).toBe('部品1,部品2');
  });
});
