const User = require('../models/User');
const Token = require('../models/Token');
const Prescription = require('../models/Prescription');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { shapePrescription } = require('./prescriptionController');

// Receptionist: find a registered patient by phone before booking a walk-in.
exports.findByPhone = catchAsync(async (req, res) => {
  const patients = await User.find({ role: 'patient', phone: req.query.phone }).select(
    'name email phone'
  );
  res.json({ success: true, message: 'Patients fetched', data: { patients } });
});

// Doctor: history of a patient they have treated. Only this doctor's own
// prescriptions are returned, never another doctor's.
exports.patientPrescriptions = catchAsync(async (req, res) => {
  const patientId = req.params.id;

  const treated = await Token.exists({
    doctor: req.user.id,
    patient: patientId,
    status: { $in: ['in_consultation', 'completed'] },
  });
  if (!treated) throw new AppError('You have not treated this patient', 403);

  const list = await Prescription.find({ doctor: req.user.id, patient: patientId })
    .sort({ createdAt: -1 })
    .populate('doctor', 'name');

  res.json({
    success: true,
    message: 'Prescriptions fetched',
    data: { prescriptions: list.map(shapePrescription) },
  });
});
