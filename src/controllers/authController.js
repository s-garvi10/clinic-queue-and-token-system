const User = require('../models/User');
const { USER_ROLES } = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const asyncHandler = require('../utils/asyncHandler');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require('../utils/jwt');

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    specialization: user.specialization,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

/**
 * POST /api/auth/register
 * Register patients publicly; staff accounts require a role-specific authorization code.
 */
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role = 'patient',
    phone,
    specialization,
    staffCode,
  } = req.body;

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }
  if (!USER_ROLES.includes(role)) {
    throw new AppError(`Invalid role. Allowed: ${USER_ROLES.join(', ')}`, 400);
  }

  if (role !== 'patient') {
    const expectedCodeByRole = {
      doctor: process.env.DOCTOR_REG_CODE,
      receptionist: process.env.RECEPTIONIST_REG_CODE,
      admin: process.env.ADMIN_REG_CODE,
    };
    const expectedCode = expectedCodeByRole[role];

    if (!expectedCode || staffCode !== expectedCode) {
      throw new AppError(
        `Invalid or missing authorization code for role '${role}'`,
        403
      );
    }
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('Email is already registered', 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
    phone,
    specialization: role === 'doctor' ? specialization : undefined,
  });

  const accessToken = generateAccessToken({ sub: user._id, role: user.role });
  const refreshToken = generateRefreshToken({ sub: user._id, role: user.role });

  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    },
  });
});

/**
 * POST /api/auth/login
 * Authenticate user and issue access & refresh JWT tokens.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (!user.isActive) {
    throw new AppError('Account is deactivated', 403);
  }

  const accessToken = generateAccessToken({ sub: user._id, role: user.role });
  const refreshToken = generateRefreshToken({ sub: user._id, role: user.role });

  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    },
  });
});

/**
 * POST /api/auth/refresh
 * Exchange a valid refresh token for a new access & refresh token pair.
 */
const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    throw new AppError('Refresh token is required', 400);
  }

  const decoded = verifyRefreshToken(refreshToken);
  const user = await User.findById(decoded.sub).select('+refreshToken');
  if (!user || !user.isActive || user.refreshToken !== refreshToken) {
    throw new AppError('Invalid or revoked refresh token', 401);
  }

  const newAccessToken = generateAccessToken({ sub: user._id, role: user.role });
  const newRefreshToken = generateRefreshToken({ sub: user._id, role: user.role });

  user.refreshToken = newRefreshToken;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({
    success: true,
    message: 'Tokens refreshed successfully',
    data: {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    },
  });
});

/**
 * POST /api/auth/logout
 * Invalidate the user's stored refresh token.
 */
const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

/**
 * GET /api/auth/profile
 * Return the authenticated user's profile.
 */
const getProfile = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: sanitizeUser(req.user),
  });
});

/**
 * PUT /api/auth/profile
 * Update the authenticated user's profile fields.
 */
const updateProfile = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'phone', 'specialization'];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const updated = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: sanitizeUser(updated),
  });
});

module.exports = {
  register,
  login,
  refresh,
  logout,
  getProfile,
  updateProfile,
};
