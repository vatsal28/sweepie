import React, { useState } from 'react';

export const Group: React.FC<{
  title?: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, note, children }) => (
  <section className="group">
    {title && <h2>{title}</h2>}
    <div className="group-box">{children}</div>
    {note && <p className="group-note">{note}</p>}
  </section>
);

interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const SwitchRow: React.FC<SwitchRowProps> = ({ label, hint, checked, disabled, onChange }) => (
  <label className="form-row switch-row">
    <span className="form-label">
      {label}
      {hint && <small>{hint}</small>}
    </span>
    <input
      type="checkbox"
      role="switch"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
);

interface SelectRowProps<T extends string> {
  label: string;
  value: T;
  options: Array<[value: T, label: string]>;
  onChange: (value: T) => void;
}

export function SelectRow<T extends string>({ label, value, options, onChange }: SelectRowProps<T>) {
  return (
    <label className="form-row">
      <span className="form-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Holds what is being typed and hands it over on blur or Enter, not on every keystroke. */
function useDraft(onDone: (text: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    if (draft === null) return;
    setDraft(null);
    onDone(draft.trim());
  };
  return {
    draft,
    inputProps: {
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
      onBlur: finish,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') finish();
      }
    }
  };
}

interface NumberFieldProps {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

/** Applies its limits only when you finish: clamping while typing turns "500" into "1000". */
export const NumberField: React.FC<NumberFieldProps> = ({ label, unit, value, min, max, onCommit }) => {
  const { draft, inputProps } = useDraft((text) => {
    const parsed = Math.round(Number(text));
    if (text === '' || !Number.isFinite(parsed)) return;
    const next = Math.min(max, Math.max(min, parsed));
    if (next !== value) onCommit(next);
  });
  return (
    <label className="form-row number-row">
      <span className="form-label">{label}</span>
      <input type="number" min={min} max={max} value={draft ?? value} {...inputProps} />
      <span className="form-unit">{unit}</span>
    </label>
  );
};

interface TextFieldProps {
  label: string;
  value: string;
  onCommit: (value: string) => void;
}

export const TextField: React.FC<TextFieldProps> = ({ label, value, onCommit }) => {
  const { draft, inputProps } = useDraft((text) => {
    if (text !== '' && text !== value) onCommit(text);
  });
  return (
    <label className="form-row text-row">
      <span className="form-label">{label}</span>
      <input type="text" value={draft ?? value} {...inputProps} />
    </label>
  );
};
