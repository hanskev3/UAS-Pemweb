function notFound(_req, _res, next) {
  const err = new Error('Endpoint tidak ditemukan');
  err.status = 404;
  next(err);
}

function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ pesan: status >= 500 ? 'Terjadi kesalahan pada server' : err.message });
}

module.exports = { notFound, errorHandler };
