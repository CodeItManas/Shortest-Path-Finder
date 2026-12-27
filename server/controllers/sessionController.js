const PathfindingSession = require('../models/PathfindingSession');
const { getIsConnected } = require('../config/db');

// In-memory resilient fallback store
let fallbackSessions = [];

// Helper to generate a unique ID for fallback items
const generateId = () => 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);

/**
 * @route   POST /api/sessions
 * @desc    Save a pathfinding session (Grid or Map)
 */
const createSession = async (req, res) => {
  try {
    const {
      mode,
      algorithm,
      startNode,
      endNode,
      obstaclesCount,
      gridSize,
      startLocation,
      destinationLocation,
      mapObstacles,
      route,
      routeCost,
      routeDistanceKm,
      estimatedDurationMin,
      weather,
      pathLength,
      visitedNodesCount,
      executionTime,
      notes,
    } = req.body;

    if (!algorithm) {
      return res.status(400).json({ success: false, message: 'Algorithm is required.' });
    }

    if (getIsConnected()) {
      const newSession = new PathfindingSession({
        mode: mode || 'grid',
        algorithm,
        startNode,
        endNode,
        obstaclesCount: obstaclesCount || 0,
        gridSize,
        startLocation,
        destinationLocation,
        mapObstacles: mapObstacles || [],
        route: route || [],
        routeCost,
        routeDistanceKm,
        estimatedDurationMin,
        weather,
        pathLength: pathLength || 0,
        visitedNodesCount: visitedNodesCount || 0,
        executionTime: executionTime || 0,
        notes: notes || '',
      });

      const saved = await newSession.save();
      return res.status(201).json({
        success: true,
        data: saved,
        source: 'mongodb',
      });
    } else {
      // Use fallback in-memory store
      const fallbackItem = {
        _id: generateId(),
        mode: mode || 'grid',
        algorithm,
        startNode,
        endNode,
        obstaclesCount: obstaclesCount || 0,
        gridSize,
        startLocation,
        destinationLocation,
        mapObstacles: mapObstacles || [],
        route: route || [],
        routeCost,
        routeDistanceKm,
        estimatedDurationMin,
        weather,
        pathLength: pathLength || 0,
        visitedNodesCount: visitedNodesCount || 0,
        executionTime: executionTime || 0,
        notes: notes || '',
        createdAt: new Date().toISOString(),
      };

      fallbackSessions.unshift(fallbackItem);
      return res.status(201).json({
        success: true,
        data: fallbackItem,
        source: 'memory-fallback',
        message: 'Saved to active session storage (MongoDB offline)',
      });
    }
  } catch (error) {
    console.error('Error in createSession:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @route   GET /api/sessions
 * @desc    Retrieve all saved sessions
 */
const getSessions = async (req, res) => {
  try {
    if (getIsConnected()) {
      const sessions = await PathfindingSession.find().sort({ createdAt: -1 }).limit(100);
      return res.json({
        success: true,
        count: sessions.length,
        data: sessions,
        source: 'mongodb',
      });
    } else {
      return res.json({
        success: true,
        count: fallbackSessions.length,
        data: fallbackSessions,
        source: 'memory-fallback',
      });
    }
  } catch (error) {
    console.error('Error in getSessions:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @route   GET /api/sessions/:id
 * @desc    Retrieve single session
 */
const getSessionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (getIsConnected()) {
      const session = await PathfindingSession.findById(id);
      if (!session) {
        return res.status(404).json({ success: false, message: 'Session not found.' });
      }
      return res.json({ success: true, data: session });
    } else {
      const session = fallbackSessions.find(s => s._id === id);
      if (!session) {
        return res.status(404).json({ success: false, message: 'Session not found.' });
      }
      return res.json({ success: true, data: session });
    }
  } catch (error) {
    console.error('Error in getSessionById:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @route   DELETE /api/sessions/:id
 * @desc    Delete session by ID
 */
const deleteSession = async (req, res) => {
  try {
    const { id } = req.params;

    if (getIsConnected()) {
      const deleted = await PathfindingSession.findByIdAndDelete(id);
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Session not found.' });
      }
      return res.json({ success: true, message: 'Session deleted successfully.' });
    } else {
      const index = fallbackSessions.findIndex(s => s._id === id);
      if (index === -1) {
        return res.status(404).json({ success: false, message: 'Session not found.' });
      }
      fallbackSessions.splice(index, 1);
      return res.json({ success: true, message: 'Session deleted successfully.' });
    }
  } catch (error) {
    console.error('Error in deleteSession:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createSession,
  getSessions,
  getSessionById,
  deleteSession,
};
