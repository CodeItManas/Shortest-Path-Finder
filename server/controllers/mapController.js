/**
 * Map controller handling real road routing via OSRM, 
 * weather forecast via Open-Meteo, and location geocoding.
 * 100% Free & Open-Source — No API keys required.
 */

// WMO Weather interpretation table (Open-Meteo)
const WMO_WEATHER_CODES = {
  0: { condition: 'Clear Sky', icon: '☀️' },
  1: { condition: 'Mainly Clear', icon: '🌤️' },
  2: { condition: 'Partly Cloudy', icon: '⛅' },
  3: { condition: 'Overcast', icon: '☁️' },
  45: { condition: 'Fog', icon: '🌫️' },
  48: { condition: 'Depositing Rime Fog', icon: '🌫️' },
  51: { condition: 'Light Drizzle', icon: '🌦️' },
  53: { condition: 'Moderate Drizzle', icon: '🌦️' },
  55: { condition: 'Dense Drizzle', icon: '🌧️' },
  61: { condition: 'Slight Rain', icon: '🌧️' },
  63: { condition: 'Moderate Rain', icon: '🌧️' },
  65: { condition: 'Heavy Rain', icon: '⛈️' },
  71: { condition: 'Slight Snow', icon: '🌨️' },
  73: { condition: 'Moderate Snow', icon: '🌨️' },
  75: { condition: 'Heavy Snow', icon: '❄️' },
  80: { condition: 'Slight Rain Showers', icon: '🌦️' },
  81: { condition: 'Moderate Rain Showers', icon: '🌧️' },
  82: { condition: 'Violent Rain Showers', icon: '⛈️' },
  95: { condition: 'Thunderstorm', icon: '⚡' },
  96: { condition: 'Thunderstorm with Hail', icon: '⛈️' },
};

/**
 * @route   GET /api/route
 * @desc    Fetch genuine road routing geometry and travel metrics from OSRM
 */
const getRoadRoute = async (req, res) => {
  try {
    const { startLat, startLng, endLat, endLng, viaLat, viaLng, profile } = req.query;

    if (!startLat || !startLng || !endLat || !endLng) {
      return res.status(400).json({
        success: false,
        message: 'startLat, startLng, endLat, and endLng are required query parameters.',
      });
    }

    const sLat = parseFloat(startLat);
    const sLng = parseFloat(startLng);
    const eLat = parseFloat(endLat);
    const eLng = parseFloat(endLng);

    if (isNaN(sLat) || isNaN(sLng) || isNaN(eLat) || isNaN(eLng)) {
      return res.status(400).json({
        success: false,
        message: 'Coordinates must be valid numbers.',
      });
    }

    const routingProfile = profile || 'driving';

    // Build OSRM coordinate list (longitude,latitude format)
    let coordinates = `${sLng},${sLat}`;
    if (viaLat && viaLng) {
      const vLat = parseFloat(viaLat);
      const vLng = parseFloat(viaLng);
      if (!isNaN(vLat) && !isNaN(vLng)) {
        coordinates += `;${vLng},${vLat}`;
      }
    }
    coordinates += `;${eLng},${eLat}`;

    // Request actual road route from public OSRM service
    const osrmUrl = `https://router.project-osrm.org/route/v1/${routingProfile}/${coordinates}?overview=full&geometries=geojson&steps=true&alternatives=true`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const osrmRes = await fetch(osrmUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!osrmRes.ok) {
      return res.status(osrmRes.status).json({
        success: false,
        message: `OSRM server responded with status: ${osrmRes.status}`,
      });
    }

    const osrmData = await osrmRes.json();

    if (osrmData.code !== 'Ok' || !osrmData.routes || osrmData.routes.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No road route found between the selected coordinates.',
      });
    }

    const primaryRoute = osrmData.routes[0];
    const distanceKm = (primaryRoute.distance / 1000).toFixed(2);
    const durationMin = Math.max(1, Math.round(primaryRoute.duration / 60));

    // Return parsed route data with actual GeoJSON road geometry
    return res.json({
      success: true,
      provider: 'OSRM + OpenStreetMap',
      distanceKm: parseFloat(distanceKm),
      durationMin,
      geometry: primaryRoute.geometry, // { type: 'LineString', coordinates: [[lng, lat], ...] }
      steps: primaryRoute.legs ? primaryRoute.legs.flatMap(l => l.steps || []) : [],
      alternatives: osrmData.routes.slice(1).map(alt => ({
        distanceKm: parseFloat((alt.distance / 1000).toFixed(2)),
        durationMin: Math.max(1, Math.round(alt.duration / 60)),
        geometry: alt.geometry,
      })),
    });
  } catch (error) {
    console.error('Error fetching OSRM road route:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve road route from OSRM.',
      error: error.message,
    });
  }
};

/**
 * @route   GET /api/weather
 * @desc    Fetch real weather conditions for route location via Open-Meteo
 */
const getWeather = async (req, res) => {
  try {
    const { latitude, longitude } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: 'latitude and longitude are required query parameters.',
      });
    }

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and longitude must be valid numbers.',
      });
    }

    const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=auto`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const meteoRes = await fetch(meteoUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!meteoRes.ok) {
      return res.status(meteoRes.status).json({
        success: false,
        message: `Open-Meteo returned status ${meteoRes.status}`,
      });
    }

    const meteoData = await meteoRes.json();
    const current = meteoData.current || {};
    const code = current.weather_code !== undefined ? current.weather_code : 0;
    const weatherInfo = WMO_WEATHER_CODES[code] || { condition: 'Clear', icon: '☀️' };

    return res.json({
      success: true,
      provider: 'Open-Meteo (Free & Open)',
      data: {
        temperature: Math.round(current.temperature_2m !== undefined ? current.temperature_2m : 22),
        humidity: current.relative_humidity_2m || 50,
        precipitation: current.precipitation || 0,
        windSpeed: Math.round(current.wind_speed_10m || 10),
        condition: weatherInfo.condition,
        icon: weatherInfo.icon,
      },
    });
  } catch (error) {
    console.error('Error fetching Open-Meteo weather:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve weather from Open-Meteo.',
      error: error.message,
    });
  }
};

/**
 * @route   GET /api/geocode
 * @desc    Search cities and locations worldwide via Open-Meteo Geocoding
 */
const searchLocations = async (req, res) => {
  try {
    const query = req.query.name || req.query.q;

    if (!query || query.trim().length === 0) {
      return res.json({ success: true, results: [] });
    }

    const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=en&format=json`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const geoRes = await fetch(geocodeUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!geoRes.ok) {
      return res.status(geoRes.status).json({
        success: false,
        message: `Geocoding service returned status ${geoRes.status}`,
      });
    }

    const geoData = await geoRes.json();
    const results = (geoData.results || []).map(item => ({
      id: item.id,
      name: item.name,
      country: item.country || '',
      admin1: item.admin1 || '',
      lat: item.latitude,
      lng: item.longitude,
      displayName: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
    }));

    return res.json({ success: true, results });
  } catch (error) {
    console.error('Error in searchLocations:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to geocode location query.',
      error: error.message,
    });
  }
};

module.exports = {
  getRoadRoute,
  getWeather,
  searchLocations,
};
