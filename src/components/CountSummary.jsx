'use client';

import { formatCount } from './ui.js';

function SampleTable({ config, rows }) {
  if (!rows || rows.length === 0) return null;
  const emptyLabel = config.defaults.emptyLabel;

  return (
    <div className="table-responsive mt-2">
      <table className="table table-sm table-bordered mb-0">
        <thead className="table-light">
          <tr>
            <th>#</th>
            {config.fields.map((field) => (
              <th key={field.id}>{field.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.caseId}>
              <td className="jm-value">{row.caseId}</td>
              {config.fields.map((field) => {
                const value = row.values[field.id];
                return (
                  <td key={field.id}>
                    {value === null || value === undefined || value === '' ? (
                      <span className="text-secondary">{emptyLabel}</span>
                    ) : (
                      <span className="jm-value">{String(value)}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CountSummary({ estimate, config }) {
  const totalNumber =
    typeof estimate.total === 'number' ? estimate.total : Number(estimate.total);
  const overLimit = Number.isFinite(totalNumber) && totalNumber > estimate.maxCases;
  const warnings = estimate.warnings || [];
  const dimensionErrors = (estimate.dimensionSummaries || []).filter((item) => item.error);

  return (
    <div className="mt-4">
      <div className="row g-2">
        <div className="col-6 col-md-3">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <div className="small text-secondary">
                {estimate.mode === 'pairwise' ? 'ペアワイズ件数' : '生成件数'}
              </div>
              <div className={`fs-4 fw-semibold jm-count ${overLimit ? 'text-danger' : ''}`}>
                {estimate.mode === 'pairwise' && !estimate.pairwiseComputed
                  ? '未計算'
                  : formatCount(estimate.total)}
              </div>
            </div>
          </div>
        </div>

        {estimate.mode === 'pairwise' && (
          <div className="col-6 col-md-3">
            <div className="card h-100 shadow-sm">
              <div className="card-body">
                <div className="small text-secondary">直積件数</div>
                <div className="fs-5 fw-semibold jm-count">{formatCount(estimate.fullTotal)}</div>
              </div>
            </div>
          </div>
        )}

        <div className="col-6 col-md-3">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <div className="small text-secondary">上限</div>
              <div className="fs-5 fw-semibold jm-count">{formatCount(estimate.maxCases)}</div>
            </div>
          </div>
        </div>

        <div className="col-6 col-md-3">
          <div className="card h-100 shadow-sm">
            <div className="card-body">
              <div className="small text-secondary">方式</div>
              <div className="fs-5 fw-semibold">
                {estimate.mode === 'pairwise' ? 'ペアワイズ' : '直積'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {overLimit && (
        <div className="alert alert-danger mt-3 mb-0">
          生成件数が上限（{formatCount(estimate.maxCases)}件）を超えています。条件を絞るか、ペアワイズを利用してください。
        </div>
      )}

      {warnings.length > 0 && (
        <div className="alert alert-warning mt-3 mb-0">
          <div className="fw-semibold mb-1">警告</div>
          <ul className="mb-0 small">
            {warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card mt-3 shadow-sm">
        <div className="card-header">項目ごとの候補数</div>
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2">
            {(estimate.dimensionSummaries || []).map((item) => (
              <span
                className={`badge border ${
                  item.error ? 'text-bg-danger' : 'text-bg-light text-dark'
                }`}
                key={item.id}
              >
                {item.label}:{' '}
                {item.dependent
                  ? '親条件に依存'
                  : item.error
                    ? 'エラー'
                    : formatCount(item.count)}
                {Array.isArray(item.parameterFieldIds) && item.parameterFieldIds.length > 0 && (
                  <span className="text-secondary ms-1">
                    （{item.parameterFieldIds.join(' / ')}
                    {Array.isArray(item.labelFieldIds) && item.labelFieldIds.length > 0
                      ? ` / 表示: ${item.labelFieldIds.join(' / ')}`
                      : ''}
                    ）
                  </span>
                )}
              </span>
            ))}
          </div>
          {dimensionErrors.length > 0 && (
            <ul className="small text-danger mt-2 mb-0">
              {dimensionErrors.map((item) => (
                <li key={item.id}>
                  {item.label}: {item.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {estimate.sampleRows && estimate.sampleRows.length > 0 && (
        <div className="card mt-3 shadow-sm">
          <div className="card-header">サンプル（先頭{estimate.sampleRows.length}件）</div>
          <div className="card-body pt-0">
            <SampleTable config={config} rows={estimate.sampleRows} />
          </div>
        </div>
      )}
    </div>
  );
}
