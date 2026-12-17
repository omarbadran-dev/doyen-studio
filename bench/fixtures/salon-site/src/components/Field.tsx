import type { ReactNode } from 'react';

interface FieldProps {
  /** Must match the `id` of the control passed as children. */
  id: string;
  label: string;
  hint?: string;
  /** Shown under the control and announced to screen readers. */
  error?: string;
  children: ReactNode;
}

/**
 * Label, hint and error message around one form control.
 * The control itself is passed as children; point its `aria-describedby` at
 * `${id}-hint` / `${id}-error` and set `aria-invalid` when there is an error.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className={`field${error ? ' field-invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p className="field-error" role="alert" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
