const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    dosage: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    durationDays: { type: Number, required: true, min: [1, 'durationDays must be at least 1'] },
    instructions: { type: String, trim: true },
  },
  { _id: false }
);

const prescriptionSchema = new mongoose.Schema(
  {
    // unique: one prescription per token. The duplicate-key handler turns this into a 409.
    token: { type: mongoose.Schema.Types.ObjectId, ref: 'Token', required: true, unique: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    diagnosis: { type: String, required: true, trim: true, minlength: 2 },
    medicines: {
      type: [medicineSchema],
      validate: [(list) => list.length > 0, 'at least one medicine is required'],
    },
    notes: { type: String, trim: true },
    followUpDate: { type: String, match: [/^\d{4}-\d{2}-\d{2}$/, 'followUpDate must be YYYY-MM-DD'] },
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

// Patient history, newest first.
prescriptionSchema.index({ patient: 1, createdAt: -1 });
// Doctor looking at one patient's history.
prescriptionSchema.index({ doctor: 1, patient: 1, createdAt: -1 });

module.exports = mongoose.model('Prescription', prescriptionSchema);
