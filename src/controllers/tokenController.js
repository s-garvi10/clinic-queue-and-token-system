const Clinic = require('../models/Clinic');
const Counter = require('../models/Counter');
const Token = require('../models/Token');
const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');

const ACTIVE_STATUSES = ['waiting', 'called', 'in-consultation'];

const VALID_TRANSITIONS = {
  waiting: ['called', 'cancelled'],
  called: ['in-consultation', 'no-show', 'cancelled'],
  'in-consultation': ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  'no-show': [],
};

function getDateKey(inputDate) {
  if (inputDate) return inputDate;
  return new Date().toISOString().slice(0, 10);
}

function assertClinicAccess(clinic, user) {
  if (user.role === 'doctor' && clinic.doctor.toString() !== user._id.toString()) {
    throw new AppError('Access denied: you are not assigned to this clinic', 403);
  }
}

/**
 * POST /api/tokens
 * Book a queue token for a clinic (Patient books for self; Receptionist/Admin can book for any patientId).
 */
const bookToken = asyncHandler(async (req, res) => {
  const { clinicId, priority = 'normal', reason, dateKey: reqDateKey, patientId } = req.body;
  if (!clinicId) {
    throw new AppError('clinicId is required', 400);
  }

  const clinic = await Clinic.findById(clinicId);
  if (!clinic || !clinic.isActive) {
    throw new AppError('Clinic not found or inactive', 404);
  }

  let targetPatientId = req.user._id;
  if (['receptionist', 'admin'].includes(req.user.role) && patientId) {
    const patient = await User.findById(patientId);
    if (!patient || patient.role !== 'patient') {
      throw new AppError('Specified patientId does not belong to a valid patient', 400);
    }
    targetPatientId = patient._id;
  }

  const dateKey = getDateKey(reqDateKey);

  // Prevent duplicate active token for the same patient in the same clinic on the same day
  const existingActive = await Token.findOne({
    clinic: clinic._id,
    patient: targetPatientId,
    dateKey,
    status: { $in: ACTIVE_STATUSES },
  });
  if (existingActive) {
    throw new AppError(
      `Patient already has an active token (#${existingActive.tokenNumber}) for this clinic today`,
      409
    );
  }

  // Enforce daily token capacity
  const nonCancelledCount = await Token.countDocuments({
    clinic: clinic._id,
    dateKey,
    status: { $ne: 'cancelled' },
  });
  if (nonCancelledCount >= clinic.maxDailyTokens) {
    throw new AppError('Daily token capacity reached for this clinic', 409);
  }

  const tokenNumber = await Counter.getNextSequence(`${clinic._id}:${dateKey}`);

  const token = await Token.create({
    clinic: clinic._id,
    patient: targetPatientId,
    doctor: clinic.doctor,
    tokenNumber,
    dateKey,
    priority,
    reason,
  });

  await token.populate([
    { path: 'clinic', select: 'name code department avgConsultationMinutes' },
    { path: 'patient', select: 'name email phone' },
    { path: 'doctor', select: 'name specialization' },
  ]);

  res.status(201).json({
    success: true,
    message: 'Token booked successfully',
    data: token,
  });
});

/**
 * GET /api/tokens/my
 * Patient: list own tokens.
 */
const getMyTokens = asyncHandler(async (req, res) => {
  const tokens = await Token.find({ patient: req.user._id })
    .populate('clinic', 'name code department avgConsultationMinutes')
    .populate('doctor', 'name specialization')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: tokens.length,
    data: tokens,
  });
});

/**
 * GET /api/tokens/:id/position
 * Get live queue position and estimated wait time for a token.
 */
const getTokenPosition = asyncHandler(async (req, res) => {
  const token = await Token.findById(req.params.id).populate(
    'clinic',
    'name code avgConsultationMinutes doctor'
  );
  if (!token) {
    throw new AppError('Token not found', 404);
  }

  if (
    req.user.role === 'patient' &&
    token.patient.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: you do not own this token', 403);
  }
  if (
    req.user.role === 'doctor' &&
    token.doctor.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: token belongs to another doctor', 403);
  }

  let aheadCount = 0;
  if (token.status === 'waiting') {
    const priorityFilter =
      token.priority === 'urgent'
        ? { priority: 'urgent', tokenNumber: { $lt: token.tokenNumber } }
        : {
            $or: [
              { priority: 'urgent' },
              { priority: 'normal', tokenNumber: { $lt: token.tokenNumber } },
            ],
          };

    aheadCount = await Token.countDocuments({
      clinic: token.clinic._id,
      dateKey: token.dateKey,
      status: 'waiting',
      ...priorityFilter,
    });
  }

  const estimatedWaitMinutes =
    token.status === 'waiting'
      ? aheadCount * (token.clinic.avgConsultationMinutes || 10)
      : 0;

  res.status(200).json({
    success: true,
    data: {
      tokenId: token._id,
      tokenNumber: token.tokenNumber,
      status: token.status,
      priority: token.priority,
      dateKey: token.dateKey,
      patientsAhead: aheadCount,
      positionInQueue: token.status === 'waiting' ? aheadCount + 1 : 0,
      estimatedWaitMinutes,
    },
  });
});

/**
 * GET /api/tokens/clinic/:clinicId/queue
 * Doctor (assigned), Receptionist, Admin: view active queue for a clinic.
 */
const getClinicQueue = asyncHandler(async (req, res) => {
  const clinic = await Clinic.findById(req.params.clinicId);
  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }
  assertClinicAccess(clinic, req.user);

  const dateKey = getDateKey(req.query.dateKey);
  const queue = await Token.find({
    clinic: clinic._id,
    dateKey,
    status: { $in: ACTIVE_STATUSES },
  })
    .populate('patient', 'name phone')
    .sort({ priority: -1, tokenNumber: 1 });

  res.status(200).json({
    success: true,
    clinic: { id: clinic._id, name: clinic.name, code: clinic.code },
    dateKey,
    count: queue.length,
    data: queue,
  });
});

/**
 * POST /api/tokens/clinic/:clinicId/call-next
 * Doctor (assigned), Receptionist, Admin: call the next waiting patient in queue.
 */
const callNextToken = asyncHandler(async (req, res) => {
  const clinic = await Clinic.findById(req.params.clinicId);
  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }
  assertClinicAccess(clinic, req.user);

  const dateKey = getDateKey(req.body?.dateKey || req.query.dateKey);

  const nextToken = await Token.findOneAndUpdate(
    {
      clinic: clinic._id,
      dateKey,
      status: 'waiting',
    },
    {
      $set: {
        status: 'called',
        calledAt: new Date(),
      },
    },
    {
      sort: { priority: -1, tokenNumber: 1 },
      new: true,
    }
  ).populate('patient', 'name phone');

  if (!nextToken) {
    throw new AppError('No waiting tokens in the queue', 404);
  }

  res.status(200).json({
    success: true,
    message: `Called token #${nextToken.tokenNumber}`,
    data: nextToken,
  });
});

/**
 * PATCH /api/tokens/:id/status
 * Doctor (assigned), Receptionist, Admin: transition token status.
 */
const updateTokenStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) {
    throw new AppError('status is required', 400);
  }

  const token = await Token.findById(req.params.id);
  if (!token) {
    throw new AppError('Token not found', 404);
  }

  if (
    req.user.role === 'doctor' &&
    token.doctor.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: token belongs to another doctor', 403);
  }

  const allowedNext = VALID_TRANSITIONS[token.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      `Invalid status transition from '${token.status}' to '${status}'`,
      400
    );
  }

  token.status = status;
  const now = new Date();
  if (status === 'called') token.calledAt = now;
  if (status === 'in-consultation') token.startedAt = now;
  if (status === 'completed') token.completedAt = now;
  if (status === 'cancelled') token.cancelledAt = now;

  await token.save();

  res.status(200).json({
    success: true,
    message: `Token #${token.tokenNumber} updated to '${status}'`,
    data: token,
  });
});

/**
 * PATCH /api/tokens/:id/cancel
 * Patient (owner), Receptionist, Admin: cancel a waiting or called token.
 */
const cancelToken = asyncHandler(async (req, res) => {
  const token = await Token.findById(req.params.id);
  if (!token) {
    throw new AppError('Token not found', 404);
  }

  if (
    req.user.role === 'patient' &&
    token.patient.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: you do not own this token', 403);
  }

  if (!['waiting', 'called'].includes(token.status)) {
    throw new AppError(
      `Cannot cancel token with status '${token.status}'`,
      400
    );
  }

  token.status = 'cancelled';
  token.cancelledAt = new Date();
  await token.save();

  res.status(200).json({
    success: true,
    message: `Token #${token.tokenNumber} cancelled`,
    data: token,
  });
});

module.exports = {
  bookToken,
  getMyTokens,
  getTokenPosition,
  getClinicQueue,
  callNextToken,
  updateTokenStatus,
  cancelToken,
};
