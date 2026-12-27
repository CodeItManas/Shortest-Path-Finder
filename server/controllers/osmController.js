/**
 * OSM Controller
 * Orchestrates Overpass road network retrieval, obstacle weight updates,
 * and genuine execution of BFS, DFS, Dijkstra, and A* on the road graph.
 */

const {
  getOsmRoadGraph,
  findNearestRoadNode,
  findNearestRoadSnap,
  applyObstaclesToGraph,
  haversineMeters,
} = require('../services/osmGraphService');

const {
  runBFS,
  runDFS,
  runDijkstra,
  runAStar,
  runAllAlgorithms,
} = require('../services/graphAlgorithms');

/**
 * Stitch the exact user marker coordinates seamlessly to the road network
 */
function stitchPathWithMarkers(rawGeometry, startCoord, snapStartCoord, endCoord, snapDestCoord) {
  if (!rawGeometry || rawGeometry.length === 0) return [];
  const full = [];

  // 1. Exact Start marker coordinate
  full.push([startCoord.lat, startCoord.lng]);

  // 2. Nearest snap point on road segment
  if (snapStartCoord) {
    const dStartSnap = haversineMeters(startCoord.lat, startCoord.lng, snapStartCoord.lat, snapStartCoord.lng);
    if (dStartSnap > 1.5) {
      full.push([snapStartCoord.lat, snapStartCoord.lng]);
    }
  }

  // 3. Calculated OSM road path
  for (let i = 0; i < rawGeometry.length; i++) {
    const pt = rawGeometry[i];
    const prev = full[full.length - 1];
    if (haversineMeters(prev[0], prev[1], pt[0], pt[1]) > 1.0) {
      full.push(pt);
    }
  }

  // 4. Snap point near Destination
  if (snapDestCoord) {
    const prev = full[full.length - 1];
    const dDestSnap = haversineMeters(prev[0], prev[1], snapDestCoord.lat, snapDestCoord.lng);
    if (dDestSnap > 1.5) {
      full.push([snapDestCoord.lat, snapDestCoord.lng]);
    }
  }

  // 5. Exact Destination marker coordinate
  const last = full[full.length - 1];
  const dFinal = haversineMeters(last[0], last[1], endCoord.lat, endCoord.lng);
  if (dFinal > 1.0) {
    full.push([endCoord.lat, endCoord.lng]);
  }

  return full;
}

/**
 * @route   POST /api/osm/route
 * @desc    Execute BFS, DFS, Dijkstra, or A* on the actual OSM road graph
 */
const handleOsmRoute = async (req, res) => {
  try {
    const { startLat, startLng, destLat, destLng, algorithm, obstacles } = req.body;

    if (!startLat || !startLng || !destLat || !destLng) {
      return res.status(400).json({
        success: false,
        message: 'startLat, startLng, destLat, and destLng are required.',
      });
    }

    const sLat = parseFloat(startLat);
    const sLng = parseFloat(startLng);
    const dLat = parseFloat(destLat);
    const dLng = parseFloat(destLng);

    if (isNaN(sLat) || isNaN(sLng) || isNaN(dLat) || isNaN(dLng)) {
      return res.status(400).json({
        success: false,
        message: 'Coordinates must be valid numbers.',
      });
    }

    // Determine geographic center and radius to encompass both points
    const centerLat = (sLat + dLat) / 2;
    const centerLng = (sLng + dLng) / 2;
    const distanceBetweenKm = haversineMeters(sLat, sLng, dLat, dLng) / 1000;
    const radiusKm = Math.min(6.0, Math.max(1.8, distanceBetweenKm * 0.9));

    // 1. Get or load the real OSM road graph
    const graph = await getOsmRoadGraph(centerLat, centerLng, radiusKm);

    if (!graph || graph.nodes.size === 0) {
      return res.status(500).json({
        success: false,
        message: 'Failed to construct road graph for this geographic area.',
      });
    }

    // 2. Snap Start & Destination to the nearest OSM road network segment/nodes
    const startSnap = findNearestRoadSnap(graph, sLat, sLng);
    const destSnap = findNearestRoadSnap(graph, dLat, dLng);

    const startNode = startSnap.node;
    const destNode = destSnap.node;

    if (!startNode || !destNode) {
      return res.status(404).json({
        success: false,
        message: 'Could not snap points to nearby road network. Please choose locations closer to roads.',
      });
    }

    // 3. Apply active traffic simulation and road blocks
    applyObstaclesToGraph(graph, obstacles || []);

    const selectedAlgo = algorithm || 'AStar';

    // Helper to format algorithm results with start-to-end marker stitching
    function formatAlgoResult(algoRes) {
      if (!algoRes) return null;

      let finalPath = algoRes.geometry || [];
      let finalDistanceKm = algoRes.distanceKm !== undefined ? algoRes.distanceKm : 0;
      let finalDurationMin = algoRes.travelTimeMin !== undefined ? algoRes.travelTimeMin : 0;

      if (algoRes.success && finalPath.length > 0) {
        finalPath = stitchPathWithMarkers(
          finalPath,
          { lat: sLat, lng: sLng },
          startSnap.snapPoint,
          { lat: dLat, lng: dLng },
          destSnap.snapPoint
        );

        const dStartMeters = haversineMeters(sLat, sLng, startSnap.snapPoint.lat, startSnap.snapPoint.lng);
        const dDestMeters = haversineMeters(dLat, dLng, destSnap.snapPoint.lat, destSnap.snapPoint.lng);
        const extraKm = (dStartMeters + dDestMeters) / 1000;
        finalDistanceKm = parseFloat((finalDistanceKm + extraKm).toFixed(2));
        const extraMin = Math.round((extraKm / 15) * 60);
        finalDurationMin = Math.max(1, finalDurationMin + extraMin);
      }

      return {
        success: !!algoRes.success,
        pathFound: !!algoRes.success,
        algorithm: algoRes.algorithm,
        distanceKm: finalDistanceKm,
        durationMin: finalDurationMin,
        travelTimeMin: finalDurationMin,
        executionTimeMs: algoRes.execTimeMs !== undefined ? algoRes.execTimeMs : 0,
        execTimeMs: algoRes.execTimeMs !== undefined ? algoRes.execTimeMs : 0,
        visitedNodesCount: algoRes.visitedCount !== undefined ? algoRes.visitedCount : 0,
        visitedCount: algoRes.visitedCount !== undefined ? algoRes.visitedCount : 0,
        path: finalPath,
        geometry: finalPath,
        edgeCount: algoRes.edgeCount || 0,
        message: algoRes.message || '',
      };
    }

    const snappedStartPayload = {
      lat: startSnap.snapPoint.lat,
      lng: startSnap.snapPoint.lng,
      nodeId: startNode.id,
      distMeters: startSnap.snapPoint.distMeters,
    };

    const snappedDestPayload = {
      lat: destSnap.snapPoint.lat,
      lng: destSnap.snapPoint.lng,
      nodeId: destNode.id,
      distMeters: destSnap.snapPoint.distMeters,
    };

    // 4. Execute the requested algorithm(s)
    if (selectedAlgo === 'compare') {
      const comparisonResults = runAllAlgorithms(graph, startNode.id, destNode.id);
      const formattedArray = [
        formatAlgoResult(comparisonResults.Dijkstra),
        formatAlgoResult(comparisonResults.AStar),
        formatAlgoResult(comparisonResults.BFS),
        formatAlgoResult(comparisonResults.DFS),
      ];
      return res.json({
        success: true,
        mode: 'compare',
        snappedStart: snappedStartPayload,
        snappedDest: snappedDestPayload,
        results: formattedArray,
      });
    }

    let result = null;
    switch (selectedAlgo) {
      case 'BFS':
        result = runBFS(graph, startNode.id, destNode.id);
        break;
      case 'DFS':
        result = runDFS(graph, startNode.id, destNode.id);
        break;
      case 'Dijkstra':
        result = runDijkstra(graph, startNode.id, destNode.id);
        break;
      case 'AStar':
      default:
        result = runAStar(graph, startNode.id, destNode.id);
        break;
    }

    const formatted = formatAlgoResult(result);

    return res.json({
      success: formatted.success,
      mode: 'single',
      algorithm: selectedAlgo,
      snappedStart: snappedStartPayload,
      snappedDest: snappedDestPayload,
      data: formatted,
    });
  } catch (error) {
    console.error('Error in handleOsmRoute:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to execute road graph search.',
      error: error.message,
    });
  }
};

module.exports = {
  handleOsmRoute,
};
