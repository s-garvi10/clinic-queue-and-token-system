const clinicConfig = require('../config/clinic');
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

/**
 * POST /api/tokens
 * Book a queue token for the clinic (Patient books for self; Receptionist can pass patientId).
 */
const bookToken = asyncHandler(async (req, res) => {
  const { priority = 'normal', reason, dateKey: reqDateKey, patientId } = req.body;

  let targetPatientId = req.user._id;
  if (req.user.role === 'receptionist' && patientId) {
    const patient = await User.findById(patientId);
    if (!patient || patient.role !== 'patient') {
      throw new AppError('Specified patientId does not belong to a valid patient', 400);
    }
    targetPatientId = patient._id;
  }

  const dateKey = getDateKey(reqDateKey);

  // Prevent duplicate active token for the same patient on the same day
  const existingActive = await Token.findOne({
    patient: targetPatientId,
    dateKey,
    status: { $in: ACTIVE_STATUSES },
  });
  if (existingActive) {
    throw new AppError(
      `Patient already has an active token (#${existingActive.tokenNumber}) for today`,
      409
    );
  }

  // Enforce daily token capacity
  const nonCancelledCount = await Token.countDocuments({
    dateKey,
    status: { $ne: 'cancelled' },
  });
  if (nonCancelledCount >= clinicConfig.maxDailyTokens) {
    throw new AppError('Daily token capacity reached for the clinic', 409);
  }

  const tokenNumber = await Counter.getNextSequence(dateKey);

  const token = await Token.create({
    patient: targetPatientId,
    tokenNumber,
    dateKey,
    priority,
    reason,
  });

  await token.populate('patient', 'name email phone');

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
      dateKey: token.dateKey,
      status: 'waiting',
      ...priorityFilter,
    });
  }

  const estimatedWaitMinutes =
    token.status === 'waiting'
      ? aheadCount * clinicConfig.avgConsultationMinutes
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
 * GET /api/tokens/queue
 * Doctor or Receptionist: view active queue for the clinic.
 */
const getQueue = asyncHandler(async (req, res) => {
  const dateKey = getDateKey(req.query.dateKey);
  const queue = await Token.find({
    dateKey,
    status: { $in: ACTIVE_STATUSES },
  })
    .populate('patient', 'name phone')
    .populate('doctor', 'name specialization')
    .sort({ priority: -1, tokenNumber: 1 });

  res.status(200).json({
    success: true,
    clinic: clinicConfig.name,
    dateKey,
    count: queue.length,
    data: queue,
  });
});

/**
 * POST /api/tokens/call-next
 * Doctor or Receptionist: call the next waiting patient in queue.
 */
const callNextToken = asyncHandler(async (req, res) => {
  const dateKey = getDateKey(req.body?.dateKey || req.query.dateKey);

  const updateSet = {
    status: 'called',
    calledAt: new Date(),
  };
  if (req.user.role === 'doctor') {
    updateSet.doctor = req.user._id;
  }

  const nextToken = await Token.findOneAndUpdate(
    {
      dateKey,
      status: 'waiting',
    },
    { $set: updateSet },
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
 * Doctor or Receptionist: transition token status.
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
    token.doctor &&
    token.doctor.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: token is assigned to another doctor', 403);
  }

  const allowedNext = VALID_TRANSITIONS[token.status] || [];
  if (!allowedNext.includes(status)) {
    throw new AppError(
      `Invalid status transition from '${token.status}' to '${status}'`,
      400
    );
  }

  token.status = status;
  if (req.user.role === 'doctor' && !token.doctor) {
    token.doctor = req.user._id;
  }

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
 * Patient (owner) or Receptionist: cancel a waiting or called token.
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
  getQueue,
  callNextToken,
  updateTokenStatus,
  cancelToken,
};
