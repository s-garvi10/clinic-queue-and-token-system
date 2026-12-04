const express = require('express');
const {
  getClinicSummary,
  getDailyTrends,
  getDoctorWorkload,
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/summary', authorize('doctor', 'receptionist'), getClinicSummary);
router.get('/daily-trends', authorize('doctor', 'receptionist'), getDailyTrends);
router.get('/doctor-workload', authorize('doctor'), getDoctorWorkload);

module.exports = router;
