const jwt = require('jsonwebtoken');
const env = require('../config/env');
const HttpError = require('../utils/httpError');

// Wajib login: membaca header "Authorization: Bearer <token>"
function wajibLogin(req, _res, next) {
  const header = req.headers.authorization || '';
  const [tipe, token] = header.split(' ');
  if (tipe !== 'Bearer' || !token) return next(new HttpError(401, 'Silakan login terlebih dahulu'));
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.user = { id: payload.id, role: payload.role, username: payload.username };
    next();
  } catch {
    next(new HttpError(401, 'Sesi tidak valid atau sudah berakhir'));
  }
}

// Batasi akses berdasarkan role. Contoh: router.get('/', wajibLogin, izinkan('OWNER', 'ADMIN'), ...)
const izinkan =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'Anda tidak punya akses ke fitur ini'));
    }
    next();
  };

module.exports = { wajibLogin, izinkan };
