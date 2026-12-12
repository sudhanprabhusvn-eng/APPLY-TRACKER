import { APPLICATION_STATUSES } from '../../utils/constants.js';
import { Select } from '../common/index.js';

/**
 * Reusable select input constrained to backend-supported Application statuses.
 */
export function ApplicationStatusSelect({
  id = 'application-status',
  label = 'Application Status',
  value,
  onChange,
  error,
  disabled = false,
  ...props
}) {
  return (
    <Select
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      disabled={disabled}
      {...props}
    >
      {APPLICATION_STATUSES.map((statusOption) => (
        <option key={statusOption} value={statusOption}>
          {statusOption}
        </option>
      ))}
    </Select>
  );
}

export default ApplicationStatusSelect;
