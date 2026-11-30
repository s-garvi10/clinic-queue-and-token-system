const jwt = require('jsonwebtoken');
const { jwt: cfg } = require('../config/env');

const signAccessToken = (user) =>
  jwt.sign({ id: String(user._id), role: user.role }, cfg.accessSecret, {
    expiresIn: cfg.accessExpires,
  });

const signRefreshToken = (user) =>
  jwt.sign({ id: String(user._id) }, cfg.refreshSecret, {
    expiresIn: cfg.refreshExpires,
  });

const verifyAccessToken = (token) => jwt.verify(token, cfg.accessSecret);
const verifyRefreshToken = (token) => jwt.verify(token, cfg.refreshSecret);

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
