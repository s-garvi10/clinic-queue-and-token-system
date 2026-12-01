const mongoose = require('mongoose');

// One document per doctor per day, _id is `<doctorId>_<YYYY-MM-DD>`.
// An atomic $inc on it hands out the next token number.
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

module.exports = mongoose.model('Counter', counterSchema);
