// auth.routes.js
const express = require('express');
const { getAll } = require('../controller/home.controller');
const { subscribe } = require('../controller/newsletter.controller');
const router = express.Router();

router.get('/', getAll);
router.post('/newsletter/subscribe', subscribe);

module.exports = router;
