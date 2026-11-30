const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/generateTokens');

module.exports = (req, res, next) => {
  const header = req.headers.authorization || '';

  if (!header.startsWith('Bearer ')) {
    return next(new AppError('Please log in to continue', 401));
  }

  try {
    const payload = verifyAccessToken(header.split(' ')[1]);
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch (err) {
    next(err);
  }
};
