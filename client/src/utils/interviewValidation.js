import { isValidOptionalHttpUrl, isValidCalendarDateString } from './applicationValidation.js';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from './constants.js';
import { combineLocalDateAndTimeToIso } from './dateUtils.js';

const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validates Interview create/edit form inputs strictly against backend interviewValidators.
 * Combines separate date (`YYYY-MM-DD`) and time (`HH:mm`) controls into an ISO-8601 UTC timestamp.
 */
export function validateInterviewForm(input = {}) {
  const errors = {};
  const applicationId =
    typeof input.applicationId === 'string' ? input.applicationId.trim() : '';
  const round = typeof input.round === 'string' ? input.round.trim() : '';
  const date = typeof input.date === 'string' ? input.date.trim() : '';
  const time = typeof input.time === 'string' ? input.time.trim() : '';
  const interviewType =
    typeof input.interviewType === 'string' ? input.interviewType : 'Video';
  const status = typeof input.status === 'string' ? input.status : 'Scheduled';
  const meetingLink =
    typeof input.meetingLink === 'string' ? input.meetingLink.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';

  if (!applicationId) {
    errors.applicationId = 'Please select a related application';
  } else if (!OBJECT_ID_PATTERN.test(applicationId)) {
    errors.applicationId = 'Invalid application ID format';
  }

  if (!round) {
    errors.round = 'Interview round is required';
  } else if (round.length > 120) {
    errors.round = 'Interview round must be at most 120 characters';
  }

  if (!date) {
    errors.date = 'Interview date is required';
  } else if (!isValidCalendarDateString(date)) {
    errors.date = 'Invalid date format';
  }

  if (!time) {
    errors.time = 'Interview time is required';
  } else if (!TIME_PATTERN.test(time)) {
    errors.time = 'Please select a valid time (HH:MM)';
  }

  if (!INTERVIEW_TYPES.includes(interviewType)) {
    errors.interviewType = `Interview type must be one of: ${INTERVIEW_TYPES.join(', ')}`;
  }

  if (!INTERVIEW_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${INTERVIEW_STATUSES.join(', ')}`;
  }

  if (meetingLink.length > 500) {
    errors.meetingLink = 'Meeting link must be at most 500 characters';
  } else if (!isValidOptionalHttpUrl(meetingLink)) {
    errors.meetingLink = 'Meeting link must be a valid http or https URL';
  }

  if (notes.length > 4000) {
    errors.notes = 'Notes must be at most 4000 characters';
  }

  const interviewDateIso =
    !errors.date && !errors.time ? combineLocalDateAndTimeToIso(date, time) : null;

  if (!errors.date && !errors.time && !interviewDateIso) {
    errors.date = 'Invalid interview date or time';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    payload: {
      applicationId,
      round,
      interviewDate: interviewDateIso,
      interviewType,
      status,
      meetingLink,
      notes,
    },
  };
}
