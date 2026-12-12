import mongoose from 'mongoose';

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

function stripInternalFields(_doc, ret) {
  delete ret.__v;
  return ret;
}

const interviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: [true, 'Application reference is required'],
    },
    round: {
      type: String,
      required: [true, 'Interview round is required'],
      trim: true,
      minlength: [1, 'Interview round is required'],
      maxlength: [120, 'Interview round must be at most 120 characters'],
    },
    interviewDate: {
      type: Date,
      required: [true, 'Interview date is required'],
    },
    interviewType: {
      type: String,
      enum: {
        values: INTERVIEW_TYPES,
        message: `Interview type must be one of: ${INTERVIEW_TYPES.join(', ')}`,
      },
      required: [true, 'Interview type is required'],
      default: 'Video',
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: [500, 'Meeting link must be at most 500 characters'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [4000, 'Notes must be at most 4000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: INTERVIEW_STATUSES,
        message: `Status must be one of: ${INTERVIEW_STATUSES.join(', ')}`,
      },
      required: true,
      default: 'Scheduled',
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripInternalFields },
    toObject: { transform: stripInternalFields },
  }
);

interviewSchema.index({ userId: 1, interviewDate: 1 });
interviewSchema.index({ userId: 1, status: 1, interviewDate: 1 });
interviewSchema.index({ userId: 1, applicationId: 1, interviewDate: 1 });

const Interview = mongoose.model('Interview', interviewSchema);

export default Interview;
