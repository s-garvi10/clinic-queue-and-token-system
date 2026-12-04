const express = require('express');
const {
  bookToken,
  getMyTokens,
  getTokenPosition,
  getQueue,
  callNextToken,
  updateTokenStatus,
  cancelToken,
} = require('../controllers/tokenController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', authorize('patient', 'receptionist'), bookToken);
router.get('/my', authorize('patient'), getMyTokens);
router.get('/queue', authorize('doctor', 'receptionist'), getQueue);
router.post('/call-next', authorize('doctor', 'receptionist'), callNextToken);
router.get('/:id/position', authorize('patient', 'doctor', 'receptionist'), getTokenPosition);
router.patch('/:id/cancel', authorize('patient', 'receptionist'), cancelToken);
router.patch('/:id/status', authorize('doctor', 'receptionist'), updateTokenStatus);

module.exports = router;
