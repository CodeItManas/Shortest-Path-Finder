const express = require('express');
const router = express.Router();
const { handleOsmRoute } = require('../controllers/osmController');

router.post('/route', handleOsmRoute);

module.exports = router;
