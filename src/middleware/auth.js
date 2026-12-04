const User = require('../models/User');
const { verifyAccessToken } = require('../utils/jwt');
const { AppError } = require('./errorHandler');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Authenticate requests using Bearer JWT access token.
 * Attaches sanitized user document to req.user.
 */
const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Provide Bearer token.', 401);
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyAccessToken(token);

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new AppError('User account not found or inactive', 401);
  }

  req.user = user;
  next();
});

/**
 * Role-Based Access Control (RBAC) middleware.
 * Restricts route access to users whose role is in allowedRoles.
 * @param  {...string} allowedRoles
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          403
        )
      );
    }
    return next();
  };
}

module.exports = {
  protect,
  authorize,
};
