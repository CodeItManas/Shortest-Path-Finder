/**
 * OpenStreetMap Road Graph Service
 * Fetches real drivable road networks from Overpass API,
 * parses OSM ways and nodes, builds a weighted directed road graph,
 * and handles one-way streets, speeds, and in-memory caching.
 */

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// Fallback speed limits in km/h if maxspeed tag is absent
const HIGHWAY_SPEEDS = {
  motorway: 90,
  motorway_link: 60,
  trunk: 70,
  trunk_link: 50,
  primary: 50,
  primary_link: 40,
  secondary: 45,
  secondary_link: 35,
  tertiary: 35,
  tertiary_link: 30,
  unclassified: 30,
  residential: 25,
  living_street: 15,
  service: 20,
};

// In-memory graph cache keyed by bounding box string
const graphCache = new Map();

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function parseSpeed(maxspeedTag, highwayType) {
  if (maxspeedTag) {
    const num = parseInt(maxspeedTag, 10);
    if (!isNaN(num) && num > 5 && num < 160) {
      return num;
    }
  }
  return HIGHWAY_SPEEDS[highwayType] || 30;
}

/**
 * Fetch real OSM road network from Overpass API
 */
async function fetchOverpassRoads(minLat, minLng, maxLat, maxLng) {
  const query = `
    [out:json][timeout:15];
    (
      way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)"](${minLat},${minLng},${maxLat},${maxLng});
    );
    out body;
    >;
    out skel qt;
  `;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'ShortestPathFinderApp/1.0 (Educational University Project; contact@pathfinder.local)',
          'Accept': 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data.elements && data.elements.length > 0) {
          return data.elements;
        }
      }
    } catch (err) {
      console.warn(`Overpass endpoint ${endpoint} failed (${err.message}), trying next...`);
    }
  }
  return null;
}

/**
 * Build graph structure from OSM elements
 */
function buildGraphFromElements(elements) {
  const nodeCoords = new Map(); // id -> { lat, lng }
  const ways = [];

  for (const el of elements) {
    if (el.type === 'node') {
      nodeCoords.set(el.id, { lat: el.lat, lng: el.lon });
    } else if (el.type === 'way' && el.nodes && el.nodes.length >= 2) {
      ways.push(el);
    }
  }

  // Graph representation
  // nodes: Map(id -> { id, lat, lng, neighbors: [] })
  // edges: Map(edgeId -> Edge)
  const nodes = new Map();
  const edges = new Map();

  let edgeCounter = 1;

  for (const way of ways) {
    const highway = way.tags ? way.tags.highway : 'residential';
    const name = (way.tags && way.tags.name) || '';
    const oneway = way.tags && (way.tags.oneway === 'yes' || way.tags.oneway === '1' || way.tags.oneway === '-1');
    const onewayReversed = way.tags && way.tags.oneway === '-1';
    const speed = parseSpeed(way.tags ? way.tags.maxspeed : null, highway);

    // Process each connected segment along the way
    for (let i = 0; i < way.nodes.length - 1; i++) {
      const uId = way.nodes[i];
      const vId = way.nodes[i + 1];

      const uCoord = nodeCoords.get(uId);
      const vCoord = nodeCoords.get(vId);
      if (!uCoord || !vCoord) continue;

      // Register nodes in graph
      if (!nodes.has(uId)) {
        nodes.set(uId, { id: uId, lat: uCoord.lat, lng: uCoord.lng, neighbors: [] });
      }
      if (!nodes.has(vId)) {
        nodes.set(vId, { id: vId, lat: vCoord.lat, lng: vCoord.lng, neighbors: [] });
      }

      const lengthMeters = haversineMeters(uCoord.lat, uCoord.lng, vCoord.lat, vCoord.lng);
      if (lengthMeters < 0.5) continue; // Skip degenerate segments

      const speedMps = (speed * 1000) / 3600;
      const baseTravelTimeSec = lengthMeters / speedMps;

      // Forward edge: u -> v
      if (!onewayReversed) {
        const edgeIdForward = `e_${edgeCounter++}`;
        const edgeObjForward = {
          id: edgeIdForward,
          from: uId,
          to: vId,
          lengthMeters,
          speedKmH: speed,
          baseTravelTimeSec,
          highway,
          name,
          geometry: [
            [uCoord.lat, uCoord.lng],
            [vCoord.lat, vCoord.lng],
          ],
          trafficMultiplier: 1.0,
          isBlocked: false,
        };
        edges.set(edgeIdForward, edgeObjForward);
        nodes.get(uId).neighbors.push(edgeObjForward);
      }

      // Reverse edge: v -> u (if not oneway)
      if (!oneway || onewayReversed) {
        const edgeIdReverse = `e_${edgeCounter++}`;
        const edgeObjReverse = {
          id: edgeIdReverse,
          from: vId,
          to: uId,
          lengthMeters,
          speedKmH: speed,
          baseTravelTimeSec,
          highway,
          name,
          geometry: [
            [vCoord.lat, vCoord.lng],
            [uCoord.lat, uCoord.lng],
          ],
          trafficMultiplier: 1.0,
          isBlocked: false,
        };
        edges.set(edgeIdReverse, edgeObjReverse);
        nodes.get(vId).neighbors.push(edgeObjReverse);
      }
    }
  }

  return { nodes, edges };
}

/**
 * Resilient synthetic street-grid generator in case Overpass is unavailable/rate-limited
 */
function generateFallbackRoadGraph(centerLat, centerLng, radiusKm) {
  const nodes = new Map();
  const edges = new Map();
  let edgeCounter = 1;

  const latSpan = radiusKm / 111;
  const lngSpan = radiusKm / (111 * Math.cos((centerLat * Math.PI) / 180));

  const steps = 9;
  const dLat = (latSpan * 2) / steps;
  const dLng = (lngSpan * 2) / steps;

  const gridNodeIds = [];

  for (let r = 0; r <= steps; r++) {
    const row = [];
    for (let c = 0; c <= steps; c++) {
      const id = `fallback_${r}_${c}`;
      const lat = centerLat - latSpan + r * dLat;
      const lng = centerLng - lngSpan + c * dLng;
      nodes.set(id, { id, lat, lng, neighbors: [] });
      row.push(id);
    }
    gridNodeIds.push(row);
  }

  for (let r = 0; r <= steps; r++) {
    for (let c = 0; c <= steps; c++) {
      const uId = gridNodeIds[r][c];
      const u = nodes.get(uId);

      const targets = [];
      if (r < steps) targets.push(gridNodeIds[r + 1][c]);
      if (c < steps) targets.push(gridNodeIds[r][c + 1]);

      for (const vId of targets) {
        const v = nodes.get(vId);
        const len = haversineMeters(u.lat, u.lng, v.lat, v.lng);
        const speed = 40;
        const timeSec = len / ((speed * 1000) / 3600);

        const edgeF = {
          id: `e_${edgeCounter++}`,
          from: uId,
          to: vId,
          lengthMeters: len,
          speedKmH: speed,
          baseTravelTimeSec: timeSec,
          highway: 'residential',
          name: 'City Street',
          geometry: [
            [u.lat, u.lng],
            [v.lat, v.lng],
          ],
          trafficMultiplier: 1.0,
          isBlocked: false,
        };
        edges.set(edgeF.id, edgeF);
        u.neighbors.push(edgeF);

        const edgeR = {
          id: `e_${edgeCounter++}`,
          from: vId,
          to: uId,
          lengthMeters: len,
          speedKmH: speed,
          baseTravelTimeSec: timeSec,
          highway: 'residential',
          name: 'City Street',
          geometry: [
            [v.lat, v.lng],
            [u.lat, u.lng],
          ],
          trafficMultiplier: 1.0,
          isBlocked: false,
        };
        edges.set(edgeR.id, edgeR);
        v.neighbors.push(edgeR);
      }
    }
  }

  return { nodes, edges };
}

/**
 * Get or load OSM road graph for a geographic bounding box
 */
async function getOsmRoadGraph(centerLat, centerLng, radiusKm = 1.6) {
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.cos((centerLat * Math.PI) / 180));

  const minLat = (centerLat - latDelta).toFixed(4);
  const minLng = (centerLng - lngDelta).toFixed(4);
  const maxLat = (centerLat + latDelta).toFixed(4);
  const maxLng = (centerLng + lngDelta).toFixed(4);

  const cacheKey = `${minLat}_${minLng}_${maxLat}_${maxLng}`;

  if (graphCache.has(cacheKey)) {
    return graphCache.get(cacheKey);
  }

  console.log(`🌐 Fetching real OSM road network from Overpass [${minLat}, ${minLng}, ${maxLat}, ${maxLng}]...`);
  const elements = await fetchOverpassRoads(minLat, minLng, maxLat, maxLng);

  let graph = null;
  if (elements && elements.length > 0) {
    graph = buildGraphFromElements(elements);
    console.log(`✅ Real OSM road graph built: ${graph.nodes.size} nodes, ${graph.edges.size} edges`);
  } else {
    console.warn(`⚠️ Overpass did not return data; activating fallback road network.`);
    graph = generateFallbackRoadGraph(centerLat, centerLng, radiusKm);
  }

  // Cache up to 10 active city bounding boxes
  if (graphCache.size > 10) {
    const firstKey = graphCache.keys().next().value;
    graphCache.delete(firstKey);
  }
  graphCache.set(cacheKey, graph);

  return graph;
}

function projectPointToSegment(px, py, x1, y1, x2, y2) {
  const midLat = (y1 + y2) / 2;
  const mPerDegLat = 111139;
  const mPerDegLng = 111139 * Math.cos((midLat * Math.PI) / 180);

  const pxM = px * mPerDegLng;
  const pyM = py * mPerDegLat;
  const x1M = x1 * mPerDegLng;
  const y1M = y1 * mPerDegLat;
  const x2M = x2 * mPerDegLng;
  const y2M = y2 * mPerDegLat;

  const dx = x2M - x1M;
  const dy = y2M - y1M;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return { lat: y1, lng: x1, distMeters: Math.hypot(pxM - x1M, pyM - y1M) };
  }

  let t = ((pxM - x1M) * dx + (pyM - y1M) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const projLng = x1 + t * (x2 - x1);
  const projLat = y1 + t * (y2 - y1);
  const distMeters = Math.hypot(pxM - (x1M + t * dx), pyM - (y1M + t * dy));

  return { lat: projLat, lng: projLng, distMeters, t };
}

/**
 * Find the nearest road node in graph to a given coordinate
 */
function findNearestRoadNode(graph, lat, lng) {
  let nearestNode = null;
  let minDist = Infinity;

  for (const node of graph.nodes.values()) {
    // Only snap to nodes that have connected edges
    if (!node.neighbors || node.neighbors.length === 0) continue;

    const d = haversineMeters(lat, lng, node.lat, node.lng);
    if (d < minDist) {
      minDist = d;
      nearestNode = node;
    }
  }

  return nearestNode;
}

/**
 * Find the exact nearest road snap point (projected onto road segment)
 * and the corresponding connected node for routing.
 */
function findNearestRoadSnap(graph, lat, lng) {
  const nearestNode = findNearestRoadNode(graph, lat, lng);
  const minNodeDist = nearestNode ? haversineMeters(lat, lng, nearestNode.lat, nearestNode.lng) : Infinity;

  let bestProj = {
    lat: nearestNode ? nearestNode.lat : lat,
    lng: nearestNode ? nearestNode.lng : lng,
    distMeters: minNodeDist,
  };
  let bestNode = nearestNode;

  // Search road edge geometry for closest projection point
  for (const edge of graph.edges.values()) {
    const geom = edge.geometry;
    if (!geom || geom.length < 2) continue;

    for (let i = 0; i < geom.length - 1; i++) {
      const p1 = geom[i];
      const p2 = geom[i + 1];

      // Quick bounding check before projection
      const minSegLat = Math.min(p1[0], p2[0]) - 0.005;
      const maxSegLat = Math.max(p1[0], p2[0]) + 0.005;
      const minSegLng = Math.min(p1[1], p2[1]) - 0.005;
      const maxSegLng = Math.max(p1[1], p2[1]) + 0.005;

      if (lat < minSegLat || lat > maxSegLat || lng < minSegLng || lng > maxSegLng) {
        continue;
      }

      const proj = projectPointToSegment(lng, lat, p1[1], p1[0], p2[1], p2[0]);
      if (proj.distMeters < bestProj.distMeters) {
        bestProj = proj;
        const uNode = graph.nodes.get(edge.from);
        const vNode = graph.nodes.get(edge.to);
        const dFrom = uNode ? haversineMeters(proj.lat, proj.lng, uNode.lat, uNode.lng) : Infinity;
        const dTo = vNode ? haversineMeters(proj.lat, proj.lng, vNode.lat, vNode.lng) : Infinity;
        bestNode = dFrom <= dTo ? uNode : vNode;
      }
    }
  }

  return {
    node: bestNode || nearestNode,
    snapPoint: {
      lat: parseFloat(bestProj.lat.toFixed(6)),
      lng: parseFloat(bestProj.lng.toFixed(6)),
      distMeters: Math.round(bestProj.distMeters),
    },
  };
}

/**
 * Apply obstacles to the road graph
 * Sets isBlocked = true or updates trafficMultiplier on edges within obstacle radius
 */
function applyObstaclesToGraph(graph, obstacles) {
  // Reset all edges to default before applying current active obstacles
  for (const edge of graph.edges.values()) {
    edge.trafficMultiplier = 1.0;
    edge.isBlocked = false;
  }

  if (!obstacles || obstacles.length === 0) return;

  for (const obs of obstacles) {
    const radius = obs.radiusMeters || 65;

    for (const edge of graph.edges.values()) {
      // Check if obstacle is close to the edge geometry
      const p1 = edge.geometry[0];
      const p2 = edge.geometry[edge.geometry.length - 1];
      const midLat = (p1[0] + p2[0]) / 2;
      const midLng = (p1[1] + p2[1]) / 2;

      const dMid = haversineMeters(obs.lat, obs.lng, midLat, midLng);
      const d1 = haversineMeters(obs.lat, obs.lng, p1[0], p1[1]);
      const d2 = haversineMeters(obs.lat, obs.lng, p2[0], p2[1]);

      const minEdgeDist = Math.min(dMid, d1, d2);

      if (minEdgeDist <= radius) {
        if (obs.type === 'block') {
          edge.isBlocked = true;
        } else if (obs.type === 'heavy_traffic') {
          edge.trafficMultiplier = Math.max(edge.trafficMultiplier, 2.5);
        } else if (obs.type === 'mod_traffic') {
          edge.trafficMultiplier = Math.max(edge.trafficMultiplier, 1.5);
        }
      }
    }
  }
}

module.exports = {
  getOsmRoadGraph,
  findNearestRoadNode,
  findNearestRoadSnap,
  applyObstaclesToGraph,
  haversineMeters,
};
