const AppDataSource = require('../configs/ormconfig');
const NewsletterSubscriber = require('../models/NewsletterSubscriber');
const emailPattern =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

exports.subscribe = async (req, res) => {
  const input = req.body?.email;
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';

  if (email.length > 254 || !emailPattern.test(email)) {
    req.flash('newsletterError', 'Masukkan alamat email yang valid.');
  } else {
    try {
      await AppDataSource.getRepository(NewsletterSubscriber)
        .createQueryBuilder()
        .insert()
        .values({ email })
        .orIgnore()
        .execute();
      req.flash(
        'newsletterSuccess',
        'Terima kasih! Alamat email Anda sudah terdaftar untuk newsletter PHPI.',
      );
    } catch (error) {
      console.error(
        'Newsletter subscription failed:',
        error.code || error.name,
      );
      req.flash(
        'newsletterError',
        'Pendaftaran belum tersimpan. Silakan coba lagi.',
      );
    }
  }

  return res.redirect(303, '/#newsletter');
};
