'use client';

import { useCallback, useEffect, useState } from 'react';
import { todayString } from '@/lib/enumerate/date.js';
import CountSummary from './CountSummary.jsx';
import FieldCard from './FieldCard.jsx';
import ResultTable from './ResultTable.jsx';
import { parseApiError } from './ui.js';

const PAGE_SIZE = 200;

/**
 * @param {any} config
 * @returns {any}
 */
function initialSpecs(config) {
  /** @type {Record<string, any>} */
  const specs = {};
  for (const field of config.fields) {
    if (field.type === 'checkbox') {
      specs[field.id] = { mode: 'all' };
    } else if (field.type === 'calendar') {
      specs[field.id] = { mode: 'fixed', date: todayString() };
    } else if (field.type === 'multiSelect') {
      specs[field.id] = {
        mode: 'multi',
        multi: {
          items: 'all',
          sizeMode: 'all',
          order: 'permutation',
          includeEmpty: false,
        },
      };
    } else {
      specs[field.id] = { mode: 'all', includeNull: false };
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

export default function App({ config }) {
  const [specs, setSpecs] = useState(() => initialSpecs(config));
  const [mode, setMode] = useState('full');
  const [headerMode, setHeaderMode] = useState('param');
  const [optionsByField, setOptionsByField] = useState({});
  const [optionsLoading, setOptionsLoading] = useState({});
  const [optionsErrors, setOptionsErrors] = useState({});
  const [optionsWarnings, setOptionsWarnings] = useState({});
  const [estimate, setEstimate] = useState(null);
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const clearOutputs = useCallback(() => {
    setEstimate(null);
    setResult(null);
    setPage(0);
    setError(null);
  }, []);

  const updateSpec = (fieldId, next) => {
    setSpecs((prev) => ({ ...prev, [fieldId]: next }));
    // 親項目が変わった場合、子項目の選択肢は古くなるため破棄する
    setOptionsByField((prev) => {
      const updated = { ...prev };
      for (const field of config.fields) {
        if ((field.args || []).some((arg) => arg.from === fieldId)) {
          delete updated[field.id];
        }
      }
      return updated;
    });
    setOptionsWarnings((prev) => {
      const updated = { ...prev };
      for (const field of config.fields) {
        if ((field.args || []).some((arg) => arg.from === fieldId)) {
          delete updated[field.id];
        }
      }
      return updated;
    });
    setOptionsErrors((prev) => {
      const updated = { ...prev };
      for (const field of config.fields) {
        if ((field.args || []).some((arg) => arg.from === fieldId)) {
          delete updated[field.id];
        }
      }
      return updated;
    });
    clearOutputs();
  };

  const loadOptions = useCallback(
    async (fieldId, refresh = false) => {
      setOptionsLoading((prev) => ({ ...prev, [fieldId]: true }));
      setOptionsErrors((prev) => ({ ...prev, [fieldId]: null }));
      try {
        const data = await postJson('/api/options', { fieldId, specs, refresh });
        setOptionsByField((prev) => ({ ...prev, [fieldId]: data.options || [] }));
        setOptionsWarnings((prev) => ({ ...prev, [fieldId]: data.warnings || [] }));
      } catch (err) {
        setOptionsErrors((prev) => ({
          ...prev,
          [fieldId]: err instanceof Error ? err.message : String(err),
        }));
        setOptionsWarnings((prev) => ({ ...prev, [fieldId]: [] }));
      } finally {
        setOptionsLoading((prev) => ({ ...prev, [fieldId]: false }));
      }
    },
    [specs],
  );

  // 引数なしのドロップダウン／複数選択は初期表示時に選択肢を取得する
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const field of config.fields) {
        if ((field.type === 'dropdown' || field.type === 'multiSelect') && !field.hasArgs) {
          try {
            const data = await postJson('/api/options', { fieldId: field.id, specs: {} });
            if (cancelled) return;
            setOptionsByField((prev) => ({ ...prev, [field.id]: data.options || [] }));
            setOptionsWarnings((prev) => ({ ...prev, [field.id]: data.warnings || [] }));
          } catch (err) {
            if (cancelled) return;
            setOptionsErrors((prev) => ({
              ...prev,
              [field.id]: err instanceof Error ? err.message : String(err),
            }));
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
      URL.revokeObjectURL(url);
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

  const disabled = busy !== null;

  return (
    <main className="container-xxl py-4">
      <header className="mb-4">
        <h1 className="h3 mb-1">検索条件テストケース生成</h1>
        <p className="text-secondary mb-0">
          検索条件の組み合わせを生成し、画面確認とCSV出力を行います。検索の実行は行いません。
        </p>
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
        {config.fields.map((field) => (
          <div className="col-12 col-xl-6" key={field.id}>
            <FieldCard
              field={field}
              spec={specs[field.id]}
              onChange={(next) => updateSpec(field.id, next)}
              options={optionsByField[field.id]}
              optionsLoading={Boolean(optionsLoading[field.id])}
              optionsError={optionsErrors[field.id]}
              optionsWarnings={optionsWarnings[field.id] || []}
              onLoadOptions={(refresh) => loadOptions(field.id, refresh)}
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
                  'CSVダウンロード'
                )}
              </button>
            </div>
          </div>
          <div className="form-text mt-2">
            CSVは現在の条件から直接生成します。結果テーブルの表示は先頭200件ずつです。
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
