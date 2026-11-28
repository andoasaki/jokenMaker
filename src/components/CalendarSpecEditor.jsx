'use client';

import { useMemo } from 'react';
import {
  countDateSpec,
  fromDateInputValue,
  sampleDateSpec,
  toDateInputValue,
  todayString,
} from '@/lib/enumerate/date.js';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

/**
 * @param {{unit: string, interval: number, weekday?: number, day?: number|'end', invalidDay?: string}} repeat
 * @returns {string}
 */
function repeatSummary(repeat) {
  if (repeat.unit === 'day') return `${repeat.interval}日ごと`;
  if (repeat.unit === 'week') {
    return `${repeat.interval}週ごと（毎${WEEKDAYS[repeat.weekday ?? 0]}曜）`;
  }
  const dayText = repeat.day === 'end' ? '月末' : `${repeat.day}日`;
  return `${repeat.interval}ヶ月ごと（毎月${dayText}）`;
}

export default function CalendarSpecEditor({ field, spec, onChange, defaults }) {
  const isRange = spec.mode === 'range';
  const range = spec.range;
  const repeat = range?.repeat || { unit: 'day', interval: 1 };

  const fixedDate = spec.date || todayString();
  const from = range?.from || fixedDate;
  const to = range?.to || fixedDate;

  const preview = useMemo(() => {
    try {
      return {
        dates: sampleDateSpec(spec, defaults, 5),
        count: countDateSpec(spec, defaults),
        error: null,
      };
    } catch (error) {
      return {
        dates: [],
        count: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [spec, defaults]);

  const updateRange = (patch) => {
    onChange({
      ...spec,
      mode: 'range',
      range: {
        from,
        to,
        repeat,
        ...patch,
      },
    });
  };

  const updateRepeat = (next) => {
    updateRange({ repeat: next });
  };

  const handleUnitChange = (unit) => {
    if (unit === 'day') {
      updateRepeat({ unit: 'day', interval: repeat.interval || 1 });
    } else if (unit === 'week') {
      updateRepeat({
        unit: 'week',
        interval: repeat.interval || 1,
        weekday: repeat.weekday ?? 1,
      });
    } else {
      updateRepeat({
        unit: 'month',
        interval: repeat.interval || 1,
        day: repeat.day ?? 1,
        invalidDay: repeat.invalidDay ?? 'skip',
      });
    }
  };

  return (
    <div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${field.id}-calendar-mode`}
          id={`${field.id}-fixed`}
          checked={!isRange}
          onChange={() =>
            onChange({ ...spec, mode: 'fixed', date: fixedDate })
          }
        />
        <label className="form-check-label" htmlFor={`${field.id}-fixed`}>
          固定日
        </label>
      </div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${field.id}-calendar-mode`}
          id={`${field.id}-range`}
          checked={isRange}
          onChange={() =>
            onChange({
              ...spec,
              mode: 'range',
              range: { from: fixedDate, to: fixedDate, repeat: { unit: 'day', interval: 1 } },
            })
          }
        />
        <label className="form-check-label" htmlFor={`${field.id}-range`}>
          範囲＋繰り返し
        </label>
      </div>

      {!isRange ? (
        <div className="mt-2">
          <label className="form-label small mb-1" htmlFor={`${field.id}-date`}>
            日付
          </label>
          <input
            id={`${field.id}-date`}
            type="date"
            className="form-control"
            value={toDateInputValue(fixedDate)}
            min={toDateInputValue(defaults.minDate)}
            max={toDateInputValue(defaults.maxDate)}
            onChange={(event) =>
              onChange({
                ...spec,
                mode: 'fixed',
                date: fromDateInputValue(event.target.value) || defaults.minDate,
              })
            }
          />
        </div>
      ) : (
        <div className="mt-2">
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small mb-1" htmlFor={`${field.id}-from`}>
                開始日
              </label>
              <input
                id={`${field.id}-from`}
                type="date"
                className="form-control"
                value={toDateInputValue(from)}
                min={toDateInputValue(defaults.minDate)}
                max={toDateInputValue(defaults.maxDate)}
                onChange={(event) =>
                  updateRange({ from: fromDateInputValue(event.target.value) || defaults.minDate })
                }
              />
            </div>
            <div className="col-6">
              <label className="form-label small mb-1" htmlFor={`${field.id}-to`}>
                終了日
              </label>
              <input
                id={`${field.id}-to`}
                type="date"
                className="form-control"
                value={toDateInputValue(to)}
                min={toDateInputValue(defaults.minDate)}
                max={toDateInputValue(defaults.maxDate)}
                onChange={(event) =>
                  updateRange({ to: fromDateInputValue(event.target.value) || defaults.minDate })
                }
              />
            </div>
          </div>

          <div className="row g-2 mt-1 align-items-end">
            <div className="col-5">
              <label className="form-label small mb-1" htmlFor={`${field.id}-unit`}>
                繰り返し
              </label>
              <select
                id={`${field.id}-unit`}
                className="form-select"
                value={repeat.unit}
                onChange={(event) => handleUnitChange(event.target.value)}
              >
                <option value="day">毎日</option>
                <option value="week">毎週</option>
                <option value="month">毎月</option>
              </select>
            </div>
            <div className="col-3">
              <label className="form-label small mb-1" htmlFor={`${field.id}-interval`}>
                間隔
              </label>
              <input
                id={`${field.id}-interval`}
                type="number"
                className="form-control"
                min={1}
                value={repeat.interval}
                onChange={(event) =>
                  updateRepeat({ ...repeat, interval: Math.max(1, Number(event.target.value) || 1) })
                }
              />
            </div>
            {repeat.unit === 'week' && (
              <div className="col-4">
                <label className="form-label small mb-1" htmlFor={`${field.id}-weekday`}>
                  曜日
                </label>
                <select
                  id={`${field.id}-weekday`}
                  className="form-select"
                  value={repeat.weekday ?? 0}
                  onChange={(event) =>
                    updateRepeat({ ...repeat, weekday: Number(event.target.value) })
                  }
                >
                  {WEEKDAYS.map((label, index) => (
                    <option key={index} value={index}>
                      {label}曜日
                    </option>
                  ))}
                </select>
              </div>
            )}
            {repeat.unit === 'month' && (
              <div className="col-4">
                <label className="form-label small mb-1" htmlFor={`${field.id}-day`}>
                  日付
                </label>
                <select
                  id={`${field.id}-day`}
                  className="form-select"
                  value={String(repeat.day ?? 1)}
                  onChange={(event) =>
                    updateRepeat({
                      ...repeat,
                      day:
                        event.target.value === 'end'
                          ? 'end'
                          : Number(event.target.value),
                    })
                  }
                >
                  {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                    <option key={day} value={day}>
                      {day}日
                    </option>
                  ))}
                  <option value="end">月末</option>
                </select>
              </div>
            )}
          </div>

          {repeat.unit === 'month' && (
            <div className="mt-2">
              <div className="form-text mb-1">存在しない日（29〜31日）の扱い</div>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name={`${field.id}-invalid-day`}
                  id={`${field.id}-invalid-skip`}
                  checked={(repeat.invalidDay ?? 'skip') === 'skip'}
                  onChange={() => updateRepeat({ ...repeat, invalidDay: 'skip' })}
                />
                <label className="form-check-label" htmlFor={`${field.id}-invalid-skip`}>
                  スキップ
                </label>
              </div>
              <div className="form-check form-check-inline">
                <input
                  className="form-check-input"
                  type="radio"
                  name={`${field.id}-invalid-day`}
                  id={`${field.id}-invalid-end`}
                  checked={repeat.invalidDay === 'endOfMonth'}
                  onChange={() => updateRepeat({ ...repeat, invalidDay: 'endOfMonth' })}
                />
                <label className="form-check-label" htmlFor={`${field.id}-invalid-end`}>
                  月末に丸める
                </label>
              </div>
            </div>
          )}
        </div>
      )}

      {field.nullable && (
        <div className="form-check mt-3">
          <input
            className="form-check-input"
            type="checkbox"
            id={`${field.id}-null`}
            checked={Boolean(spec.includeNull)}
            onChange={(event) => onChange({ ...spec, includeNull: event.target.checked })}
          />
          <label className="form-check-label" htmlFor={`${field.id}-null`}>
            NULL（未選択）も含める
          </label>
        </div>
      )}

      <div className="mt-3 small">
        {preview.error ? (
          <div className="alert alert-warning py-1 px-2 mb-0">{preview.error}</div>
        ) : (
          <div className="text-secondary">
            <span className="me-2">生成プレビュー:</span>
            {preview.dates.length > 0 ? (
              <span className="jm-preview">{preview.dates.join(', ')}</span>
            ) : (
              <span>（日付なし）</span>
            )}
            <span className="ms-2 badge text-bg-light text-dark">
              全 {preview.count ?? 0} 件
            </span>
          </div>
        )}
      </div>

      {isRange && repeatSummary(repeat) && (
        <div className="form-text mt-1">{repeatSummary(repeat)}</div>
      )}
    </div>
  );
}
