const mongoose = require('mongoose');

const STATUSES = ['waiting', 'in_consultation', 'completed', 'skipped', 'cancelled'];

const tokenSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, min: 1 },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: [/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'] },
    status: { type: String, enum: STATUSES, default: 'waiting' },
    reason: { type: String, trim: true, maxlength: 300 },
    calledAt: Date,
    completedAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// A number is never reused for the same doctor on the same day.
tokenSchema.index({ doctor: 1, date: 1, number: 1 }, { unique: true });

// A patient can hold only one live token per day (any doctor).
// Partial index, so finished or cancelled tokens do not block a new booking.
// Needs MongoDB 6.0+ for $in inside partialFilterExpression.
tokenSchema.index(
  { patient: 1, date: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['waiting', 'in_consultation'] } },
  }
);

// A doctor can have only one patient inside at a time, even if call-next
// is hit twice at the same moment.
tokenSchema.index(
  { doctor: 1, date: 1 },
  { unique: true, partialFilterExpression: { status: 'in_consultation' } }
);

// Queue lookups: waiting tokens for a doctor on a day, in number order.
tokenSchema.index({ doctor: 1, date: 1, status: 1, number: 1 });

// "My tokens" list.
tokenSchema.index({ patient: 1, createdAt: -1 });

module.exports = mongoose.model('Token', tokenSchema);
module.exports.STATUSES = STATUSES;
