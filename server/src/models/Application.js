import mongoose from 'mongoose';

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

function stripInternalFields(_doc, ret) {
  delete ret.__v;
  return ret;
}

const applicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
    },
    company: {
      type: String,
      required: [true, 'Company is required'],
      trim: true,
      minlength: [1, 'Company is required'],
      maxlength: [120, 'Company must be at most 120 characters'],
    },
    role: {
      type: String,
      required: [true, 'Role is required'],
      trim: true,
      minlength: [1, 'Role is required'],
      maxlength: [120, 'Role must be at most 120 characters'],
    },
    jobType: {
      type: String,
      enum: {
        values: JOB_TYPES,
        message: `Job type must be one of: ${JOB_TYPES.join(', ')}`,
      },
      required: [true, 'Job type is required'],
    },
    location: {
      type: String,
      trim: true,
      maxlength: [120, 'Location must be at most 120 characters'],
      default: '',
    },
    jobUrl: {
      type: String,
      trim: true,
      maxlength: [500, 'Job URL must be at most 500 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: APPLICATION_STATUSES,
        message: `Status must be one of: ${APPLICATION_STATUSES.join(', ')}`,
      },
      required: true,
      default: 'Applied',
    },
    applicationDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    deadline: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [4000, 'Notes must be at most 4000 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripInternalFields },
    toObject: { transform: stripInternalFields },
  }
);

applicationSchema.index({ userId: 1, createdAt: -1 });
applicationSchema.index({ userId: 1, status: 1, jobType: 1 });
applicationSchema.index({ userId: 1, deadline: 1 });

const Application = mongoose.model('Application', applicationSchema);

export default Application;
