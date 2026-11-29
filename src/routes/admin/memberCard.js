const express = require('express');
const { checkAuth } = require('../../middlewares/auth');
const { checkAuthorization } = require('../../middlewares/authorization');
const { profileQr } = require('../../utils/qrcode');
const {
  readDesign,
  applyDesign,
  maxBytes,
} = require('../../utils/memberCardDesign');

const router = express.Router();
const designMime = 'application/vnd.hpi.member-card+json';

router.use(checkAuth, checkAuthorization);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function previewUrl(req) {
  return new URL('/profile/' + req.session.user.id, process.env.APP_URL).href;
}

router.get('/', (req, res) => {
  res.render('pages/panel/manage-card-member', {
    layout: 'layouts/dashboard',
    title: 'Manage Card Member',
  });
});

router.get('/design', async (req, res, next) => {
  try {
    res.json({ design: await readDesign(), previewUrl: previewUrl(req) });
  } catch (error) {
    next(error);
  }
});

router.get('/qr', async (req, res, next) => {
  try {
    res.type('png').send(await profileQr(previewUrl(req)));
  } catch (error) {
    next(error);
  }
});

router.post(
  '/design',
  express.json({ type: designMime, limit: maxBytes + 32 }),
  async (req, res, next) => {
    if (!req.is(designMime)) return res.sendStatus(415);
    try {
      res.json({ design: await applyDesign(req.body.design) });
    } catch (error) {
      if (error.status === 400 || error.status === 413)
        return res.status(error.status).json({ message: error.message });
      next(error);
    }
  },
);

router.use((error, req, res, next) => {
  if (error.type === 'entity.too.large')
    return res.status(413).json({ message: 'Ukuran desain terlalu besar.' });
  if (error.type === 'entity.parse.failed')
    return res.status(400).json({ message: 'Desain kartu tidak valid.' });
  next(error);
});

module.exports = router;
