/**
 * Real Graph Algorithms executing on the OpenStreetMap road graph:
 * - BFS: Unweighted hop search (minimum edge count)
 * - DFS: Depth-first valid path exploration
 * - Dijkstra: Weighted shortest path minimizing travel time * traffic multiplier
 * - A* Search: Heuristic-driven weighted shortest path with Haversine distance heuristic
 * 
 * Accurately measures:
 * - High-resolution execution time via performance.now()
 * - Visited nodes count
 * - Real road distance in km
 * - Estimated travel time in minutes
 * - Actual road polyline geometry [[lat, lng], ...]
 */

const { haversineMeters } = require('./osmGraphService');

// Simple Min-Heap for Dijkstra and A*
class MinHeap {
  constructor() {
    this.heap = [];
  }
  push(item) {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }
  pop() {
    if (this.heap.length === 0) return null;
    const min = this.heap[0];
    const end = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = end;
      this.sinkDown(0);
    }
    return min;
  }
  isEmpty() {
    return this.heap.length === 0;
  }
  bubbleUp(n) {
    const item = this.heap[n];
    while (n > 0) {
      const parentN = Math.floor((n - 1) / 2);
      const parent = this.heap[parentN];
      if (item.priority >= parent.priority) break;
      this.heap[n] = parent;
      this.heap[parentN] = item;
      n = parentN;
    }
  }
  sinkDown(n) {
    const length = this.heap.length;
    const item = this.heap[n];
    while (true) {
      const leftN = 2 * n + 1;
      const rightN = 2 * n + 2;
      let left, right;
      let swap = null;

      if (leftN < length) {
        left = this.heap[leftN];
        if (left.priority < item.priority) {
          swap = leftN;
        }
      }
      if (rightN < length) {
        right = this.heap[rightN];
        if (
          (swap === null && right.priority < item.priority) ||
          (swap !== null && right.priority < left.priority)
        ) {
          swap = rightN;
        }
      }
      if (swap === null) break;
      this.heap[n] = this.heap[swap];
      this.heap[swap] = item;
      n = swap;
    }
  }
}

/**
 * Reconstructs the complete road polyline geometry and metrics from the edge path
 */
function reconstructPath(cameFrom, endNodeId) {
  const edgesInPath = [];
  let curr = endNodeId;

  while (cameFrom.has(curr)) {
    const record = cameFrom.get(curr);
    edgesInPath.unshift(record.edge);
    curr = record.prevNodeId;
  }

  if (edgesInPath.length === 0) {
    return null;
  }

  let totalLengthMeters = 0;
  let totalTravelTimeSec = 0;
  const geometry = [];

  for (let i = 0; i < edgesInPath.length; i++) {
    const edge = edgesInPath[i];
    totalLengthMeters += edge.lengthMeters;
    totalTravelTimeSec += edge.baseTravelTimeSec * edge.trafficMultiplier;

    // Concat geometry points
    for (let p = 0; p < edge.geometry.length; p++) {
      // Avoid duplicate consecutive coordinate points
      if (
        geometry.length === 0 ||
        geometry[geometry.length - 1][0] !== edge.geometry[p][0] ||
        geometry[geometry.length - 1][1] !== edge.geometry[p][1]
      ) {
        geometry.push(edge.geometry[p]);
      }
    }
  }

  const distanceKm = parseFloat((totalLengthMeters / 1000).toFixed(2));
  const travelTimeMin = Math.max(1, Math.round(totalTravelTimeSec / 60));

  return {
    geometry,
    distanceKm,
    travelTimeMin,
    edgeCount: edgesInPath.length,
  };
}

/**
 * Breadth-First Search (BFS)
 * Explores layer-by-layer; finds path with minimum edge hops.
 */
function runBFS(graph, startNodeId, destNodeId) {
  const t0 = performance.now();
  let visitedCount = 0;

  const queue = [startNodeId];
  const visited = new Set([startNodeId]);
  const cameFrom = new Map(); // nodeId -> { prevNodeId, edge }

  let found = false;

  while (queue.length > 0) {
    const uId = queue.shift();
    visitedCount++;

    if (uId === destNodeId) {
      found = true;
      break;
    }

    const uNode = graph.nodes.get(uId);
    if (!uNode || !uNode.neighbors) continue;

    for (const edge of uNode.neighbors) {
      if (edge.isBlocked) continue; // Impassable

      const vId = edge.to;
      if (!visited.has(vId)) {
        visited.add(vId);
        cameFrom.set(vId, { prevNodeId: uId, edge });
        queue.push(vId);
      }
    }
  }

  const execTimeMs = parseFloat((performance.now() - t0).toFixed(2));

  if (!found) {
    return {
      success: false,
      algorithm: 'BFS',
      execTimeMs,
      visitedCount,
      message: 'No path found.',
    };
  }

  const path = reconstructPath(cameFrom, destNodeId);
  return {
    success: true,
    algorithm: 'BFS',
    distanceKm: path.distanceKm,
    travelTimeMin: path.travelTimeMin,
    execTimeMs,
    visitedCount,
    geometry: path.geometry,
    edgeCount: path.edgeCount,
  };
}

/**
 * Depth-First Search (DFS)
 * Explores deep branches first; returns a valid graph path.
 */
function runDFS(graph, startNodeId, destNodeId) {
  const t0 = performance.now();
  let visitedCount = 0;

  const stack = [startNodeId];
  const visited = new Set();
  const cameFrom = new Map();

  let found = false;

  // Max search depth / safety limit to prevent indefinite recursion on cycles
  const MAX_VISITED = 12000;

  while (stack.length > 0 && visitedCount < MAX_VISITED) {
    const uId = stack.pop();

    if (visited.has(uId)) continue;
    visited.add(uId);
    visitedCount++;

    if (uId === destNodeId) {
      found = true;
      break;
    }

    const uNode = graph.nodes.get(uId);
    if (!uNode || !uNode.neighbors) continue;

    for (const edge of uNode.neighbors) {
      if (edge.isBlocked) continue;
      const vId = edge.to;
      if (!visited.has(vId)) {
        cameFrom.set(vId, { prevNodeId: uId, edge });
        stack.push(vId);
      }
    }
  }

  const execTimeMs = parseFloat((performance.now() - t0).toFixed(2));

  if (!found) {
    return {
      success: false,
      algorithm: 'DFS',
      execTimeMs,
      visitedCount,
      message: 'No path found.',
    };
  }

  const path = reconstructPath(cameFrom, destNodeId);
  return {
    success: true,
    algorithm: 'DFS',
    distanceKm: path.distanceKm,
    travelTimeMin: path.travelTimeMin,
    execTimeMs,
    visitedCount,
    geometry: path.geometry,
    edgeCount: path.edgeCount,
  };
}

/**
 * Dijkstra's Algorithm
 * Minimizes weighted travel time = baseTravelTime * trafficMultiplier
 */
function runDijkstra(graph, startNodeId, destNodeId) {
  const t0 = performance.now();
  let visitedCount = 0;

  const dist = new Map();
  const cameFrom = new Map();
  const heap = new MinHeap();

  dist.set(startNodeId, 0);
  heap.push({ id: startNodeId, priority: 0 });

  let found = false;

  while (!heap.isEmpty()) {
    const { id: uId, priority: currentDist } = heap.pop();

    if (currentDist > dist.get(uId)) continue;
    visitedCount++;

    if (uId === destNodeId) {
      found = true;
      break;
    }

    const uNode = graph.nodes.get(uId);
    if (!uNode || !uNode.neighbors) continue;

    for (const edge of uNode.neighbors) {
      if (edge.isBlocked) continue;

      const vId = edge.to;
      const cost = edge.baseTravelTimeSec * edge.trafficMultiplier;
      const newDist = currentDist + cost;

      if (!dist.has(vId) || newDist < dist.get(vId)) {
        dist.set(vId, newDist);
        cameFrom.set(vId, { prevNodeId: uId, edge });
        heap.push({ id: vId, priority: newDist });
      }
    }
  }

  const execTimeMs = parseFloat((performance.now() - t0).toFixed(2));

  if (!found) {
    return {
      success: false,
      algorithm: 'Dijkstra',
      execTimeMs,
      visitedCount,
      message: 'No path found.',
    };
  }

  const path = reconstructPath(cameFrom, destNodeId);
  return {
    success: true,
    algorithm: 'Dijkstra',
    distanceKm: path.distanceKm,
    travelTimeMin: path.travelTimeMin,
    execTimeMs,
    visitedCount,
    geometry: path.geometry,
    edgeCount: path.edgeCount,
  };
}

/**
 * A* Search Algorithm
 * Minimizes f(n) = g(n) + h(n), where h(n) is the Haversine distance heuristic.
 */
function runAStar(graph, startNodeId, destNodeId) {
  const t0 = performance.now();
  let visitedCount = 0;

  const destNode = graph.nodes.get(destNodeId);
  if (!destNode) return { success: false, message: 'Destination node not found' };

  // Max legal speed on road networks (100 km/h = 27.78 m/s) ensures admissible heuristic
  const MAX_SPEED_MPS = 27.78;

  function heuristic(nodeLat, nodeLng) {
    const distM = haversineMeters(nodeLat, nodeLng, destNode.lat, destNode.lng);
    return distM / MAX_SPEED_MPS; // Admissible estimated seconds to destination
  }

  const gScore = new Map();
  const cameFrom = new Map();
  const heap = new MinHeap();

  gScore.set(startNodeId, 0);
  const startNode = graph.nodes.get(startNodeId);
  const initialH = heuristic(startNode.lat, startNode.lng);
  heap.push({ id: startNodeId, priority: initialH });

  let found = false;

  while (!heap.isEmpty()) {
    const { id: uId } = heap.pop();
    const currentG = gScore.get(uId);

    visitedCount++;

    if (uId === destNodeId) {
      found = true;
      break;
    }

    const uNode = graph.nodes.get(uId);
    if (!uNode || !uNode.neighbors) continue;

    for (const edge of uNode.neighbors) {
      if (edge.isBlocked) continue;

      const vId = edge.to;
      const stepCost = edge.baseTravelTimeSec * edge.trafficMultiplier;
      const tentativeG = currentG + stepCost;

      if (!gScore.has(vId) || tentativeG < gScore.get(vId)) {
        gScore.set(vId, tentativeG);
        cameFrom.set(vId, { prevNodeId: uId, edge });

        const vNode = graph.nodes.get(vId);
        const fScore = tentativeG + heuristic(vNode.lat, vNode.lng);
        heap.push({ id: vId, priority: fScore });
      }
    }
  }

  const execTimeMs = parseFloat((performance.now() - t0).toFixed(2));

  if (!found) {
    return {
      success: false,
      algorithm: 'AStar',
      execTimeMs,
      visitedCount,
      message: 'No path found.',
    };
  }

  const path = reconstructPath(cameFrom, destNodeId);
  return {
    success: true,
    algorithm: 'AStar',
    distanceKm: path.distanceKm,
    travelTimeMin: path.travelTimeMin,
    execTimeMs,
    visitedCount,
    geometry: path.geometry,
    edgeCount: path.edgeCount,
  };
}

/**
 * Run all four algorithms on the exact same road graph
 */
function runAllAlgorithms(graph, startNodeId, destNodeId) {
  const bfsResult = runBFS(graph, startNodeId, destNodeId);
  const dfsResult = runDFS(graph, startNodeId, destNodeId);
  const dijkstraResult = runDijkstra(graph, startNodeId, destNodeId);
  const aStarResult = runAStar(graph, startNodeId, destNodeId);

  return {
    BFS: bfsResult,
    DFS: dfsResult,
    Dijkstra: dijkstraResult,
    AStar: aStarResult,
  };
}

module.exports = {
  runBFS,
  runDFS,
  runDijkstra,
  runAStar,
  runAllAlgorithms,
};
