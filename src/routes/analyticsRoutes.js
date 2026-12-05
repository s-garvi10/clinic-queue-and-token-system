const express = require('express');
const {
  getClinicSummary,
  getDailyTrends,
  getDoctorWorkload,
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/summary', authorize('doctor', 'receptionist', 'admin'), getClinicSummary);
router.get('/daily-trends', authorize('doctor', 'receptionist', 'admin'), getDailyTrends);
router.get('/doctor-workload', authorize('doctor', 'admin'), getDoctorWorkload);

module.exports = router;
