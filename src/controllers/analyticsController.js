const mongoose = require('mongoose');
const Token = require('../models/Token');
const Clinic = require('../models/Clinic');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');

/**
 * GET /api/analytics/clinic/:clinicId/summary
 * Admin or assigned Doctor: aggregated token counts and average wait/consultation times.
 */
const getClinicSummary = asyncHandler(async (req, res) => {
  const { clinicId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(clinicId)) {
    throw new AppError('Invalid clinicId', 400);
  }

  const clinic = await Clinic.findById(clinicId);
  if (!clinic) {
    throw new AppError('Clinic not found', 404);
  }

  if (
    req.user.role === 'doctor' &&
    clinic.doctor.toString() !== req.user._id.toString()
  ) {
    throw new AppError('Access denied: you are not assigned to this clinic', 403);
  }

  const matchStage = { clinic: new mongoose.Types.ObjectId(clinicId) };
  if (req.query.dateKey) {
    matchStage.dateKey = req.query.dateKey;
  }

  const [statusBreakdown, timingStats] = await Promise.all([
    Token.aggregate([
      { $match: matchStage },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Token.aggregate([
      { $match: matchStage },
      {
        $project: {
          waitMs: {
            $cond: [
              { $and: ['$calledAt', '$bookedAt'] },
              { $subtract: ['$calledAt', '$bookedAt'] },
              null,
            ],
          },
          consultMs: {
            $cond: [
              { $and: ['$completedAt', '$startedAt'] },
              { $subtract: ['$completedAt', '$startedAt'] },
              null,
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalTokens: { $sum: 1 },
          avgWaitMinutes: {
            $avg: {
              $cond: [{ $ne: ['$waitMs', null] }, { $divide: ['$waitMs', 60000] }, null],
            },
          },
          avgConsultationMinutes: {
            $avg: {
              $cond: [
                { $ne: ['$consultMs', null] },
                { $divide: ['$consultMs', 60000] },
                null,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const byStatus = {};
  for (const item of statusBreakdown) {
    byStatus[item._id] = item.count;
  }

  const timings = timingStats[0] || {
    totalTokens: 0,
    avgWaitMinutes: 0,
    avgConsultationMinutes: 0,
  };

  res.status(200).json({
    success: true,
    data: {
      clinic: { id: clinic._id, name: clinic.name, code: clinic.code },
      totalTokens: timings.totalTokens,
      avgWaitMinutes: Number((timings.avgWaitMinutes || 0).toFixed(2)),
      avgConsultationMinutes: Number((timings.avgConsultationMinutes || 0).toFixed(2)),
      byStatus,
    },
  });
});

/**
 * GET /api/analytics/daily-trends
 * Admin-only: daily token volume and status breakdown across clinics.
 */
const getDailyTrends = asyncHandler(async (req, res) => {
  const matchStage = {};
  if (req.query.clinicId) {
    if (!mongoose.Types.ObjectId.isValid(req.query.clinicId)) {
      throw new AppError('Invalid clinicId', 400);
    }
    matchStage.clinic = new mongoose.Types.ObjectId(req.query.clinicId);
  }

  const trends = await Token.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$dateKey',
        total: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        cancelled: {
          $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
        },
        noShow: {
          $sum: { $cond: [{ $eq: ['$status', 'no-show'] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: -1 } },
    { $limit: 30 },
    {
      $project: {
        _id: 0,
        dateKey: '$_id',
        total: 1,
        completed: 1,
        cancelled: 1,
        noShow: 1,
      },
    },
  ]);

  res.status(200).json({
    success: true,
    count: trends.length,
    data: trends,
  });
});

/**
 * GET /api/analytics/doctor-workload
 * Admin-only: aggregated token & completion metrics per doctor.
 */
const getDoctorWorkload = asyncHandler(async (req, res) => {
  const workload = await Token.aggregate([
    {
      $group: {
        _id: '$doctor',
        totalTokens: { $sum: 1 },
        completedTokens: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        waitingTokens: {
          $sum: { $cond: [{ $eq: ['$status', 'waiting'] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'doctorInfo',
      },
    },
    { $unwind: '$doctorInfo' },
    {
      $project: {
        _id: 0,
        doctorId: '$_id',
        name: '$doctorInfo.name',
        specialization: '$doctorInfo.specialization',
        totalTokens: 1,
        completedTokens: 1,
        waitingTokens: 1,
      },
    },
    { $sort: { totalTokens: -1 } },
  ]);

  res.status(200).json({
    success: true,
    count: workload.length,
    data: workload,
  });
});

module.exports = {
  getClinicSummary,
  getDailyTrends,
  getDoctorWorkload,
};
