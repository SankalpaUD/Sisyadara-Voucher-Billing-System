const express = require('express');
const cfg = require('../config/shopConfig');
const { backupTo } = require('../db/database');

const router = express.Router();

router.get('/config', (req, res) => res.json(cfg));

router.post('/backup', async (req, res, next) => {
  try {
    res.json({ path: await backupTo() });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
