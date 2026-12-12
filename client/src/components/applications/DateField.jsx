import { Input } from '../common/index.js';

/**
 * Accessible YYYY-MM-DD date input wrapping Input with consistent styling and hints.
 */
export function DateField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled = false,
  ...props
}) {
  return (
    <Input
      id={id}
      type="date"
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      hint={hint}
      disabled={disabled}
      {...props}
    />
  );
}

export default DateField;
