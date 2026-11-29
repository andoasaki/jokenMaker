'use client';

import CalendarSpecEditor from './CalendarSpecEditor.jsx';
import MultiSelectSpecEditor from './MultiSelectSpecEditor.jsx';
import ScalarSpecEditor from './ScalarSpecEditor.jsx';
import { typeLabel } from './ui.js';

function CheckboxEditor({ targetId, field, spec, onChange }) {
  const mode = spec.mode || 'all';
  const hasY = (spec.values || []).includes('Y');
  const includeNull = Boolean(spec.includeNull);
  const checkedLabel = field.optionLabels?.[0] || 'チェックあり';
  const uncheckedLabel = field.optionLabels?.[1] || '未選択';

  return (
    <div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${targetId}-mode`}
          id={`${targetId}-all`}
          checked={mode === 'all'}
          onChange={() => onChange({ mode: 'all' })}
        />
        <label className="form-check-label" htmlFor={`${targetId}-all`}>
          すべて（'Y' と NULL）
        </label>
      </div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${targetId}-mode`}
          id={`${targetId}-selected`}
          checked={mode === 'selected'}
          onChange={() => onChange({ mode: 'selected', values: ['Y'], includeNull: true })}
        />
        <label className="form-check-label" htmlFor={`${targetId}-selected`}>
          個別に指定
        </label>
      </div>

      {mode === 'selected' && (
        <div className="ms-4 mt-2">
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${targetId}-y`}
              checked={hasY}
              onChange={(event) =>
                onChange({
                  ...spec,
                  mode: 'selected',
                  values: event.target.checked ? ['Y'] : [],
                })
              }
            />
            <label className="form-check-label" htmlFor={`${targetId}-y`}>
              'Y'（{checkedLabel}）
            </label>
          </div>
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${targetId}-null`}
              checked={includeNull}
              onChange={(event) =>
                onChange({ ...spec, mode: 'selected', includeNull: event.target.checked })
              }
            />
            <label className="form-check-label" htmlFor={`${targetId}-null`}>
              NULL（{uncheckedLabel}）
            </label>
          </div>
          {!hasY && !includeNull && (
            <div className="form-text text-danger">少なくとも1つ選択してください。</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function DimensionCard({
  dimension,
  fieldsById,
  spec,
  onChange,
  options,
  optionsLoading,
  optionsError,
  optionsWarnings = [],
  onLoadOptions,
  defaults,
}) {
  const isGroup = dimension.kind === 'dropdownGroup';
  const field = dimension.kind === 'field' ? fieldsById[dimension.fieldIds[0]] : null;
  const parentLabels = (dimension.args || [])
    .map((arg) => fieldsById[arg.from]?.label || arg.from)
    .join(', ');

  return (
    <div className="card h-100 shadow-sm">
      <div className="card-header d-flex flex-wrap align-items-center jm-field-header">
        <span className="fw-semibold">{dimension.label}</span>
        <span className="badge text-bg-secondary">{typeLabel(dimension.type)}</span>
        {isGroup && (
          <span className="badge text-bg-info text-dark">
            グループ / パラメータ{dimension.parameterFieldIds.length}件
          </span>
        )}
        {isGroup && dimension.dropdownId && (
          <code className="small text-secondary">{dimension.dropdownId}</code>
        )}
        {!isGroup && (
          <code className="small text-secondary">{dimension.fieldIds[0]}</code>
        )}
        {(dimension.args || []).length > 0 && (
          <span className="badge text-bg-warning text-dark">条件付き</span>
        )}
        {(dimension.nullable || dimension.type === 'checkbox') &&
          dimension.type !== 'multiSelect' && (
            <span className="badge text-bg-light text-dark border">NULL可</span>
          )}
      </div>
      <div className="card-body">
        {isGroup && (
          <div className="mb-2 small">
            <div>
              <span className="text-secondary">パラメータ: </span>
              {dimension.parameterFieldIds.map((fieldId) => (
                <span key={fieldId} className="badge text-bg-light text-dark border me-1">
                  {fieldsById[fieldId]?.label || fieldId}
                </span>
              ))}
            </div>
            {dimension.labelFieldIds.length > 0 && (
              <div className="mt-1">
                <span className="text-secondary">表示用: </span>
                {dimension.labelFieldIds.map((fieldId) => (
                  <span key={fieldId} className="badge text-bg-light text-dark border me-1">
                    {fieldsById[fieldId]?.label || fieldId}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {dimension.kind === 'field' && field?.type === 'checkbox' && (
          <CheckboxEditor
            targetId={dimension.id}
            field={field}
            spec={spec}
            onChange={onChange}
          />
        )}

        {dimension.kind === 'field' && field?.type === 'calendar' && (
          <CalendarSpecEditor
            field={field}
            spec={spec}
            onChange={onChange}
            defaults={defaults}
          />
        )}

        {(dimension.type === 'radio' || dimension.type === 'dropdown') && (
          <ScalarSpecEditor
            target={dimension}
            spec={spec}
            onChange={onChange}
            options={options}
            optionsLoading={optionsLoading}
            optionsError={optionsError}
            optionsWarnings={optionsWarnings}
            onLoadOptions={onLoadOptions}
            staticOptions={dimension.type === 'radio' ? dimension.options : undefined}
          />
        )}

        {dimension.type === 'multiSelect' && (
          <MultiSelectSpecEditor
            target={dimension}
            spec={spec}
            onChange={onChange}
            options={options}
            optionsLoading={optionsLoading}
            optionsError={optionsError}
            optionsWarnings={optionsWarnings}
            onLoadOptions={onLoadOptions}
          />
        )}

        {(dimension.args || []).length > 0 && (
          <div className="form-text mt-2">
            親条件: {parentLabels}。選択肢は親の値ごとに変わります。
          </div>
        )}
      </div>
    </div>
  );
}
