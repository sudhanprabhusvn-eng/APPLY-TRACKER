import { useEffect, useState } from 'react';
import { Loader2, Save, X } from 'lucide-react';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../../utils/constants.js';
import { toLocalDateAndTimeInputs } from '../../utils/dateUtils.js';
import { extractApiFormErrors } from '../../utils/authValidation.js';
import { validateInterviewForm } from '../../utils/interviewValidation.js';
import { FormAlert } from '../auth/FormAlert.jsx';
import { Button, Input, Select, Textarea } from '../common/index.js';

function getInitialValues(interview, applications) {
  if (interview) {
    const dt = toLocalDateAndTimeInputs(interview.interviewDate);
    return {
      applicationId: interview.applicationId || applications[0]?.id || '',
      round: interview.round || '',
      date: dt.date,
      time: dt.time,
      interviewType: interview.interviewType || 'Video',
      status: interview.status || 'Scheduled',
      meetingLink: interview.meetingLink || '',
      notes: interview.notes || '',
    };
  }

  return {
    applicationId: applications[0]?.id || '',
    round: '',
    date: '',
    time: '10:00',
    interviewType: 'Video',
    status: 'Scheduled',
    meetingLink: '',
    notes: '',
  };
}

/**
 * Accessible modal form for scheduling or editing an interview linked to an owned application.
 */
export function InterviewFormModal({
  isOpen,
  interview = null,
  applications = [],
  onClose,
  onSubmit,
}) {
  const isEdit = Boolean(interview);
  const [values, setValues] = useState(() => getInitialValues(interview, applications));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setValues(getInitialValues(interview, applications));
      setFieldErrors({});
      setFormError('');
    }
  }, [isOpen, interview, applications]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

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
    const validation = validateInterviewForm(values);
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
        'Unable to save interview. Please check your entries.'
      );
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-modal-title"
    >
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-2xs"
        onClick={() => {
          if (!isSubmitting) onClose?.();
        }}
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-surface-border bg-surface-card p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-surface-border pb-3">
          <div>
            <h2
              id="interview-modal-title"
              className="text-lg font-semibold text-ink-primary"
            >
              {isEdit ? 'Edit Interview' : 'Schedule Interview'}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {isEdit
                ? 'Update the round details, timing, or status.'
                : 'Link an interview round to one of your applications.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {formError && <FormAlert tone="error" message={formError} />}

          <Select
            id="interview-application"
            name="applicationId"
            label="Related Application *"
            value={values.applicationId}
            onChange={handleChange('applicationId')}
            error={fieldErrors.applicationId}
            disabled={isSubmitting || applications.length === 0}
          >
            <option value="">Select an application...</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>
                {app.company} &mdash; {app.role} ({app.status})
              </option>
            ))}
          </Select>

          <Input
            id="interview-round"
            name="round"
            label="Interview Round / Stage *"
            placeholder="e.g., Technical Round 1 or Hiring Manager Chat"
            maxLength={120}
            value={values.round}
            onChange={handleChange('round')}
            error={fieldErrors.round}
            disabled={isSubmitting}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="interview-date"
              name="date"
              type="date"
              label="Interview Date *"
              value={values.date}
              onChange={handleChange('date')}
              error={fieldErrors.date}
              disabled={isSubmitting}
              required
            />
            <Input
              id="interview-time"
              name="time"
              type="time"
              label="Interview Time *"
              value={values.time}
              onChange={handleChange('time')}
              error={fieldErrors.time}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              id="interview-type"
              name="interviewType"
              label="Interview Type *"
              value={values.interviewType}
              onChange={handleChange('interviewType')}
              error={fieldErrors.interviewType}
              disabled={isSubmitting}
            >
              {INTERVIEW_TYPES.map((typeOpt) => (
                <option key={typeOpt} value={typeOpt}>
                  {typeOpt}
                </option>
              ))}
            </Select>

            <Select
              id="interview-status"
              name="status"
              label="Interview Status *"
              value={values.status}
              onChange={handleChange('status')}
              error={fieldErrors.status}
              disabled={isSubmitting}
            >
              {INTERVIEW_STATUSES.map((statusOpt) => (
                <option key={statusOpt} value={statusOpt}>
                  {statusOpt}
                </option>
              ))}
            </Select>
          </div>

          <Input
            id="interview-meetingLink"
            name="meetingLink"
            type="url"
            label="Meeting Link"
            placeholder="https://meet.google.com/abc-defg-hij"
            maxLength={500}
            value={values.meetingLink}
            onChange={handleChange('meetingLink')}
            error={fieldErrors.meetingLink}
            disabled={isSubmitting}
          />

          <Textarea
            id="interview-notes"
            name="notes"
            label="Preparation Notes"
            placeholder="Interviewer names, topics to review, questions..."
            rows={3}
            maxLength={4000}
            value={values.notes}
            onChange={handleChange('notes')}
            error={fieldErrors.notes}
            disabled={isSubmitting}
          />

          <div className="flex flex-col-reverse gap-2 border-t border-surface-border pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || applications.length === 0}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {isEdit ? 'Save Changes' : 'Schedule Interview'}
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default InterviewFormModal;
