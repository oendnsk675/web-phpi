const AppDataSource = require('../../configs/ormconfig');
const User = require('../../models/User');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { matchMemberEmail } = require('../../utils/memberEmail');
const { getWhatsAppNumber } = require('../../utils/commons');
const {
  memberContactError,
  invalidPhoneMessage,
} = require('../../utils/memberContact');

exports.register = async (req, res) => {
  res.render('pages/register', {
    title: 'Register',
  });
};

exports.doRegister = async (req, res) => {
  try {
    const { nama, email, no_telp, password } = req.body;
    if (
      ![nama, email, no_telp].every(
        (value) => typeof value === 'string' && value.trim(),
      ) ||
      typeof password !== 'string' ||
      !password.length
    ) {
      req.flash(
        'errorMessage',
        'Lengkapi nama, email, nomor telepon, dan kata sandi.',
      );
      return res.redirect('/register');
    }
    if (!getWhatsAppNumber(no_telp)) {
      req.flash('errorMessage', invalidPhoneMessage);
      return res.redirect('/register');
    }
    const userRepository = AppDataSource.getRepository(User);
    await userRepository.save({
      nama: nama.trim(),
      email: email.trim(),
      no_telp: no_telp.trim(),
      password: await hashPassword(password),
      role: 'user',
      status: 'inactive',
    });

    req.flash('successMessage', 'User berhasil registerasi');
    res.redirect('/login');
  } catch (error) {
    const message = memberContactError(error);
    if (message) {
      req.flash('errorMessage', message);
      return res.redirect('/register');
    }
    console.error('Gagal mendaftarkan akun', error.code || error.name);
    req.flash('errorMessage', 'Terjadi kesalahan');

    res.redirect('/register');
  }
};

exports.login = async (req, res) => {
  res.render('pages/login', {
    title: 'Login',
  });
};

exports.doLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      !password.length
    ) {
      req.flash('errorMessage', 'Isi email dan kata sandi.');
      return res.redirect('/login');
    }
    const userRepository = AppDataSource.getRepository(User);
    const matches = await userRepository.find({
      select: {
        id: true,
        nama: true,
        nip: true,
        role: true,
        status: true,
        sessionVersion: true,
        photo: true,
        password: true,
      },
      where: { email: matchMemberEmail(email) },
      take: 2,
    });

    if (matches.length > 1) {
      req.flash(
        'errorMessage',
        'Email ini masih digunakan beberapa akun. Hubungi admin.',
      );
      return res.redirect('/login');
    }
    const [user] = matches;
    if (!user) {
      req.flash('errorMessage', 'User tidak ditemukan');
      return res.redirect('/login');
    }

    if (!(await verifyPassword(password, user.password))) {
      req.flash('errorMessage', 'Password salah');
      return res.redirect('/login');
    }

    if (user.status === 'suspended') {
      req.flash(
        'errorMessage',
        'Akun Anda ditangguhkan. Hubungi admin untuk informasi lebih lanjut.',
      );
      return res.redirect('/login');
    }

    req.session.user = {
      id: user.id,
      nama: user.nama,
      nip: user.nip,
      role: user.role,
      sessionVersion: user.sessionVersion,
      photo: user.photo ? `/uploads/photos/${user.photo}` : null,
    };

    req.flash('successMessage', 'User berhasil login');
    if (user.role == 'admin') {
      res.redirect('/panel/dashboard');
    } else {
      res.redirect('/panel/profile');
    }
  } catch (error) {
    console.error('Gagal masuk', error.code || error.name);
    req.flash('errorMessage', 'Terjadi kesalahan');

    res.redirect('/login');
  }
};
