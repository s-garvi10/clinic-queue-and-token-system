const mongoose = require('mongoose');

const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const clinicSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'Clinic', trim: true },
    openTime: { type: String, default: '09:00', match: [HHMM, 'openTime must be HH:MM'] },
    closeTime: { type: String, default: '18:00', match: [HHMM, 'closeTime must be HH:MM'] },
    avgConsultMinutes: { type: Number, default: 15, min: 1 },
    timezone: { type: String, default: 'Asia/Kolkata' },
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

// There is exactly one clinic. Create it with defaults the first time it is needed.
clinicSchema.statics.getSingleton = async function () {
  const existing = await this.findOne();
  return existing || this.create({});
};

module.exports = mongoose.model('Clinic', clinicSchema);
