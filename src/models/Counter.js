const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    seq: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

/**
 * Atomically increment and return the next sequence number for a given key.
 * @param {string} key - Composite key such as `<clinicId>:<YYYY-MM-DD>`.
 * @returns {Promise<number>}
 */
counterSchema.statics.getNextSequence = async function getNextSequence(key) {
  const doc = await this.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
