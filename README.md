# PATH FINDER – Interactive MERN Pathfinding & Smart Routing System

[![Made With React](https://img.shields.io/badge/made%20with-React-61DAFB?logo=react)](https://reactjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-v24+-339933?logo=node.js)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-5.x-000000?logo=express)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb)](https://www.mongodb.com/)
[![Leaflet](https://img.shields.io/badge/Map-Leaflet%20%26%20OSM-199900?logo=leaflet)](https://leafletjs.com/)

An advanced **MERN-stack** algorithm visualization platform combining an interactive grid-based pathfinding sandbox with a real-world **Smart Route and Dynamic Obstacle Avoidance System** powered by Leaflet and OpenStreetMap.

---

## Architecture & System Overview

```
                          ┌───────────────────────────┐
                          │   React Frontend (UI)     │
                          │ • Grid Visualizer         │
                          │ • Real-World Map (Leaflet)│
                          │ • Session History View    │
                          └─────────────┬─────────────┘
                                        │
                                        │ REST API (JSON / HTTP)
                                        │ Port 5000
                                        ▼
                          ┌───────────────────────────┐
                          │  Express.js / Node Server │
                          │ • /api/sessions (CRUD)    │
                          │ • /api/health             │
                          │ • Resilient DB Fallback   │
                          └─────────────┬─────────────┘
                                        │
                                        │ Mongoose ODM
                                        ▼
                          ┌───────────────────────────┐
                          │     MongoDB Database      │
                          │ • PathfindingSession Docs │
                          │ • Grid & Map History      │
                          └───────────────────────────┘
```

---

## Key Features

### 1. Classic Grid Pathfinding Visualizer
* **Full Algorithm Suite**:
  * **Dijkstra's Algorithm**: Weighted shortest path guarantee using uniform cost search.
  * **A* Search (A-Star)**: Heuristic-driven search combining path cost $g(n)$ and Manhattan distance $h(n)$ to target.
  * **BFS (Breadth-First Search)**: Unweighted shortest path exploration traversing level by level.
  * **DFS (Depth-First Search)**: Deep branch exploration technique for maze traversal.
* **Interactive Toolset**:
  * Drag-and-drop Start and Target nodes.
  * Two-Point placement mode.
  * Freehand wall painting & eraser.
  * Procedural random maze generation.
  * Live coordinate and step metrics counter.
  * **Save Session to Database**: Direct one-click recording of grid executions to MongoDB.

### 2. Smart Route & Real-World Map Visualizer
* **Leaflet & OpenStreetMap Integration**: No paid Google Maps APIs required.
* **Dynamic Obstacle Avoidance ("Smart Route")**:
  * **Roadblocks / Incidents (🚫)**: Impassable barricades with infinite cost.
  * **Traffic Congestion Delay (⚠️)**: High-traffic zones with $+4.5\times$ weighted traversal penalty.
  * **Automatic Rerouting**:
    $$\text{Start} \longrightarrow \text{❌ Blocked Route} \longrightarrow \text{Alternative Route} \longrightarrow \text{Destination}$$
    When an obstacle blocks the active route, the previous route is visualized in dashed red while the optimal bypass route is calculated and highlighted in green.
* **City Presets**: One-click switching between urban centers (New York Midtown, San Francisco Financial District, London City Center).
* **Map Session Persistence**: Save geographic coordinates, obstacles, route waypoints, and distance calculations to MongoDB.

### 3. MERN Backend & Session History
* **Node.js + Express REST API**: Modular structure with controllers, routes, models, and configuration.
* **Mongoose Schema (`PathfindingSession`)**: Persists algorithm, start/target locations, obstacle counts, route length, visited nodes count, execution time (ms), and timestamps.
* **Resilient Connection Handling**: Connects automatically to `MONGODB_URI`. If MongoDB is offline during an evaluation or offline demonstration, the server gracefully activates an in-memory session store so all API endpoints (`POST`, `GET`, `DELETE`) and the History dashboard continue functioning seamlessly without crashing.
* **History Dashboard**: Filter sessions by Grid or Map, view detailed metrics, and delete past sessions.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React, Leaflet, OpenStreetMap, CSS3 Animations |
| **Backend** | Node.js, Express.js, CORS, Dotenv |
| **Database** | MongoDB, Mongoose ODM |
| **Tooling** | Concurrently, react-scripts |

---

## Project Structure

```
Shortest-Path-Finder/
├── .env.example                      # Sample environment variables
├── .env                              # Local environment variables
├── package.json                      # Project scripts and dependencies
├── README.md                         # Comprehensive documentation
│
├── public/
│   ├── index.html                    # HTML shell + Leaflet stylesheet
│   └── favicon.ico
│
├── src/
│   ├── algorithms/                   # Graph search implementations
│   │   ├── dijkstra.js
│   │   ├── aStar.js
│   │   ├── bfs.js
│   │   └── dfs.js
│   ├── components/
│   │   ├── Navigation/               # NavBar component & styles
│   │   ├── RealWorldMap/             # Leaflet OSM Map visualizer & styles
│   │   └── History/                  # MongoDB session history & styles
│   ├── PathfindingVisualizer/        # Original grid visualizer
│   │   ├── Node/                     # Individual grid cell component
│   │   ├── PathfindingVisualizer.jsx
│   │   └── PathfindingVisualizer.css
│   ├── services/
│   │   └── api.js                    # REST API client for backend
│   ├── App.js                        # Main App entry with tab controller
│   └── index.js
│
└── server/
    ├── server.js                     # Express server entry point
    ├── config/
    │   └── db.js                     # Resilient MongoDB/Mongoose connection
    ├── models/
    │   └── PathfindingSession.js     # Mongoose session schema
    ├── controllers/
    │   └── sessionController.js      # CRUD route logic
    └── routes/
        └── sessionRoutes.js          # /api/sessions router
```

---

## REST API Reference

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Server status and database connectivity check |
| `GET` | `/api/sessions` | Retrieve all saved pathfinding sessions (sorted by date desc) |
| `POST` | `/api/sessions` | Save a new grid or real-world map pathfinding session |
| `GET` | `/api/sessions/:id` | Retrieve detailed data for a specific session |
| `DELETE` | `/api/sessions/:id` | Delete a saved session by ID |

---

## Installation & Setup

### Prerequisites
* [Node.js](https://nodejs.org/) (v16+ or v20+)
* [npm](https://www.npmjs.com/)
* Optional: Local [MongoDB](https://www.mongodb.com/try/download/community) or MongoDB Atlas URI (if offline, the built-in resilient session store is automatically used).

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/Shortest-Path-Finder.git
cd Shortest-Path-Finder
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Default `.env` configuration:
```env
PORT=3000
SERVER_PORT=5000
REACT_APP_API_URL=http://localhost:5000/api
MONGODB_URI=mongodb://localhost:27017/pathfinder
```

---

## Running the Application

### Option A: Run Full Stack Simultaneously (Recommended)
Run both the React frontend (port 3000) and Express backend (port 5000) with a single command:
```bash
npm run dev
```

### Option B: Run Frontend and Backend Separately

**Start the Backend Server (Port 5000):**
```bash
npm run server
```

**Start the React Frontend (Port 3000):**
```bash
npm start
```

Access the frontend at: `http://localhost:3000`  
Access the backend health check at: `http://localhost:5000/api/health`

---

## How to Use

1. **Grid Visualizer**:
   - Select an algorithm (Dijkstra, A*, BFS, or DFS).
   - Click and drag to place walls or generate a **Random Maze**.
   - Move Start and Target pins using **Set Start** / **Set Target** or **Pick Any 2 Points**.
   - Click **▶ Visualize** to watch the algorithm explore nodes and trace the shortest path.
   - Click **💾 Save Session** to record the run to MongoDB.

2. **Real-World Map**:
   - Navigate to the **Real-World Map** tab.
   - Choose a city preset (New York, San Francisco, London).
   - Click **🚫 Block Road / Incident** to place a roadblock directly on the active route.
   - Click **⚠️ Traffic Delay** to place high-cost congested avenues.
   - Click **▶ Recalculate Route** or watch the system automatically recalculate the alternate path in real time!
   - Click **💾 Save Session** to store the route coordinates and obstacles.

3. **History**:
   - Navigate to the **History** tab to inspect all persisted sessions.
   - Filter between **Grid** and **Map** sessions.
   - Review execution times, node counts, and path steps.
   - Delete obsolete records with one click.

---

## License & Credits

This project is developed for educational and demonstration purposes.  
Map data &copy; [OpenStreetMap](https://www.openstreetmap.org/) contributors, [CARTO](https://carto.com/).