'use client';

import { useMemo, useState } from 'react';
import { countMulti } from '@/lib/enumerate/multi.js';
import { formatCount } from './ui.js';

const DEFAULT_MULTI = {
  items: 'all',
  sizeMode: 'all',
  order: 'permutation',
  includeEmpty: false,
};

export default function MultiSelectSpecEditor({
  target,
  spec,
  onChange,
  options,
  optionsLoading,
  optionsError,
  optionsWarnings = [],
  onLoadOptions,
}) {
  const [filter, setFilter] = useState('');

  const multi = useMemo(() => ({ ...DEFAULT_MULTI, ...(spec.multi || {}) }), [spec.multi]);
  const list = options || [];
  const hasList = list.length > 0;
  const itemMode = multi.items === 'all' ? 'all' : 'selected';
  const selectedSet = new Set(itemMode === 'selected' ? multi.items : []);

  const universeValues = useMemo(() => {
    if (itemMode === 'all') return list.map((option) => option.value);
    return list
      .map((option) => option.value)
      .filter((value) => selectedSet.has(value));
  }, [itemMode, list, multi.items]);

  const n = universeValues.length;

  const updateMulti = (patch) => {
    onChange({ ...spec, mode: 'multi', multi: { ...multi, ...patch } });
  };

  const handleItemMode = (nextMode) => {
    if (nextMode === 'all') {
      updateMulti({ items: 'all' });
      return;
    }
    updateMulti({ items: hasList ? list.map((option) => option.value) : [] });
    if (!hasList && !optionsLoading) {
      onLoadOptions?.();
    }
  };

  const toggleItem = (value) => {
    const next = new Set(selectedSet);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    updateMulti({ items: [...next] });
  };

  const selectAll = () => updateMulti({ items: list.map((option) => option.value) });
  const clearAll = () => updateMulti({ items: [] });

  const filtered = filter
    ? list.filter(
        (option) => option.value.includes(filter) || option.label.includes(filter),
      )
    : list;
  const visible = filtered.slice(0, 500);
  const hiddenCount = filtered.length - visible.length;

  const countPreview = useMemo(() => {
    try {
      return { text: formatCount(countMulti(n, multi)), error: null };
    } catch (error) {
      return {
        text: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [n, multi]);

  const isRange = multi.sizeMode === 'range';
  const maxSelectable = Math.max(n, 1);
  const rangeMin = isRange ? Number(multi.sizeMin ?? 1) : null;
  const rangeMax = isRange ? Number(multi.sizeMax ?? maxSelectable) : null;

  const clampSize = (value) =>
    Math.min(Math.max(Number(value) || 1, 1), maxSelectable);

  const updateRangeMin = (value) => {
    const min = clampSize(value);
    updateMulti({
      sizeMode: 'range',
      sizeMin: min,
      sizeMax: Math.max(min, clampSize(rangeMax ?? maxSelectable)),
    });
  };

  const updateRangeMax = (value) => {
    const max = clampSize(value);
    updateMulti({
      sizeMode: 'range',
      sizeMin: Math.min(max, clampSize(rangeMin ?? 1)),
      sizeMax: max,
    });
  };

  return (
    <div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${target.id}-items`}
          id={`${target.id}-items-all`}
          checked={itemMode === 'all'}
          onChange={() => handleItemMode('all')}
        />
        <label className="form-check-label" htmlFor={`${target.id}-items-all`}>
          すべて
          {hasList && <span className="text-secondary ms-1">（{list.length}件）</span>}
        </label>
      </div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${target.id}-items`}
          id={`${target.id}-items-selected`}
          checked={itemMode === 'selected'}
          onChange={() => handleItemMode('selected')}
        />
        <label className="form-check-label" htmlFor={`${target.id}-items-selected`}>
          対象を個別に指定
        </label>
      </div>

      {(!hasList || itemMode === 'selected') && (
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
                <span className="small text-secondary">対象: {n} 件</span>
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
                      checked={selectedSet.has(option.value)}
                      onChange={() => toggleItem(option.value)}
                    />
                    <label className="form-check-label" htmlFor={`${target.id}-opt-${index}`}>
                      <span className="fw-semibold">{option.label}</span>
                      {option.values && (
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

      <hr className="my-3" />

      <div className="row g-2 align-items-end">
        <div className="col-12">
          <div className="form-label small mb-1">選ぶ個数</div>
          <div className="form-check form-check-inline">
            <input
              className="form-check-input"
              type="radio"
              name={`${target.id}-size`}
              id={`${target.id}-size-all`}
              checked={!isRange}
              onChange={() => updateMulti({ sizeMode: 'all' })}
            />
            <label className="form-check-label" htmlFor={`${target.id}-size-all`}>
              1〜{n}個
            </label>
          </div>
          <div className="form-check form-check-inline">
            <input
              className="form-check-input"
              type="radio"
              name={`${target.id}-size`}
              id={`${target.id}-size-range`}
              checked={isRange}
              onChange={() =>
                updateMulti({ sizeMode: 'range', sizeMin: 1, sizeMax: maxSelectable })
              }
            />
            <label className="form-check-label" htmlFor={`${target.id}-size-range`}>
              範囲を指定
            </label>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary ms-2"
            onClick={() =>
              updateMulti({
                sizeMode: 'range',
                sizeMin: maxSelectable,
                sizeMax: maxSelectable,
              })
            }
            disabled={n === 0}
          >
            全件のみ（{n}個）
          </button>
        </div>

        {isRange && (
          <>
            <div className="col-6 col-sm-3">
              <label className="form-label small mb-1" htmlFor={`${target.id}-size-min`}>
                下限
              </label>
              <input
                id={`${target.id}-size-min`}
                type="number"
                className="form-control"
                min={1}
                max={maxSelectable}
                value={rangeMin ?? 1}
                disabled={n === 0}
                onChange={(event) => updateRangeMin(event.target.value)}
              />
            </div>
            <div className="col-6 col-sm-3">
              <label className="form-label small mb-1" htmlFor={`${target.id}-size-max`}>
                上限
              </label>
              <input
                id={`${target.id}-size-max`}
                type="number"
                className="form-control"
                min={1}
                max={maxSelectable}
                value={rangeMax ?? 1}
                disabled={n === 0}
                onChange={(event) => updateRangeMax(event.target.value)}
              />
            </div>
            <div className="col-12">
              {n === 0 ? (
                <div className="form-text">
                  対象行が0件です。「空選択（0件）も含める」を選ぶと候補ができます。
                </div>
              ) : rangeMin > n ? (
                <div className="form-text text-danger">
                  下限が対象行数（{n}）を超えています。
                </div>
              ) : rangeMax > n ? (
                <div className="form-text">
                  上限が対象行数（{n}）を超えるため、最大 {n} 個として扱います。
                </div>
              ) : (
                <div className="form-text">
                  {rangeMin}〜{rangeMax} 個の組み合わせを生成します。
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="mt-3">
        <div className="form-label small mb-1">順序</div>
        <div className="form-check form-check-inline">
          <input
            className="form-check-input"
            type="radio"
            name={`${target.id}-order`}
            id={`${target.id}-order-perm`}
            checked={multi.order !== 'combination'}
            onChange={() => updateMulti({ order: 'permutation' })}
          />
          <label className="form-check-label" htmlFor={`${target.id}-order-perm`}>
            順列（順序を区別）
          </label>
        </div>
        <div className="form-check form-check-inline">
          <input
            className="form-check-input"
            type="radio"
            name={`${target.id}-order`}
            id={`${target.id}-order-comb`}
            checked={multi.order === 'combination'}
            onChange={() => updateMulti({ order: 'combination' })}
          />
          <label className="form-check-label" htmlFor={`${target.id}-order-comb`}>
            組合せ（順序を無視）
          </label>
        </div>
      </div>

      <div className="form-check mt-2">
        <input
          className="form-check-input"
          type="checkbox"
          id={`${target.id}-empty`}
          checked={Boolean(multi.includeEmpty)}
          onChange={(event) => updateMulti({ includeEmpty: event.target.checked })}
        />
        <label className="form-check-label" htmlFor={`${target.id}-empty`}>
          空選択（0件）も含める
        </label>
      </div>

      <div className="mt-3 small">
        {!hasList ? (
          <span className="text-secondary">
            選択肢を取得すると、このグループだけで何通りになるかを表示します。
          </span>
        ) : countPreview.error ? (
          <div className="alert alert-warning py-1 px-2 mb-0">{countPreview.error}</div>
        ) : (
          <>
            <span className="text-secondary">
              {target.hasArgs ? '現在取得した選択肢での候補数: ' : 'このグループだけで '}
              <span className="badge text-bg-light text-dark jm-count">{countPreview.text}</span> 通り
            </span>
            {target.hasArgs && (
              <div className="form-text">実際は親条件ごとに展開されます。</div>
            )}
          </>
        )}
      </div>

      <div className="form-text mt-1">
        パラメータ項目の値は、選択行の同じ列を選択順にカンマ結合して出力されます。
      </div>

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
