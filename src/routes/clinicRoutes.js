const express = require('express');
const {
  createClinic,
  listClinics,
  getClinic,
  updateClinic,
  deleteClinic,
} = require('../controllers/clinicController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', listClinics);
router.get('/:id', getClinic);

router.post('/', protect, authorize('admin'), createClinic);
router.put('/:id', protect, authorize('admin'), updateClinic);
router.delete('/:id', protect, authorize('admin'), deleteClinic);

module.exports = router;
