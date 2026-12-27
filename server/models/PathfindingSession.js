const mongoose = require('mongoose');

const PathfindingSessionSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ['grid', 'map'],
      default: 'grid',
      required: true,
    },
    algorithm: {
      type: String,
      required: true,
    },
    // Grid Mode specific fields
    startNode: {
      row: { type: Number },
      col: { type: Number },
    },
    endNode: {
      row: { type: Number },
      col: { type: Number },
    },
    obstaclesCount: {
      type: Number,
      default: 0,
    },
    gridSize: {
      rows: { type: Number },
      cols: { type: Number },
    },
    // Real-World Map specific fields
    startLocation: {
      lat: { type: Number },
      lng: { type: Number },
      name: { type: String },
    },
    destinationLocation: {
      lat: { type: Number },
      lng: { type: Number },
      name: { type: String },
    },
    mapObstacles: [
      {
        id: { type: String },
        lat: { type: Number },
        lng: { type: Number },
        type: { type: String, enum: ['blocked', 'congested'], default: 'blocked' },
        costMultiplier: { type: Number, default: 1 },
      },
    ],
    route: [
      {
        lat: { type: Number },
        lng: { type: Number },
      },
    ],
    routeCost: {
      type: Number,
    },
    routeDistanceKm: {
      type: Number,
    },
    estimatedDurationMin: {
      type: Number,
    },
    weather: {
      temperature: { type: Number },
      condition: { type: String },
      precipitation: { type: Number },
      windSpeed: { type: Number },
      humidity: { type: Number },
      icon: { type: String },
    },
    // Common metrics
    pathLength: {
      type: Number,
      default: 0,
    },
    visitedNodesCount: {
      type: Number,
      default: 0,
    },
    executionTime: {
      type: Number, // In milliseconds
      default: 0,
    },
    notes: {
      type: String,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('PathfindingSession', PathfindingSessionSchema);
