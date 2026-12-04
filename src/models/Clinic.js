const mongoose = require('mongoose');

const clinicSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Clinic name is required'],
      trim: true,
      maxlength: [120, 'Clinic name cannot exceed 120 characters'],
    },
    code: {
      type: String,
      required: [true, 'Clinic code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Assigned doctor is required'],
    },
    maxDailyTokens: {
      type: Number,
      default: 100,
      min: [1, 'maxDailyTokens must be at least 1'],
    },
    avgConsultationMinutes: {
      type: Number,
      default: 10,
      min: [1, 'avgConsultationMinutes must be at least 1'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

clinicSchema.index({ doctor: 1 });
clinicSchema.index({ department: 1, isActive: 1 });

module.exports = mongoose.model('Clinic', clinicSchema);
