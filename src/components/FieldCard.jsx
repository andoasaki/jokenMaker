'use client';

import CalendarSpecEditor from './CalendarSpecEditor.jsx';
import MultiSelectSpecEditor from './MultiSelectSpecEditor.jsx';
import ScalarSpecEditor from './ScalarSpecEditor.jsx';
import { typeLabel } from './ui.js';

function CheckboxEditor({ field, spec, onChange }) {
  const mode = spec.mode || 'all';
  const hasY = (spec.values || []).includes('Y');
  const includeNull = Boolean(spec.includeNull);

  return (
    <div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${field.id}-mode`}
          id={`${field.id}-all`}
          checked={mode === 'all'}
          onChange={() => onChange({ mode: 'all' })}
        />
        <label className="form-check-label" htmlFor={`${field.id}-all`}>
          すべて（'Y' と NULL）
        </label>
      </div>
      <div className="form-check">
        <input
          className="form-check-input"
          type="radio"
          name={`${field.id}-mode`}
          id={`${field.id}-selected`}
          checked={mode === 'selected'}
          onChange={() => onChange({ mode: 'selected', values: ['Y'], includeNull: true })}
        />
        <label className="form-check-label" htmlFor={`${field.id}-selected`}>
          個別に指定
        </label>
      </div>

      {mode === 'selected' && (
        <div className="ms-4 mt-2">
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${field.id}-y`}
              checked={hasY}
              onChange={(event) =>
                onChange({
                  ...spec,
                  mode: 'selected',
                  values: event.target.checked ? ['Y'] : [],
                })
              }
            />
            <label className="form-check-label" htmlFor={`${field.id}-y`}>
              'Y'（チェックあり）
            </label>
          </div>
          <div className="form-check">
            <input
              className="form-check-input"
              type="checkbox"
              id={`${field.id}-null`}
              checked={includeNull}
              onChange={(event) =>
                onChange({ ...spec, mode: 'selected', includeNull: event.target.checked })
              }
            />
            <label className="form-check-label" htmlFor={`${field.id}-null`}>
              NULL（未選択）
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

export default function FieldCard({
  field,
  spec,
  onChange,
  options,
  optionsLoading,
  optionsError,
  optionsWarnings = [],
  onLoadOptions,
  defaults,
}) {
  const isConditional = (field.args || []).length > 0;
  const parents = [...new Set((field.args || []).map((arg) => arg.from))];

  return (
    <div className="card h-100 shadow-sm">
      <div className="card-header d-flex flex-wrap align-items-center jm-field-header">
        <span className="fw-semibold">{field.label}</span>
        <span className="badge text-bg-secondary">{typeLabel(field.type)}</span>
        <code className="small text-secondary">{field.param}</code>
        {isConditional && <span className="badge text-bg-info text-dark">条件付き</span>}
        {(field.nullable || field.type === 'checkbox') && (
          <span className="badge text-bg-light text-dark border">NULL可</span>
        )}
      </div>
      <div className="card-body">
        {field.type === 'checkbox' && (
          <CheckboxEditor field={field} spec={spec} onChange={onChange} />
        )}

        {field.type === 'calendar' && (
          <CalendarSpecEditor field={field} spec={spec} onChange={onChange} defaults={defaults} />
        )}

        {(field.type === 'radio' || field.type === 'dropdown') && (
          <ScalarSpecEditor
            field={field}
            spec={spec}
            onChange={onChange}
            options={options}
            optionsLoading={optionsLoading}
            optionsError={optionsError}
            optionsWarnings={optionsWarnings}
            onLoadOptions={onLoadOptions}
          />
        )}

        {field.type === 'multiSelect' && (
          <MultiSelectSpecEditor
            field={field}
            spec={spec}
            onChange={onChange}
            options={options}
            optionsLoading={optionsLoading}
            optionsError={optionsError}
            optionsWarnings={optionsWarnings}
            onLoadOptions={onLoadOptions}
          />
        )}

        {isConditional && (
          <div className="form-text mt-2">
            親項目: {parents.join(', ')}。選択肢は親の値ごとに変わります。
          </div>
        )}
      </div>
    </div>
  );
}
