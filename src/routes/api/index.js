// auth.routes.js
const express = require('express');
const {
  getProvinces,
  getRegencies,
  getUserByKtp,
  uploadFoto,
} = require('../../controller/admin/users.controller');
const { upload } = require('../../configs/multer');
const { processImage } = require('../../middlewares/image');
const { checkAuth } = require('../../middlewares/auth');
const {
  checkAuthorization,
  checkMemberAccess,
} = require('../../middlewares/authorization');
const router = express.Router();

router.get('/provinces', getProvinces);
router.get('/regencies', getRegencies);
router.post('/user/by-ktp', checkAuth, checkAuthorization, getUserByKtp);
router.post(
  '/cdn/photo/:id',
  checkAuth,
  checkMemberAccess,
  upload.single('photo'),
  processImage,
  uploadFoto,
);

module.exports = router;
