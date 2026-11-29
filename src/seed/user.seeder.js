const User = require('../models/User'); // Sesuaikan dengan path yang benar
const AppDataSource = require('../configs/ormconfig');
const { hashPassword } = require('../utils/password');
const { matchMemberEmail } = require('../utils/memberEmail');

async function seed() {
  await AppDataSource.initialize();

  const userRepository = AppDataSource.getRepository(User);
  const email = 'admin@example.com';
  if (await userRepository.existsBy({ email: matchMemberEmail(email) })) return;
  if (!process.env.SEED_ADMIN_PASSWORD) {
    throw new Error(
      'Tetapkan SEED_ADMIN_PASSWORD untuk membuat akun admin awal.',
    );
  }

  // Menambahkan beberapa data pengguna contoh
  const users = {
    email,
    nama: 'Admin',
    no_telp: '081234567890',
    password: await hashPassword(process.env.SEED_ADMIN_PASSWORD),
    status: 'active',
    role: 'admin',
    photo: null,
    address: 'Jakarta',
    birthday: new Date('1990-01-01'),
    gender: 'male',
    lastEducation: 'SMA',
    trainingCertificationNumber: '1',
    competencyCertificationNumber: '1',
    qualification: '1',
    validUntil: new Date('2025-01-01'),
    languageSkill: 'English',
  };
  await userRepository.save(users);

  console.log('[seeder] Data pengguna berhasil ditambahkan');
}

seed()
  .catch((error) => {
    console.error('Gagal menyiapkan admin', error.code || error.name);
    if (!process.env.SEED_ADMIN_PASSWORD)
      console.error('SEED_ADMIN_PASSWORD belum diisi.');
    process.exitCode = 1;
  })
  .finally(async () => {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  });
