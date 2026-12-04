const clinicConfig = require('../config/clinic');
const Token = require('../models/Token');
const asyncHandler = require('../utils/asyncHandler');

/**
 * GET /api/analytics/summary
 * Doctor or Receptionist: aggregated token counts and average wait/consultation times for the clinic.
 */
const getClinicSummary = asyncHandler(async (req, res) => {
  const matchStage = {};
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
      clinic: {
        name: clinicConfig.name,
        code: clinicConfig.code,
        department: clinicConfig.department,
      },
      totalTokens: timings.totalTokens,
      avgWaitMinutes: Number((timings.avgWaitMinutes || 0).toFixed(2)),
      avgConsultationMinutes: Number((timings.avgConsultationMinutes || 0).toFixed(2)),
      byStatus,
    },
  });
});

/**
 * GET /api/analytics/daily-trends
 * Doctor or Receptionist: daily token volume and status breakdown.
 */
const getDailyTrends = asyncHandler(async (req, res) => {
  const trends = await Token.aggregate([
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
 * Doctor: aggregated token & completion metrics per doctor in the clinic.
 */
const getDoctorWorkload = asyncHandler(async (req, res) => {
  const workload = await Token.aggregate([
    { $match: { doctor: { $ne: null } } },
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
