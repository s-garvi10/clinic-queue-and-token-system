const Clinic = require('../models/Clinic');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');

/**
 * POST /api/clinics
 * Admin-only: Create a new clinic and assign a doctor.
 */
const createClinic = asyncHandler(async (req, res) => {
  const {
    name,
    code,
    department,
    address,
    doctorId,
    maxDailyTokens,
    avgConsultationMinutes,
  } = req.body;

  if (!name || !code || !department || !doctorId) {
    throw new AppError('name, code, department, and doctorId are required', 400);
  }

  const doctor = await User.findById(doctorId);
  if (!doctor || doctor.role !== 'doctor') {
    throw new AppError('Assigned doctorId must belong to an existing doctor user', 400);
  }

  const clinic = await Clinic.create({
    name,
    code,
    department,
    address,
    doctor: doctor._id,
    maxDailyTokens,
    avgConsultationMinutes,
  });

  await clinic.populate('doctor', 'name email specialization');

  res.status(201).json({
    success: true,
    message: 'Clinic created successfully',
    data: clinic,
  });
});

/**
 * GET /api/clinics
 * Public: List active clinics (or all if admin requests ?includeInactive=true).
 */
const listClinics = asyncHandler(async (req, res) => {
  const filter = {};
  if (!(req.query.includeInactive === 'true' && req.user?.role === 'admin')) {
    filter.isActive = true;
  }
  if (req.query.department) {
    filter.department = new RegExp(req.query.department, 'i');
  }

  const clinics = await Clinic.find(filter)
    .populate('doctor', 'name email specialization')
    .sort({ name: 1 });

  res.status(200).json({
    success: true,
    count: clinics.length,
    data: clinics,
  });
});

/**
 * GET /api/clinics/:id
 * Public: Get clinic details by ID.
 */
const getClinic = asyncHandler(async (req, res) => {
  const clinic = await Clinic.findById(req.params.id).populate(
    'doctor',
    'name email specialization'
  );
  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }

  res.status(200).json({
    success: true,
    data: clinic,
  });
});

/**
 * PUT /api/clinics/:id
 * Admin-only: Update clinic details.
 */
const updateClinic = asyncHandler(async (req, res) => {
  const allowedFields = [
    'name',
    'department',
    'address',
    'maxDailyTokens',
    'avgConsultationMinutes',
    'isActive',
  ];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (req.body.doctorId) {
    const doctor = await User.findById(req.body.doctorId);
    if (!doctor || doctor.role !== 'doctor') {
      throw new AppError('Assigned doctorId must belong to an existing doctor user', 400);
    }
    updates.doctor = doctor._id;
  }

  const clinic = await Clinic.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  }).populate('doctor', 'name email specialization');

  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }

  res.status(200).json({
    success: true,
    message: 'Clinic updated successfully',
    data: clinic,
  });
});

/**
 * DELETE /api/clinics/:id
 * Admin-only: Deactivate a clinic.
 */
const deleteClinic = asyncHandler(async (req, res) => {
  const clinic = await Clinic.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );
  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }

  res.status(200).json({
    success: true,
    message: 'Clinic deactivated successfully',
    data: clinic,
  });
});

module.exports = {
  createClinic,
  listClinics,
  getClinic,
  updateClinic,
  deleteClinic,
};
