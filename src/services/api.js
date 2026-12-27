const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

/**
 * Fetch genuine road route geometry and metrics from OSRM via backend.
 */
export async function fetchRoadRoute(startLat, startLng, endLat, endLng, viaLat = null, viaLng = null, profile = 'driving') {
  try {
    let url = `${API_BASE_URL}/route?startLat=${startLat}&startLng=${startLng}&endLat=${endLat}&endLng=${endLng}&profile=${profile}`;
    if (viaLat !== null && viaLng !== null) {
      url += `&viaLat=${viaLat}&viaLng=${viaLng}`;
    }

    const res = await fetch(url);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Route calculation failed with status: ${res.status}`);
    }
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('Error in fetchRoadRoute:', err);
    return {
      success: false,
      message: err.message || 'Failed to connect to route service.',
    };
  }
}

/**
 * Calculate route on real OSM road graph using genuine BFS, DFS, Dijkstra, or A*.
 * Supports 'compare' mode to run all 4 simultaneously on the exact same road graph.
 */
export async function calculateOsmRoute(params) {
  try {
    const res = await fetch(`${API_BASE_URL}/osm/route`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || `OSM Route service error (${res.status})`);
    }
    return data;
  } catch (err) {
    console.error('Error in calculateOsmRoute:', err);
    return {
      success: false,
      message: err.message || 'Failed to calculate OSM road route.',
    };
  }
}

/**
 * Fetch real weather conditions for coordinates from Open-Meteo via backend.
 */
export async function fetchWeather(lat, lng) {
  try {
    const res = await fetch(`${API_BASE_URL}/weather?latitude=${lat}&longitude=${lng}`);
    if (!res.ok) {
      throw new Error(`Weather service returned ${res.status}`);
    }
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('Weather service error:', err.message);
    return {
      success: false,
      message: err.message,
    };
  }
}

/**
 * Search global cities/locations via Open-Meteo Geocoding via backend.
 */
export async function searchLocations(query) {
  try {
    if (!query || !query.trim()) return { success: true, results: [] };
    const res = await fetch(`${API_BASE_URL}/geocode?q=${encodeURIComponent(query.trim())}`);
    if (!res.ok) {
      throw new Error(`Geocoding failed with status ${res.status}`);
    }
    const data = await res.json();
    return data;
  } catch (err) {
    console.warn('Geocoding error:', err.message);
    return { success: false, results: [] };
  }
}

/**
 * Fetch all saved pathfinding sessions from the backend.
 */
export async function getSessions() {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions`);
    if (!res.ok) {
      throw new Error(`Server returned ${res.status}: ${res.statusText}`);
    }
    const data = await res.json();
    return { success: true, data: data.data || [] };
  } catch (err) {
    console.warn('Backend unavailable, reading from local fallback storage:', err.message);
    const local = localStorage.getItem('pathfinder_sessions');
    const items = local ? JSON.parse(local) : [];
    return { success: true, data: items, fallback: true, warning: err.message };
  }
}

/**
 * Save a new pathfinding session to the backend.
 */
export async function saveSession(sessionData) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sessionData),
    });

    if (!res.ok) {
      throw new Error(`Server returned ${res.status}: ${res.statusText}`);
    }
    const data = await res.json();
    syncToLocalCache(data.data);
    return { success: true, data: data.data };
  } catch (err) {
    console.warn('Backend unavailable, saving to local fallback storage:', err.message);
    const localItem = Object.assign({}, sessionData, {
      _id: 'local_' + Date.now(),
      createdAt: new Date().toISOString(),
    });
    syncToLocalCache(localItem);
    return { success: true, data: localItem, fallback: true, warning: err.message };
  }
}

/**
 * Delete a session by ID.
 */
export async function deleteSession(id) {
  try {
    const res = await fetch(`${API_BASE_URL}/sessions/${id}`, {
      method: 'DELETE',
    });

    removeFromLocalCache(id);

    if (!res.ok) {
      throw new Error(`Server returned ${res.status}: ${res.statusText}`);
    }
    return { success: true };
  } catch (err) {
    console.warn('Backend unavailable, deleting from local fallback storage:', err.message);
    removeFromLocalCache(id);
    return { success: true, fallback: true };
  }
}

function syncToLocalCache(item) {
  try {
    const local = localStorage.getItem('pathfinder_sessions');
    const items = local ? JSON.parse(local) : [];
    items.unshift(item);
    localStorage.setItem('pathfinder_sessions', JSON.stringify(items.slice(0, 50)));
  } catch (e) {
    console.error('LocalStorage sync error:', e);
  }
}

function removeFromLocalCache(id) {
  try {
    const local = localStorage.getItem('pathfinder_sessions');
    if (!local) return;
    const items = JSON.parse(local).filter(item => item._id !== id);
    localStorage.setItem('pathfinder_sessions', JSON.stringify(items));
  } catch (e) {
    console.error('LocalStorage delete error:', e);
  }
}
