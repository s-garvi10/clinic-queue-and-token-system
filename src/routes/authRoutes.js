const express = require('express');
const {
  register,
  login,
  refresh,
  logout,
  getProfile,
  updateProfile,
  listUsers,
} = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);

router.post('/logout', protect, logout);
router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfile);

router.get('/users', protect, authorize('admin'), listUsers);

module.exports = router;
