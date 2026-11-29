'use client';

import { formatCount } from './ui.js';

function ValueCell({ field, value, emptyLabel }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-secondary">{emptyLabel}</span>;
  }

  if (field.type === 'multiSelect' && field.isParameter) {
    const parts = String(value).split(',');
    return (
      <span>
        {parts.map((part, index) => (
          <span key={`${part}-${index}`} className="badge text-bg-light border me-1 jm-value">
            {part}
          </span>
        ))}
      </span>
    );
  }

  return <span className="jm-value">{String(value)}</span>;
}

export default function ResultTable({
  config,
  result,
  page,
  pageSize,
  onPageChange,
  disabled = false,
}) {
  const rows = result.rows || [];
  const totalNumber =
    typeof result.total === 'number' ? result.total : Number(result.total);
  const totalPages = Number.isFinite(totalNumber)
    ? Math.max(1, Math.ceil(totalNumber / pageSize))
    : null;
  const offset = Number(result.offset || 0);
  const emptyLabel = config.defaults.emptyLabel;

  return (
    <div className="card mt-4 shadow-sm">
      <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="fw-semibold">生成結果</div>
        <div className="small text-secondary">
          全 {formatCount(result.total)} 件
          {rows.length > 0 && ` / ${offset + 1}〜${offset + rows.length} 件を表示`}
        </div>
      </div>
      <div className="card-body p-0">
        <div className="table-responsive jm-table-wrap">
          <table className="table table-sm table-striped table-bordered align-middle mb-0 jm-table">
            <thead className="table-light">
              <tr>
                <th scope="col">#</th>
                {config.fields.map((field) => (
                  <th scope="col" key={field.id}>
                    <div>{field.label}</div>
                    <div className="small text-secondary fw-normal">
                      {field.id}
                      {!field.isParameter && (
                        <span className="badge text-bg-light text-dark border ms-1">表示用</span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.caseId}>
                  <td className="jm-value">{row.caseId}</td>
                  {config.fields.map((field) => (
                    <td key={field.id}>
                      <ValueCell
                        field={field}
                        value={row.values[field.id]}
                        emptyLabel={emptyLabel}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={config.fields.length + 1} className="text-center text-secondary py-4">
                    表示できるケースがありません
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card-footer d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="small text-secondary">
          {totalPages !== null ? `ページ ${page + 1} / ${totalPages}` : 'ページ情報なし'}
        </div>
        <div className="btn-group">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => onPageChange(page - 1)}
            disabled={disabled || page <= 0}
          >
            前へ
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => onPageChange(page + 1)}
            disabled={disabled || totalPages === null || page + 1 >= totalPages}
          >
            次へ
          </button>
        </div>
      </div>
    </div>
  );
}
