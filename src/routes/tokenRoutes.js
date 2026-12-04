const express = require('express');
const {
  bookToken,
  getMyTokens,
  getTokenPosition,
  getClinicQueue,
  callNextToken,
  updateTokenStatus,
  cancelToken,
} = require('../controllers/tokenController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', authorize('patient', 'receptionist', 'admin'), bookToken);
router.get('/my', authorize('patient'), getMyTokens);
router.get('/:id/position', authorize('patient', 'doctor', 'receptionist', 'admin'), getTokenPosition);
router.patch('/:id/cancel', authorize('patient', 'receptionist', 'admin'), cancelToken);

router.get('/clinic/:clinicId/queue', authorize('doctor', 'receptionist', 'admin'), getClinicQueue);
router.post('/clinic/:clinicId/call-next', authorize('doctor', 'receptionist', 'admin'), callNextToken);
router.patch('/:id/status', authorize('doctor', 'receptionist', 'admin'), updateTokenStatus);

module.exports = router;
