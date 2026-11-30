const AppError = require('../utils/AppError');

module.exports =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Please log in to continue', 401));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You are not allowed to do this', 403));
    }
    next();
  };
