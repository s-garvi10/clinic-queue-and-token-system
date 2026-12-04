const mongoose = require('mongoose');

const TOKEN_STATUSES = [
  'waiting',
  'called',
  'in-consultation',
  'completed',
  'cancelled',
  'no-show',
];

const TOKEN_PRIORITIES = ['normal', 'urgent'];

const tokenSchema = new mongoose.Schema(
  {
    clinic: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Clinic',
      required: [true, 'Clinic is required'],
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient is required'],
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Doctor is required'],
    },
    tokenNumber: {
      type: Number,
      required: [true, 'Token number is required'],
      min: 1,
    },
    dateKey: {
      type: String,
      required: [true, 'Date key (YYYY-MM-DD) is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'dateKey must be YYYY-MM-DD'],
    },
    status: {
      type: String,
      enum: {
        values: TOKEN_STATUSES,
        message: `Status must be one of: ${TOKEN_STATUSES.join(', ')}`,
      },
      default: 'waiting',
    },
    priority: {
      type: String,
      enum: TOKEN_PRIORITIES,
      default: 'normal',
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    bookedAt: {
      type: Date,
      default: Date.now,
    },
    calledAt: Date,
    startedAt: Date,
    completedAt: Date,
    cancelledAt: Date,
  },
  {
    timestamps: true,
  }
);

tokenSchema.index({ clinic: 1, dateKey: 1, tokenNumber: 1 }, { unique: true });
tokenSchema.index({ clinic: 1, dateKey: 1, status: 1, priority: -1, tokenNumber: 1 });
tokenSchema.index({ patient: 1, createdAt: -1 });
tokenSchema.index({ doctor: 1, dateKey: 1, status: 1 });

module.exports = mongoose.model('Token', tokenSchema);
module.exports.TOKEN_STATUSES = TOKEN_STATUSES;
module.exports.TOKEN_PRIORITIES = TOKEN_PRIORITIES;
