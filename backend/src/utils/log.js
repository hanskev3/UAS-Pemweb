const prisma = require('../config/prisma');

// Catat siapa mengubah apa. Kegagalan log tidak boleh menggagalkan request.
async function catatLog(userId, aksi, entitas, entitasId, detail) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: userId ?? null,
        aksi,
        entitas: entitas ?? null,
        entitasId: entitasId != null ? String(entitasId) : null,
        detail: detail ?? null,
      },
    });
  } catch (err) {
    console.error('Gagal mencatat log:', err.message);
  }
}

module.exports = { catatLog };
