const Prescription = require('../models/Prescription');
const Token = require('../models/Token');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');

/**
 * POST /api/prescriptions
 * Doctor-only: Issue a prescription for an active/completed consultation token.
 */
const createPrescription = asyncHandler(async (req, res) => {
  const { tokenId, diagnosis, symptoms, medicines, notes, followUpDate } = req.body;

  if (!tokenId || !diagnosis || !Array.isArray(medicines) || medicines.length === 0) {
    throw new AppError(
      'tokenId, diagnosis, and at least one medicine are required',
      400
    );
  }

  const token = await Token.findById(tokenId);
  if (!token) {
    throw new AppError('Token not found', 404);
  }

  // Ownership check: only the assigned doctor can prescribe for this token
  if (token.doctor.toString() !== req.user._id.toString()) {
    throw new AppError(
      'Access denied: only the assigned doctor can issue a prescription for this token',
      403
    );
  }

  if (!['in-consultation', 'completed'].includes(token.status)) {
    throw new AppError(
      `Cannot issue prescription when token status is '${token.status}'. Token must be in-consultation or completed.`,
      400
    );
  }

  const existing = await Prescription.findOne({ token: token._id });
  if (existing) {
    throw new AppError('A prescription already exists for this token', 409);
  }

  const prescription = await Prescription.create({
    token: token._id,
    clinic: token.clinic,
    doctor: req.user._id,
    patient: token.patient,
    diagnosis,
    symptoms,
    medicines,
    notes,
    followUpDate,
  });

  if (token.status === 'in-consultation') {
    token.status = 'completed';
    token.completedAt = new Date();
    await token.save();
  }

  await prescription.populate([
    { path: 'clinic', select: 'name code department' },
    { path: 'doctor', select: 'name specialization' },
    { path: 'patient', select: 'name email phone' },
  ]);

  res.status(201).json({
    success: true,
    message: 'Prescription created successfully',
    data: prescription,
  });
});

/**
 * GET /api/prescriptions/my
 * Patient: view own prescription history.
 */
const getMyPrescriptions = asyncHandler(async (req, res) => {
  const prescriptions = await Prescription.find({ patient: req.user._id })
    .populate('clinic', 'name code department')
    .populate('doctor', 'name specialization')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: prescriptions.length,
    data: prescriptions,
  });
});

/**
 * GET /api/prescriptions/doctor
 * Doctor: view prescriptions issued by the authenticated doctor.
 */
const getDoctorPrescriptions = asyncHandler(async (req, res) => {
  const prescriptions = await Prescription.find({ doctor: req.user._id })
    .populate('clinic', 'name code department')
    .populate('patient', 'name email phone')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: prescriptions.length,
    data: prescriptions,
  });
});

/**
 * GET /api/prescriptions/patient/:patientId
 * Doctor, Admin, or the Patient themselves: view prescription history for a patient.
 */
const getPatientHistory = asyncHandler(async (req, res) => {
  const { patientId } = req.params;

  if (req.user.role === 'patient' && req.user._id.toString() !== patientId) {
    throw new AppError('Access denied: you can only view your own history', 403);
  }

  const prescriptions = await Prescription.find({ patient: patientId })
    .populate('clinic', 'name code department')
    .populate('doctor', 'name specialization')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: prescriptions.length,
    data: prescriptions,
  });
});

/**
 * GET /api/prescriptions/:id
 * View single prescription with strict ownership check.
 */
const getPrescriptionById = asyncHandler(async (req, res) => {
  const prescription = await Prescription.findById(req.params.id)
    .populate('clinic', 'name code department')
    .populate('doctor', 'name specialization')
    .populate('patient', 'name email phone');

  if (!prescription) {
    throw new AppError('Prescription not found', 404);
  }

  const isPatientOwner =
    req.user.role === 'patient' &&
    prescription.patient._id.toString() === req.user._id.toString();
  const isDoctorOwner =
    req.user.role === 'doctor' &&
    prescription.doctor._id.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';

  if (!isPatientOwner && !isDoctorOwner && !isAdmin) {
    throw new AppError('Access denied: you do not have permission to view this prescription', 403);
  }

  res.status(200).json({
    success: true,
    data: prescription,
  });
});

module.exports = {
  createPrescription,
  getMyPrescriptions,
  getDoctorPrescriptions,
  getPatientHistory,
  getPrescriptionById,
};
