const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'name is required'], trim: true, minlength: 2 },
    email: {
      type: String,
      required: [true, 'email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'phone is required'],
      match: [/^[0-9]{10}$/, 'phone must be 10 digits'],
    },
    password: { type: String, required: [true, 'password is required'], select: false },
    role: {
      type: String,
      enum: ['patient', 'receptionist', 'doctor', 'admin'],
      default: 'patient',
    },
    specialization: { type: String, trim: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        return ret;
      },
    },
  }
);

// Receptionists search patients by phone, doctors are listed by role.
userSchema.index({ phone: 1 });
userSchema.index({ role: 1 });

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

module.exports = mongoose.model('User', userSchema);
