const express = require('express');
const {
  createPrescription,
  getMyPrescriptions,
  getDoctorPrescriptions,
  getPatientHistory,
  getPrescriptionById,
} = require('../controllers/prescriptionController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', authorize('doctor'), createPrescription);
router.get('/my', authorize('patient'), getMyPrescriptions);
router.get('/doctor', authorize('doctor'), getDoctorPrescriptions);
router.get('/patient/:patientId', authorize('patient', 'doctor', 'admin'), getPatientHistory);
router.get('/:id', authorize('patient', 'doctor', 'admin'), getPrescriptionById);

module.exports = router;
