const db = require('../configs/ormconfig');
const User = require('../models/User');

exports.checkAuth = async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const current = req.session.user;
  const requiresLogin = () =>
    req.baseUrl === '/api' ? res.sendStatus(401) : res.redirect('/login');
  if (!current) return requiresLogin();
  try {
    const account = await db.getRepository(User).findOne({
      where: { id: current.id },
      select: { id: true, role: true, status: true, sessionVersion: true },
    });
    if (
      !account ||
      account.status === 'suspended' ||
      account.sessionVersion !== (current.sessionVersion ?? 0)
    ) {
      return req.session.regenerate((error) => {
        if (error) return next(error);
        req.flash(
          'errorMessage',
          account?.status === 'suspended'
            ? 'Akun Anda ditangguhkan. Hubungi admin untuk informasi lebih lanjut.'
            : 'Sesi sudah berakhir. Silakan masuk kembali.',
        );
        return requiresLogin();
      });
    }
    current.role = account.role;
    return next();
  } catch (error) {
    console.error('Gagal memeriksa sesi anggota', error.code || error.name);
    return res.sendStatus(503);
  }
};
