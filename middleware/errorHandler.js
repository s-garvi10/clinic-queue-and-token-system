const AppError = require('../utils/AppError');
const { nodeEnv } = require('../config/env');

const duplicateMessage = (keys) => {
  if (keys.includes('email')) return 'This email is already registered';
  if (keys.includes('patient') && keys.includes('date')) {
    return 'You already have an active token for this day';
  }
  if (keys.includes('doctor') && keys.includes('number')) {
    return 'That token number was just taken, please try again';
  }
  if (keys.includes('token')) return 'A prescription already exists for this token';
  return `Duplicate value for: ${keys.join(', ')}`;
};

const notFound = (req, res, next) => {
  next(new AppError(`Cannot ${req.method} ${req.originalUrl}`, 404));
};

const translate = (err) => {
  if (err instanceof AppError) return err;

  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => e.message);
    return new AppError('Validation failed', 400, details);
  }
  if (err.name === 'CastError') {
    return new AppError(`Invalid value for ${err.path}`, 400);
  }
  if (err.code === 11000) {
    return new AppError(duplicateMessage(Object.keys(err.keyPattern || {})), 409);
  }
  if (err.name === 'TokenExpiredError') return new AppError('Session expired, please log in again', 401);
  if (err.name === 'JsonWebTokenError') return new AppError('Invalid token', 401);
  if (err.type === 'entity.parse.failed') return new AppError('Request body is not valid JSON', 400);

  return null;
};

const errorHandler = (err, req, res, next) => {
  const known = translate(err);
  const error = known || new AppError('Something went wrong', 500);

  if (!known) console.error(err);

  const body = { success: false, message: error.message };
  if (error.details) body.errors = error.details;
  if (!known && nodeEnv === 'development') body.stack = err.stack;

  res.status(error.statusCode).json(body);
};

module.exports = { notFound, errorHandler };
