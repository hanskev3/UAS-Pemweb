const HttpError = require('../utils/httpError');

// Validasi req.body dengan skema zod
module.exports = (schema) => (req, _res, next) => {
  const hasil = schema.safeParse(req.body);
  if (!hasil.success) {
    const pesan = hasil.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return next(new HttpError(400, pesan));
  }
  req.body = hasil.data;
  next();
};
