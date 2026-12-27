const express = require('express');
const router = express.Router();
const {
  getRoadRoute,
  getWeather,
  searchLocations,
} = require('../controllers/mapController');

router.get('/route', getRoadRoute);
router.get('/weather', getWeather);
router.get('/geocode', searchLocations);

module.exports = router;
