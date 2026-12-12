export const APPLICATION_STATUSES = [
  'Applied',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
];

export const JOB_TYPES = [
  'Internship',
  'Full-time',
  'Part-time',
  'Contract',
];

export const APPLICATION_SORT_OPTIONS = [
  { value: 'createdAt', label: 'Created Date' },
  { value: 'applicationDate', label: 'Applied Date' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'company', label: 'Company' },
  { value: 'role', label: 'Job Title' },
  { value: 'status', label: 'Status' },
  { value: 'updatedAt', label: 'Last Updated' },
];

export const INTERVIEW_TYPES = [
  'Phone',
  'Video',
  'Onsite',
  'Technical',
  'HR',
];

export const INTERVIEW_STATUSES = [
  'Scheduled',
  'Completed',
  'Cancelled',
  'Rescheduled',
];

export const INTERVIEW_TIMEFRAMES = [
  { value: 'all', label: 'All Timeframes' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
];

export const INTERVIEW_SORT_OPTIONS = [
  { value: 'interviewDate', label: 'Interview Date' },
  { value: 'status', label: 'Status' },
  { value: 'round', label: 'Round' },
  { value: 'createdAt', label: 'Created Date' },
  { value: 'updatedAt', label: 'Last Updated' },
];

export const THEME_PREFERENCES = ['system', 'light', 'dark'];

export const APPLICATION_STATUS_TONE = {
  Applied: 'brand',
  Shortlisted: 'warning',
  Interview: 'brand',
  Selected: 'success',
  Rejected: 'danger',
};

export const INTERVIEW_STATUS_TONE = {
  Scheduled: 'brand',
  Completed: 'success',
  Cancelled: 'danger',
  Rescheduled: 'warning',
};

export const STATUS_COLORS = {
  Applied: '#0f6856',
  Shortlisted: '#c27803',
  Interview: '#0369a1',
  Selected: '#15803d',
  Rejected: '#be123c',
};

export const INTERVIEW_COLORS = {
  Scheduled: '#0f6856',
  Rescheduled: '#c27803',
  Completed: '#15803d',
  Cancelled: '#be123c',
};
