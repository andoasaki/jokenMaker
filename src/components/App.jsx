'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { todayString } from '@/lib/enumerate/date.js';
import CountSummary from './CountSummary.jsx';
import DimensionCard from './DimensionCard.jsx';
import ResultTable from './ResultTable.jsx';
import { parseApiError } from './ui.js';

const PAGE_SIZE = 200;

/**
 * @param {any} config
 * @returns {Record<string, any>}
 */
function initialSpecs(config) {
  /** @type {Record<string, any>} */
  const specs = {};
  for (const dimension of config.dimensions) {
    if (dimension.type === 'checkbox') {
      specs[dimension.id] = { mode: 'all' };
    } else if (dimension.type === 'calendar') {
      specs[dimension.id] = { mode: 'fixed', date: todayString() };
    } else if (dimension.type === 'multiSelect') {
      specs[dimension.id] = {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      };
    } else {
      specs[dimension.id] = { mode: 'all', includeNull: false };
    }
  }
  return specs;
}

/**
 * @param {string} url
 * @param {any} body
 * @returns {Promise<any>}
 */
async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const parsed = parseApiError(
      data,
      `リクエストに失敗しました（HTTP ${response.status}）`,
    );
    const error = new Error(parsed.message);
    // @ts-ignore
    error.details = parsed.details;
    throw error;
  }

  return data;
}

/**
 * @param {Record<string, any>} prev
 * @param {Set<string>} keys
 * @returns {Record<string, any>}
 */
function omitKeys(prev, keys) {
  const next = { ...prev };
  for (const key of keys) delete next[key];
  return next;
}

export default function App({ config }) {
  const [specs, setSpecs] = useState(() => initialSpecs(config));
  const [mode, setMode] = useState('full');
  const [headerMode, setHeaderMode] = useState('param');
  const [optionsByDimension, setOptionsByDimension] = useState({});
  const [optionsLoading, setOptionsLoading] = useState({});
  const [optionsErrors, setOptionsErrors] = useState({});
  const [optionsWarnings, setOptionsWarnings] = useState({});
  const [estimate, setEstimate] = useState(null);
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const fieldsById = useMemo(
    () => new Map(config.fields.map((field) => [field.id, field])),
    [config],
  );

  const childrenByDimension = useMemo(() => {
    /** @type {Map<string, string>} */
    const fieldToDimension = new Map();
    for (const dimension of config.dimensions) {
      for (const fieldId of dimension.fieldIds) {
        fieldToDimension.set(fieldId, dimension.id);
      }
    }

    /** @type {Map<string, Set<string>>} */
    const children = new Map(config.dimensions.map((dimension) => [dimension.id, new Set()]));
    for (const dimension of config.dimensions) {
      for (const arg of dimension.args || []) {
        const parentId = fieldToDimension.get(arg.from);
        if (parentId) children.get(parentId)?.add(dimension.id);
      }
    }
    return children;
  }, [config]);

  const clearOutputs = useCallback(() => {
    setEstimate(null);
    setResult(null);
    setPage(0);
    setError(null);
  }, []);

  const updateSpec = (dimensionId, next) => {
    setSpecs((prev) => ({ ...prev, [dimensionId]: next }));

    const children = childrenByDimension.get(dimensionId) || new Set();
    if (children.size > 0) {
      setOptionsByDimension((prev) => omitKeys(prev, children));
      setOptionsWarnings((prev) => omitKeys(prev, children));
      setOptionsErrors((prev) => omitKeys(prev, children));
    }

    clearOutputs();
  };

  const loadOptions = useCallback(
    async (dimensionId, refresh = false) => {
      setOptionsLoading((prev) => ({ ...prev, [dimensionId]: true }));
      setOptionsErrors((prev) => ({ ...prev, [dimensionId]: null }));
      try {
        const data = await postJson('/api/options', { dimensionId, specs, refresh });
        setOptionsByDimension((prev) => ({ ...prev, [dimensionId]: data.options || [] }));
        setOptionsWarnings((prev) => ({ ...prev, [dimensionId]: data.warnings || [] }));
      } catch (err) {
        setOptionsErrors((prev) => ({
          ...prev,
          [dimensionId]: err instanceof Error ? err.message : String(err),
        }));
        setOptionsWarnings((prev) => ({ ...prev, [dimensionId]: [] }));
      } finally {
        setOptionsLoading((prev) => ({ ...prev, [dimensionId]: false }));
      }
    },
    [specs],
  );

  // 引数なしのドロップダウングループは初期表示時に選択肢を取得する
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const dimension of config.dimensions) {
        if (dimension.kind !== 'dropdownGroup') continue;
        if ((dimension.args || []).length > 0) continue;

        setOptionsLoading((prev) => ({ ...prev, [dimension.id]: true }));
        try {
          const data = await postJson('/api/options', {
            dimensionId: dimension.id,
            specs: {},
          });
          if (cancelled) return;
          setOptionsByDimension((prev) => ({ ...prev, [dimension.id]: data.options || [] }));
          setOptionsWarnings((prev) => ({ ...prev, [dimension.id]: data.warnings || [] }));
        } catch (err) {
          if (cancelled) return;
          setOptionsErrors((prev) => ({
            ...prev,
            [dimension.id]: err instanceof Error ? err.message : String(err),
          }));
        } finally {
          if (!cancelled) {
            setOptionsLoading((prev) => ({ ...prev, [dimension.id]: false }));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [config]);

  const changeMode = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    clearOutputs();
  };

  const estimateNow = async () => {
    setBusy('estimate');
    setError(null);
    setResult(null);
    setPage(0);
    try {
      const data = await postJson('/api/estimate', { specs, mode });
      setEstimate(data);
    } catch (err) {
      setEstimate(null);
      setError({
        message: err instanceof Error ? err.message : String(err),
        // @ts-ignore
        details: err?.details || [],
      });
    } finally {
      setBusy(null);
    }
  };

  const generate = async (pageIndex = 0) => {
    setBusy('generate');
    setError(null);
    try {
      const data = await postJson('/api/generate', {
        specs,
        mode,
        offset: pageIndex * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setResult(data);
      setPage(pageIndex);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : String(err),
        // @ts-ignore
        details: err?.details || [],
      });
    } finally {
      setBusy(null);
    }
  };

  const downloadCsv = async () => {
    setBusy('csv');
    setError(null);
    try {
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ specs, mode, header: headerMode }),
      });

      if (!response.ok) {
        let data = null;
        try {
          data = await response.json();
        } catch {
          data = null;
        }
        const parsed = parseApiError(
          data,
          `CSV出力に失敗しました（HTTP ${response.status}）`,
        );
        const errorObject = new Error(parsed.message);
        // @ts-ignore
        errorObject.details = parsed.details;
        throw errorObject;
      }

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') || '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match ? match[1] : `joken_${Date.now()}.csv`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : String(err),
        // @ts-ignore
        details: err?.details || [],
      });
    } finally {
      setBusy(null);
    }
  };

  const reloadConfig = async () => {
    setBusy('reload');
    setError(null);
    try {
      await postJson('/api/config/reload', {});
      window.location.reload();
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : String(err),
        // @ts-ignore
        details: err?.details || [],
      });
      setBusy(null);
    }
  };

  const disabled = busy !== null;

  return (
    <main className="container-xxl py-4">
      <header className="mb-4 d-flex flex-wrap justify-content-between align-items-start gap-2">
        <div>
          <h1 className="h3 mb-1">検索条件テストケース生成</h1>
          <p className="text-secondary mb-0">
            設定DBから検索条件を読み込み、条件の組み合わせを生成します。検索の実行は行いません。
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={reloadConfig}
          disabled={disabled}
        >
          {busy === 'reload' ? '再読込中...' : '設定を再読込'}
        </button>
      </header>

      {error && (
        <div className="alert alert-danger" role="alert">
          <div className="fw-semibold">{error.message}</div>
          {Array.isArray(error.details) && error.details.length > 0 && (
            <ul className="mb-0 mt-2 small">
              {error.details.map((detail, index) => (
                <li key={index}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="row g-3">
        {config.dimensions.map((dimension) => (
          <div className="col-12 col-xl-6" key={dimension.id}>
            <DimensionCard
              dimension={dimension}
              fieldsById={fieldsById}
              spec={specs[dimension.id]}
              onChange={(next) => updateSpec(dimension.id, next)}
              options={optionsByDimension[dimension.id]}
              optionsLoading={Boolean(optionsLoading[dimension.id])}
              optionsError={optionsErrors[dimension.id]}
              optionsWarnings={optionsWarnings[dimension.id] || []}
              onLoadOptions={(refresh) => loadOptions(dimension.id, refresh)}
              defaults={config.defaults}
            />
          </div>
        ))}
      </div>

      <div className="card mt-4 shadow-sm">
        <div className="card-body">
          <div className="d-flex flex-wrap align-items-center gap-4">
            <div>
              <div className="form-label mb-1">組み合わせ方式</div>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name="combination-mode"
                  id="mode-full"
                  checked={mode === 'full'}
                  onChange={() => changeMode('full')}
                  disabled={disabled}
                />
                <label className="form-check-label" htmlFor="mode-full">
                  直積（全組み合わせ）
                </label>
              </div>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name="combination-mode"
                  id="mode-pairwise"
                  checked={mode === 'pairwise'}
                  onChange={() => changeMode('pairwise')}
                  disabled={disabled}
                />
                <label className="form-check-label" htmlFor="mode-pairwise">
                  ペアワイズ
                </label>
              </div>
              <div className="form-text mt-1">
                上限: {config.defaults.maxCases.toLocaleString()}件
              </div>
            </div>

            <div className="ms-auto d-flex flex-wrap align-items-center gap-2">
              <select
                className="form-select form-select-sm"
                style={{ maxWidth: '16rem' }}
                value={headerMode}
                onChange={(event) => setHeaderMode(event.target.value)}
                disabled={disabled}
                aria-label="CSVヘッダー"
              >
                <option value="param">CSVヘッダー: パラメータ名</option>
                <option value="label">CSVヘッダー: 表示名</option>
              </select>
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={estimateNow}
                disabled={disabled}
              >
                {busy === 'estimate' ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                    見積もり中...
                  </>
                ) : (
                  '見積もり'
                )}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => generate(0)}
                disabled={disabled}
              >
                {busy === 'generate' ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                    生成中...
                  </>
                ) : (
                  '生成'
                )}
              </button>
              <button
                type="button"
                className="btn btn-outline-success"
                onClick={downloadCsv}
                disabled={disabled}
              >
                {busy === 'csv' ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
                    CSV作成中...
                  </>
                ) : (
                  'CSVダウンロード（パラメータのみ）'
                )}
              </button>
            </div>
          </div>
          <div className="form-text mt-2">
            CSVはパラメータ項目のみ出力します。画面の結果テーブルには表示用のラベル項目も表示します。
          </div>
        </div>
      </div>

      {estimate && <CountSummary estimate={estimate} config={config} />}

      {result && (
        <ResultTable
          config={config}
          result={result}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={generate}
          disabled={busy !== null}
        />
      )}
    </main>
  );
}
