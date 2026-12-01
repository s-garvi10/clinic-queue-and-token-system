const Token = require('../models/Token');
const User = require('../models/User');
const Clinic = require('../models/Clinic');
const Counter = require('../models/Counter');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { assertTransition } = require('../utils/statusTransitions');
const { todayIn, isOpenNow, isRealDate } = require('../utils/clinicTime');

const ACTIVE = ['waiting', 'in_consultation'];

const name = (ref) => (ref && ref.name ? ref.name : ref);

// Compact shape used by the queue and call-next responses.
const brief = (t) => ({
  id: String(t._id),
  number: t.number,
  patient: name(t.patient),
  status: t.status,
});

// Load a token that must belong to the logged-in doctor.
const ownTokenOfDoctor = async (id, doctorId) => {
  const token = await Token.findById(id);
  if (!token) throw new AppError('Token not found', 404);
  if (String(token.doctor) !== doctorId) {
    throw new AppError('This token is not in your queue', 403);
  }
  return token;
};

// ---------- booking ----------

exports.bookToken = catchAsync(async (req, res) => {
  const { doctorId, reason } = req.body;
  const clinic = await Clinic.getSingleton();
  const today = todayIn(clinic.timezone);
  const date = req.body.date || today;

  if (!isRealDate(date)) throw new AppError('date is not a real calendar date', 400);
  if (date < today) throw new AppError('Cannot book a token for a past date', 400);
  if (!isOpenNow(clinic)) {
    throw new AppError(
      `Booking is only open between ${clinic.openTime} and ${clinic.closeTime}`,
      400
    );
  }

  // Patients book for themselves, receptionists book on behalf of a walk-in.
  let patientId;
  if (req.user.role === 'patient') {
    if (req.body.patientId && req.body.patientId !== req.user.id) {
      throw new AppError('You can only book a token for yourself', 403);
    }
    patientId = req.user.id;
  } else {
    if (!req.body.patientId) throw new AppError('patientId is required', 400);
    patientId = req.body.patientId;
  }

  const [doctor, patient] = await Promise.all([
    User.findOne({ _id: doctorId, role: 'doctor' }),
    User.findOne({ _id: patientId, role: 'patient' }),
  ]);
  if (!doctor) throw new AppError('Doctor not found', 404);
  if (!patient) throw new AppError('Patient not found', 404);

  // Friendly early answer. The partial unique index is what really guarantees
  // it when two requests arrive together.
  const already = await Token.exists({ patient: patientId, date, status: { $in: ACTIVE } });
  if (already) throw new AppError('You already have an active token for this day', 409);

  // Atomic increment: concurrent bookings can never get the same number,
  // and a new date has a new counter key so it starts from 1.
  const counter = await Counter.findOneAndUpdate(
    { _id: `${doctorId}_${date}` },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );

  const token = await Token.create({
    number: counter.seq,
    doctor: doctorId,
    patient: patientId,
    bookedBy: req.user.id,
    date,
    reason,
  });

  res.status(201).json({ success: true, message: 'Token booked', data: { token } });
});

exports.myTokens = catchAsync(async (req, res) => {
  const tokens = await Token.find({ patient: req.user.id })
    .sort({ createdAt: -1 })
    .populate('doctor', 'name specialization');
  res.json({ success: true, message: 'Tokens fetched', data: { tokens } });
});

// ---------- queue ----------

exports.getPosition = catchAsync(async (req, res) => {
  const token = await Token.findById(req.params.id);
  if (!token) throw new AppError('Token not found', 404);
  if (String(token.patient) !== req.user.id) {
    throw new AppError('This is not your token', 403);
  }

  let patientsAhead = 0;
  let estimatedWaitMinutes = 0;

  if (token.status === 'waiting') {
    const [waitingBefore, inside] = await Promise.all([
      Token.countDocuments({
        doctor: token.doctor,
        date: token.date,
        status: 'waiting',
        number: { $lt: token.number },
      }),
      Token.countDocuments({ doctor: token.doctor, date: token.date, status: 'in_consultation' }),
    ]);
    const clinic = await Clinic.getSingleton();
    patientsAhead = waitingBefore + inside;
    estimatedWaitMinutes = patientsAhead * clinic.avgConsultMinutes;
  }

  res.json({
    success: true,
    message: 'Queue position fetched',
    data: { tokenNumber: token.number, status: token.status, patientsAhead, estimatedWaitMinutes },
  });
});

exports.getQueue = catchAsync(async (req, res) => {
  const clinic = await Clinic.getSingleton();

  // A doctor always sees their own queue. A receptionist must say which doctor.
  const doctorId = req.user.role === 'doctor' ? req.user.id : req.query.doctor;
  if (!doctorId) throw new AppError('doctor query parameter is required', 400);

  const date = req.query.date || todayIn(clinic.timezone);
  if (!isRealDate(date)) throw new AppError('date must be a real date as YYYY-MM-DD', 400);

  const tokens = await Token.find({ doctor: doctorId, date, status: { $in: ACTIVE } })
    .sort({ number: 1 })
    .populate('patient', 'name');

  res.json({ success: true, message: 'Queue fetched', data: { queue: tokens.map(brief) } });
});

// ---------- status changes ----------

exports.callNext = catchAsync(async (req, res) => {
  const clinic = await Clinic.getSingleton();
  const date = todayIn(clinic.timezone);
  const doctor = req.user.id;

  const busy = await Token.exists({ doctor, date, status: 'in_consultation' });
  if (busy) {
    throw new AppError('Complete the current consultation before calling the next patient', 400);
  }

  let token;
  try {
    // One atomic step: pick the lowest waiting number and flip it.
    token = await Token.findOneAndUpdate(
      { doctor, date, status: 'waiting' },
      { status: 'in_consultation', calledAt: new Date() },
      { sort: { number: 1 }, new: true }
    ).populate('patient', 'name');
  } catch (err) {
    // The one-in-consultation index fired: a parallel call-next got there first.
    if (err.code === 11000) {
      throw new AppError('Complete the current consultation before calling the next patient', 400);
    }
    throw err;
  }

  if (!token) throw new AppError('No patients are waiting', 404);

  res.json({ success: true, message: 'Next patient called', data: { token: brief(token) } });
});

exports.completeToken = catchAsync(async (req, res) => {
  const token = await ownTokenOfDoctor(req.params.id, req.user.id);
  assertTransition(token.status, 'completed');

  token.status = 'completed';
  token.completedAt = new Date();
  await token.save();

  res.json({ success: true, message: 'Consultation completed', data: { token } });
});

exports.skipToken = catchAsync(async (req, res) => {
  const token =
    req.user.role === 'doctor'
      ? await ownTokenOfDoctor(req.params.id, req.user.id)
      : await Token.findById(req.params.id);
  if (!token) throw new AppError('Token not found', 404);

  assertTransition(token.status, 'skipped');
  token.status = 'skipped';
  await token.save();

  res.json({ success: true, message: 'Token skipped', data: { token } });
});

exports.cancelToken = catchAsync(async (req, res) => {
  const token = await Token.findById(req.params.id);
  if (!token) throw new AppError('Token not found', 404);

  if (req.user.role === 'patient' && String(token.patient) !== req.user.id) {
    throw new AppError('This is not your token', 403);
  }

  assertTransition(token.status, 'cancelled');
  token.status = 'cancelled';
  await token.save();

  res.json({ success: true, message: 'Token cancelled', data: { token } });
});
