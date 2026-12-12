import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { JOB_TYPES } from '../../utils/constants.js';
import { toDateInputValue } from '../../utils/dateUtils.js';
import { extractApiFormErrors } from '../../utils/authValidation.js';
import { validateApplicationForm } from '../../utils/applicationValidation.js';
import { FormAlert } from '../auth/FormAlert.jsx';
import { Button, Card, CardContent, Input, Select, Textarea } from '../common/index.js';
import { ApplicationStatusSelect } from './ApplicationStatusSelect.jsx';
import { DateField } from './DateField.jsx';
import { FormSection } from './FormSection.jsx';

function buildInitialValues(initialApplication, isEdit) {
  if (initialApplication) {
    return {
      company: initialApplication.company || '',
      role: initialApplication.role || '',
      jobType: initialApplication.jobType || 'Internship',
      location: initialApplication.location || '',
      jobUrl: initialApplication.jobUrl || '',
      status: initialApplication.status || 'Applied',
      applicationDate: toDateInputValue(initialApplication.applicationDate),
      deadline: toDateInputValue(initialApplication.deadline),
      notes: initialApplication.notes || '',
    };
  }

  return {
    company: '',
    role: '',
    jobType: 'Internship',
    location: '',
    jobUrl: '',
    status: 'Applied',
    applicationDate: isEdit ? '' : toDateInputValue(new Date()),
    deadline: '',
    notes: '',
  };
}

/**
 * Shared create/edit application form supporting strict validation and backend error mapping.
 */
export function ApplicationForm({
  initialApplication = null,
  isEdit = false,
  submitLabel,
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() =>
    buildInitialValues(initialApplication, isEdit)
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formError) setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError('');
    const validation = validateApplicationForm(values, { isEdit });
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await onSubmit(validation.payload);
    } catch (err) {
      const parsed = extractApiFormErrors(
        err,
        'Unable to save application. Please verify your entries.'
      );
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {formError && <FormAlert tone="error" message={formError} />}

          <FormSection
            title="Role Details"
            description="Core company and position details for this application."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="app-company"
                name="company"
                label="Company Name *"
                placeholder="e.g., Frigga Cloud"
                maxLength={120}
                value={values.company}
                onChange={handleChange('company')}
                error={fieldErrors.company}
                disabled={isSubmitting}
                required
              />
              <Input
                id="app-role"
                name="role"
                label="Job Title / Role *"
                placeholder="e.g., Software Developer Intern"
                maxLength={120}
                value={values.role}
                onChange={handleChange('role')}
                error={fieldErrors.role}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                id="app-jobType"
                name="jobType"
                label="Job Type *"
                value={values.jobType}
                onChange={handleChange('jobType')}
                error={fieldErrors.jobType}
                disabled={isSubmitting}
              >
                {JOB_TYPES.map((typeOption) => (
                  <option key={typeOption} value={typeOption}>
                    {typeOption}
                  </option>
                ))}
              </Select>

              <ApplicationStatusSelect
                name="status"
                value={values.status}
                onChange={handleChange('status')}
                error={fieldErrors.status}
                disabled={isSubmitting}
              />

              <Input
                id="app-location"
                name="location"
                label="Location"
                placeholder="e.g., Remote or Bengaluru"
                maxLength={120}
                value={values.location}
                onChange={handleChange('location')}
                error={fieldErrors.location}
                disabled={isSubmitting}
              />
            </div>

            <Input
              id="app-jobUrl"
              name="jobUrl"
              type="url"
              label="Job URL"
              placeholder="https://careers.example.com/jobs/123"
              maxLength={500}
              value={values.jobUrl}
              onChange={handleChange('jobUrl')}
              error={fieldErrors.jobUrl}
              disabled={isSubmitting}
            />
          </FormSection>

          <FormSection
            title="Timeline & Notes"
            description="Track submission date, upcoming deadlines, and preparation notes."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <DateField
                id="app-applicationDate"
                name="applicationDate"
                label={isEdit ? 'Applied Date *' : 'Applied Date'}
                value={values.applicationDate}
                onChange={handleChange('applicationDate')}
                error={fieldErrors.applicationDate}
                disabled={isSubmitting}
              />

              <DateField
                id="app-deadline"
                name="deadline"
                label="Deadline"
                hint="Leave blank to omit or clear the deadline."
                value={values.deadline}
                onChange={handleChange('deadline')}
                error={fieldErrors.deadline}
                disabled={isSubmitting}
              />
            </div>

            <Textarea
              id="app-notes"
              name="notes"
              label="Notes"
              placeholder="Recruiter contact, referral details, key job requirements..."
              rows={4}
              maxLength={4000}
              value={values.notes}
              onChange={handleChange('notes')}
              error={fieldErrors.notes}
              hint={`${values.notes.length}/4000 characters`}
              disabled={isSubmitting}
            />
          </FormSection>

          <div className="flex flex-col-reverse gap-2 border-t border-surface-border pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {submitLabel || (isEdit ? 'Save Changes' : 'Create Application')}
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default ApplicationForm;
