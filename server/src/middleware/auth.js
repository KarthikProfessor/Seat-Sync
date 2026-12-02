const jwt = require('jsonwebtoken');
const config = require('../config');
const AppError = require('../utils/AppError');

function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError(401, 'Authentication required'));
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch {
    return next(new AppError(401, 'Invalid or expired token'));
  }
}

const requireRole = (role) => (req, _res, next) =>
  req.user?.role === role ? next() : next(new AppError(403, 'Forbidden'));

module.exports = { requireAuth, requireRole };
