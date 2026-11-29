// auth.routes.js
const express = require('express');
const {
  getAll,
  create,
  edit,
  delete: remove,
  save,
  update,
  uploadImage,
} = require('../../controller/admin/post.controller');
const { checkAuth } = require('../../middlewares/auth');
const { checkAuthorization } = require('../../middlewares/authorization');
const { upload, uploadBlog } = require('../../configs/multer');
const router = express.Router();

router.use(checkAuth, checkAuthorization);
router.get('', getAll);
router.get('/create', create);
router.get('/edit/:id', edit);
router.get('/delete/:id', remove);
router.post('/save', upload.single('thumbnail'), save);
router.post('/image', uploadBlog.single('image'), uploadImage);
router.post('/update/:id', upload.single('thumbnail'), update);
module.exports = router;
