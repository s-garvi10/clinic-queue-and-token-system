const express = require('express');
const {
  getClinicSummary,
  getDailyTrends,
  getDoctorWorkload,
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/clinic/:clinicId/summary', authorize('admin', 'doctor'), getClinicSummary);
router.get('/daily-trends', authorize('admin'), getDailyTrends);
router.get('/doctor-workload', authorize('admin'), getDoctorWorkload);

module.exports = router;
