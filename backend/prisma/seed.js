const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const akun = [
    { nama: 'Pemilik Toko', username: 'owner', password: 'owner123', role: 'OWNER' },
    { nama: 'Admin', username: 'admin', password: 'admin123', role: 'ADMIN' },
    { nama: 'Kasir 1', username: 'kasir', password: 'kasir123', role: 'KASIR' },
  ];
  for (const { password, ...a } of akun) {
    await prisma.user.upsert({
      where: { username: a.username },
      update: {},
      create: { ...a, passwordHash: await bcrypt.hash(password, 10) },
    });
  }
  await prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: {} });

  const kategori = ['Minuman', 'Makanan', 'Kebutuhan Rumah'];
  for (const nama of kategori) {
    await prisma.kategori.upsert({ where: { nama }, update: {}, create: { nama } });
  }
  console.log('Seed selesai. Akun: owner/owner123, admin/admin123, kasir/kasir123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
