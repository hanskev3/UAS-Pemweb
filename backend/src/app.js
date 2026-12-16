const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/logs', require('./routes/logs'));
app.use('/api/kasir', require('./routes/kasir'));
app.use('/api/transaksi', require('./routes/transaksi'));
app.use('/api/parkir', require('./routes/parkir'));
// Anggota lain: tambahkan router di sini, contoh:
// app.use('/api/produk', require('./routes/produk'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
