'use client';

import { useMemo, useState } from 'react';

export default function ScalarSpecEditor({
  target,
  spec,
  onChange,
  options,
  optionsLoading,
  optionsError,
  optionsWarnings = [],
  onLoadOptions,
  staticOptions,
}) {
  const [filter, setFilter] = useState('');

  const list = useMemo(() => {
    if (target.type === 'radio') return staticOptions || [];
    return options || [];
  }, [target.type, staticOptions, options]);

  const hasList = list.length > 0;
  const mode = spec.mode || 'all';
  const selected = new Set(spec.values || []);
  const includeNull = Boolean(spec.includeNull);

  const handleMode = (nextMode) => {
    if (nextMode === 'selected') {
      const initialValues = hasList ? list.map((option) => option.value) : [];
      onChange({ mode: 'selected', values: initialValues, includeNull });
      if (target.type === 'dropdown' && !hasList && !optionsLoading) {
        onLoadOptions?.();
      }
      return;
    }
    onChange({ mode: 'all', includeNull });
  };

  const toggleValue = (value) => {
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange({ mode: 'selected', values: [...next], includeNull });
  };

  const selectAll = () => {
    onChange({ mode: 'selected', values: list.map((option) => option.value), includeNull });
  };

  const clearAll = () => {
    onChange({ mode: 'selected', values: [], includeNull });
  };

  const filtered = filter
    ? list.filter(
        (option) => option.value.includes(filter) || option.label.includes(filter),
      )
    : list;
  const visible = filtered.slice(0, 500);
  const hiddenCount = filtered.length - visible.length;

  return (
    <div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${target.id}-mode`}
          id={`${target.id}-all`}
          checked={mode === 'all'}
          onChange={() => handleMode('all')}
        />
        <label className="form-check-label" htmlFor={`${target.id}-all`}>
          すべて
          {hasList && <span className="text-secondary ms-1">（{list.length}件）</span>}
        </label>
      </div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${target.id}-mode`}
          id={`${target.id}-selected`}
          checked={mode === 'selected'}
          onChange={() => handleMode('selected')}
        />
        <label className="form-check-label" htmlFor={`${target.id}-selected`}>
          個別に指定
        </label>
      </div>

      {target.nullable && (
        <div className="form-check mt-2">
          <input
            className="form-check-input"
            type="checkbox"
            id={`${target.id}-null`}
            checked={includeNull}
            onChange={(event) => {
              const next = { ...spec, includeNull: event.target.checked };
              if (!next.mode) next.mode = 'all';
              onChange(next);
            }}
          />
          <label className="form-check-label" htmlFor={`${target.id}-null`}>
            NULL（未選択）も含める
          </label>
        </div>
      )}

      {mode === 'selected' && (
        <div className="mt-2">
          {!hasList ? (
            <div className="border rounded p-2 bg-body-tertiary">
              {optionsLoading ? (
                <span className="text-secondary small">選択肢を取得中です...</span>
              ) : (
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => onLoadOptions?.()}
                  >
                    選択肢を取得
                  </button>
                  <span className="text-secondary small">
                    条件付き項目の場合、現在の親条件での選択肢を取得します
                  </span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <span className="small text-secondary">
                  選択中: {selected.size} / {list.length} 件
                </span>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={selectAll}>
                  全選択
                </button>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={clearAll}>
                  全解除
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => onLoadOptions?.(true)}
                  disabled={optionsLoading}
                >
                  {optionsLoading ? '再取得中...' : '再取得'}
                </button>
              </div>

              {list.length > 20 && (
                <input
                  type="text"
                  className="form-control form-control-sm mb-2"
                  placeholder="選択肢を絞り込み"
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                />
              )}

              <div className="jm-option-list">
                {visible.map((option, index) => (
                  <div className="form-check" key={`${option.value}-${index}`}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id={`${target.id}-opt-${index}`}
                      checked={selected.has(option.value)}
                      onChange={() => toggleValue(option.value)}
                    />
                    <label className="form-check-label" htmlFor={`${target.id}-opt-${index}`}>
                      <span className="fw-semibold">{option.label}</span>
                      {target.kind === 'dropdownGroup' && option.values && (
                        <span className="text-secondary ms-2 small">
                          {target.parameterFieldIds
                            .map((fieldId) => `${fieldId}=${option.values?.[fieldId] ?? ''}`)
                            .join(' / ')}
                        </span>
                      )}
                    </label>
                  </div>
                ))}
                {visible.length === 0 && (
                  <div className="text-secondary small">該当する選択肢がありません</div>
                )}
              </div>
              {hiddenCount > 0 && (
                <div className="form-text">
                  絞り込み結果が500件を超えています。残り {hiddenCount} 件は絞り込んでください。
                </div>
              )}
            </>
          )}

          {optionsError && (
            <div className="alert alert-danger py-1 px-2 mt-2 mb-0 small">{optionsError}</div>
          )}
        </div>
      )}

      {optionsWarnings.length > 0 && (
        <div className="alert alert-warning py-1 px-2 mt-2 mb-0 small">
          <ul className="mb-0">
            {optionsWarnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
