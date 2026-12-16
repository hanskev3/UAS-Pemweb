const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/error');


const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/logs', require('./routes/logs'));
app.use('/api/kasir', require('./routes/kasir'));
app.use('/api/transaksi', require('./routes/transaksi'));
app.use('/api/pelanggan', require('./routes/pelanggan'));
app.use('/api/hutang', require('./routes/hutang'));
app.use('/api/shift', require('./routes/shift'));
app.use('/api/kas', require('./routes/kas'));
app.use('/api/parkir', require('./routes/parkir'));
app.use('/api/kategori', require('./routes/kategori'));
app.use('/api/supplier', require('./routes/supplier'));
app.use('/api/produk', require('./routes/produk'));
app.use('/api/stok', require('./routes/stok'));
app.use('/api/paket', require('./routes/paket'));
app.use('/api/promo', require('./routes/promo'));
app.use('/api/laporan', require('./routes/laporan'));
app.use('/api/sync', require('./routes/sync'));
app.use('/api/ai', require('./routes/ai'));
// Anggota lain: tambahkan router di sini, contoh:
// app.use('/api/produk', require('./routes/produk'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
