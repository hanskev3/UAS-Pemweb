require('dotenv').config();

const env = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};

if (!env.jwtSecret) {
  throw new Error('JWT_SECRET belum diisi di file .env');
}

module.exports = env;
