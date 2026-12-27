const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const express = require('express');
const cors = require('cors');
const { connectDB, getIsConnected } = require('./config/db');
const sessionRoutes = require('./routes/sessionRoutes');
const mapRoutes = require('./routes/mapRoutes');
const osmRoutes = require('./routes/osmRoutes');

const app = express();
const PORT = process.env.SERVER_PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api', mapRoutes);
app.use('/api/osm', osmRoutes);
app.use('/api/sessions', sessionRoutes);

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    database: getIsConnected() ? 'connected (MongoDB)' : 'in-memory fallback (MongoDB offline)',
  });
});

// Root Welcome Page
app.get('/', (req, res) => {
  res.send(`
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 620px; margin: 60px auto; padding: 32px; background: #0f172a; color: #f8fafc; border-radius: 16px; box-shadow: 0 12px 40px rgba(0,0,0,0.6); border: 1px solid rgba(255,255,255,0.1);">
      <h2 style="color: #818cf8; margin-top: 0; display: flex; align-items: center; gap: 10px;">
        <span>🚀</span> PATH FINDER Backend API
      </h2>
      <p style="color: #94a3b8; font-size: 15px; line-height: 1.5;">
        The Node.js + Express backend server is running successfully on <strong>Port 5000</strong>.
      </p>
      <div style="margin: 24px 0;">
        <p style="margin-bottom: 12px; font-weight: 500;">Looking for the user interface?</p>
        <a href="http://localhost:3000" style="display: inline-block; background: linear-gradient(135deg, #4f46e5 0%, #3730a3 100%); color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.4);">
          Open React Frontend (http://localhost:3000) &rarr;
        </a>
      </div>
      <div style="background: rgba(30, 41, 59, 0.7); padding: 16px; border-radius: 10px; font-size: 13px; border: 1px solid rgba(255,255,255,0.06);">
        <strong style="color: #cbd5e1;">Available REST Endpoints:</strong>
        <ul style="margin: 8px 0 0 20px; padding: 0; color: #94a3b8; line-height: 1.8;">
          <li><a href="/api/health" style="color: #38bdf8; text-decoration: none;">GET /api/health</a> (Server &amp; DB Status)</li>
          <li><a href="/api/sessions" style="color: #38bdf8; text-decoration: none;">GET /api/sessions</a> (Pathfinding Records)</li>
        </ul>
      </div>
    </div>
  `);
});

// Start Server & Connect Database
const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`🚀 PATH FINDER Backend Server running on http://localhost:${PORT}`);
    console.log(`📡 API Health Check available at http://localhost:${PORT}/api/health`);
  });
};

startServer();

module.exports = app;
