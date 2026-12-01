const Prescription = require('../models/Prescription');
const Token = require('../models/Token');
const Clinic = require('../models/Clinic');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { todayIn, dateOf, isRealDate } = require('../utils/clinicTime');

// Keep only the fields we know about, so extra keys in the body never reach the database.
const cleanMedicines = (list) =>
  list.map(({ name, dosage, frequency, durationDays, instructions }) => ({
    name,
    dosage,
    frequency,
    durationDays,
    instructions,
  }));

const checkFollowUp = (value) => {
  if (value && !isRealDate(value)) {
    throw new AppError('followUpDate is not a real calendar date', 400);
  }
};

// Shape used in history lists: doctor shows as a name.
const shapePrescription = (p) => ({
  id: String(p._id),
  token: String(p.token),
  doctor: p.doctor && p.doctor.name ? p.doctor.name : String(p.doctor),
  diagnosis: p.diagnosis,
  medicines: p.medicines,
  notes: p.notes,
  followUpDate: p.followUpDate,
  createdAt: p.createdAt,
});

exports.shapePrescription = shapePrescription;

exports.createPrescription = catchAsync(async (req, res) => {
  const { tokenId, diagnosis, medicines, notes, followUpDate } = req.body;
  checkFollowUp(followUpDate);

  const token = await Token.findById(tokenId);
  if (!token) throw new AppError('Token not found', 404);
  if (String(token.doctor) !== req.user.id) {
    throw new AppError('This token belongs to another doctor', 403);
  }
  if (!['in_consultation', 'completed'].includes(token.status)) {
    throw new AppError('A prescription can only be written for a token in consultation or completed', 400);
  }

  // A second prescription for the same token hits the unique index on `token` and returns 409.
  const prescription = await Prescription.create({
    token: token._id,
    doctor: req.user.id,
    patient: token.patient,
    diagnosis,
    medicines: cleanMedicines(medicines),
    notes,
    followUpDate,
  });

  res.status(201).json({
    success: true,
    message: 'Prescription saved',
    data: { prescription },
  });
});

exports.updatePrescription = catchAsync(async (req, res) => {
  const { diagnosis, medicines, notes, followUpDate } = req.body;
  checkFollowUp(followUpDate);

  const prescription = await Prescription.findById(req.params.id);
  if (!prescription) throw new AppError('Prescription not found', 404);
  if (String(prescription.doctor) !== req.user.id) {
    throw new AppError('Only the doctor who wrote this prescription can edit it', 403);
  }

  const clinic = await Clinic.getSingleton();
  if (dateOf(prescription.createdAt, clinic.timezone) !== todayIn(clinic.timezone)) {
    throw new AppError('A prescription can only be edited on the day it was written', 400);
  }

  // PUT replaces the editable fields. The token, doctor and patient never change.
  prescription.diagnosis = diagnosis;
  prescription.medicines = cleanMedicines(medicines);
  prescription.notes = notes;
  prescription.followUpDate = followUpDate;
  await prescription.save();

  res.json({ success: true, message: 'Prescription updated', data: { prescription } });
});

exports.myPrescriptions = catchAsync(async (req, res) => {
  const list = await Prescription.find({ patient: req.user.id })
    .sort({ createdAt: -1 })
    .populate('doctor', 'name');

  res.json({
    success: true,
    message: 'Prescriptions fetched',
    data: { prescriptions: list.map(shapePrescription) },
  });
});

// Patient: only their own. Doctor: only the ones they wrote.
exports.getPrescription = catchAsync(async (req, res) => {
  const prescription = await Prescription.findById(req.params.id).populate('doctor', 'name');
  if (!prescription) throw new AppError('Prescription not found', 404);

  const ownerId =
    req.user.role === 'patient'
      ? String(prescription.patient)
      : String(prescription.doctor._id || prescription.doctor);
  if (ownerId !== req.user.id) {
    throw new AppError('You are not allowed to view this prescription', 403);
  }

  res.json({
    success: true,
    message: 'Prescription fetched',
    data: { prescription: shapePrescription(prescription) },
  });
});
