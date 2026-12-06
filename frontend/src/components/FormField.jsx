/** Labelled input with its validation message (shown under the field, linked with aria-describedby). */
function FormField({ label, name, error, ...inputProps }) {
  const errorId = `${name}-error`;
  return (
    <label>
      {label}
      <input
        name={name}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </label>
  );
}

export default FormField;
