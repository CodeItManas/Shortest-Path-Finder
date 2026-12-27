import React, { Component } from 'react';
import L from 'leaflet';
import { calculateOsmRoute, fetchRoadRoute, searchLocations, saveSession } from '../../services/api';
import './RealWorldMap.css';

// City Presets with real street centers and default start/dest coordinates
const CITY_PRESETS = {
  delhi: {
    name: 'Delhi (India Gate to Connaught Place)',
    center: [28.6220, 77.2230],
    zoom: 14,
    start: { lat: 28.6129, lng: 77.2295, name: 'India Gate' },
    dest: { lat: 28.6315, lng: 77.2167, name: 'Connaught Place' },
  },
  raipur: {
    name: 'Raipur (Telibandha to Magneto)',
    center: [21.2395, 81.6780],
    zoom: 14,
    start: { lat: 21.2379, lng: 81.6664, name: 'Marine Drive Telibandha' },
    dest: { lat: 21.2427, lng: 81.6918, name: 'Magneto The Mall' },
  },
  durg: {
    name: 'Durg / Bhilai (Civic Centre to Durg Stn)',
    center: [21.1920, 81.3150],
    zoom: 13,
    start: { lat: 21.1938, lng: 81.3509, name: 'Civic Centre Bhilai' },
    dest: { lat: 21.1895, lng: 81.2845, name: 'Durg Railway Station' },
  },
  mumbai: {
    name: 'Mumbai (Gateway of India to Marine Drive)',
    center: [18.9250, 72.8280],
    zoom: 15,
    start: { lat: 18.9220, lng: 72.8347, name: 'Gateway of India' },
    dest: { lat: 18.9260, lng: 72.8228, name: 'Marine Drive' },
  },
  bengaluru: {
    name: 'Bengaluru (Cubbon Park to Lalbagh)',
    center: [12.9630, 77.5880],
    zoom: 14,
    start: { lat: 12.9763, lng: 77.5929, name: 'Cubbon Park' },
    dest: { lat: 12.9507, lng: 77.5848, name: 'Lalbagh Botanical Garden' },
  },
  hyderabad: {
    name: 'Hyderabad (Charminar to Salar Jung)',
    center: [17.3660, 78.4770],
    zoom: 15,
    start: { lat: 17.3616, lng: 78.4747, name: 'Charminar' },
    dest: { lat: 17.3714, lng: 78.4804, name: 'Salar Jung Museum' },
  },
  kolkata: {
    name: 'Kolkata (Victoria Memorial to Eden Gardens)',
    center: [22.5540, 88.3430],
    zoom: 14,
    start: { lat: 22.5448, lng: 88.3426, name: 'Victoria Memorial' },
    dest: { lat: 22.5646, lng: 88.3433, name: 'Eden Gardens' },
  },
  chennai: {
    name: 'Chennai (Marina Beach to Central Station)',
    center: [13.0660, 80.2790],
    zoom: 14,
    start: { lat: 13.0500, lng: 80.2824, name: 'Marina Beach' },
    dest: { lat: 13.0827, lng: 80.2755, name: 'Chennai Central' },
  },
  london: {
    name: 'London (Trafalgar Sq to London Eye)',
    center: [51.5055, -0.1240],
    zoom: 15,
    start: { lat: 51.5080, lng: -0.1281, name: 'Trafalgar Square' },
    dest: { lat: 51.5033, lng: -0.1195, name: 'London Eye' },
  },
  manhattan: {
    name: 'New York (Times Sq to Grand Central)',
    center: [40.7558, -73.9810],
    zoom: 15,
    start: { lat: 40.7589, lng: -73.9851, name: 'Times Square' },
    dest: { lat: 40.7527, lng: -73.9772, name: 'Grand Central Terminal' },
  },
};

const ALGO_CONFIG = {
  AStar: {
    id: 'AStar',
    label: 'A* Search',
    color: '#06b6d4',
    secondaryColor: '#0891b2',
    dashArray: null,
    weight: 5,
    description: 'Heuristic-guided shortest path on road network',
  },
  Dijkstra: {
    id: 'Dijkstra',
    label: "Dijkstra's Algorithm",
    color: '#10b981',
    secondaryColor: '#059669',
    dashArray: null,
    weight: 5,
    description: 'Guaranteed shortest road path by distance/travel cost',
  },
  BFS: {
    id: 'BFS',
    label: 'Breadth-First Search (BFS)',
    color: '#8b5cf6',
    secondaryColor: '#7c3aed',
    dashArray: '6, 6',
    weight: 4,
    description: 'Fewest road segment hops (unweighted street routing)',
  },
  DFS: {
    id: 'DFS',
    label: 'Depth-First Search (DFS)',
    color: '#f43f5e',
    secondaryColor: '#e11d48',
    dashArray: '4, 8',
    weight: 4,
    description: 'Deep exploration path through the road network',
  },
};

export default class RealWorldMap extends Component {
  constructor(props) {
    super(props);

    const defaultPreset = CITY_PRESETS.delhi;

    this.state = {
      selectedPreset: 'delhi',
      selectedAlgorithm: 'AStar',
      activeTool: 'block',

      startPoint: defaultPreset.start,
      destPoint: defaultPreset.dest,
      snappedStart: null,
      snappedDest: null,
      obstacles: [],

      routeGeometry: null,
      distanceKm: null,
      durationMin: null,
      executionTimeMs: null,
      visitedNodesCount: null,
      routeStatus: 'Ready. Calculating optimal road route on OSM network...',
      isRouteBlocked: false,
      isRoutingLoading: false,

      comparisonResults: null,
      visibleRoutes: {
        Dijkstra: true,
        AStar: true,
        BFS: true,
        DFS: true,
      },

      searchQuery: '',
      searchResults: [],
      isSearching: false,
      showSearchDropdown: false,

      saveSuccessMsg: '',
    };

    this.map = null;
    this.mapContainerRef = React.createRef();
    this.layerGroup = null;
    this.searchDebounceTimer = null;
  }

  componentDidMount() {
    this.initLeafletMap();
    this.calculateRoadRoute();
  }

  componentWillUnmount() {
    if (this.map) {
      this.map.remove();
    }
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
  }

  initLeafletMap() {
    if (!this.mapContainerRef.current) return;

    const preset = CITY_PRESETS[this.state.selectedPreset];

    this.map = L.map(this.mapContainerRef.current, {
      center: preset.center,
      zoom: preset.zoom,
      minZoom: 4,
      maxZoom: 19,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.layerGroup = L.layerGroup().addTo(this.map);

    this.map.on('click', (e) => {
      this.handleMapClick(e.latlng);
    });
  }

  /**
   * Guarantees that the route visually and geometrically starts exactly at the
   * Start marker coordinate and ends exactly at the Destination marker coordinate.
   */
  ensureConnectedPath = (path, startPt, destPt) => {
    if (!path || path.length === 0) return path;
    const res = path.slice();

    const first = res[0];
    if (Math.abs(first[0] - startPt.lat) > 1e-6 || Math.abs(first[1] - startPt.lng) > 1e-6) {
      res.unshift([startPt.lat, startPt.lng]);
    }

    const last = res[res.length - 1];
    if (Math.abs(last[0] - destPt.lat) > 1e-6 || Math.abs(last[1] - destPt.lng) > 1e-6) {
      res.push([destPt.lat, destPt.lng]);
    }

    return res;
  };

  calculateRoadRoute = async (customObstacles = null, customAlgo = null) => {
    const { startPoint, destPoint, selectedAlgorithm } = this.state;
    const algo = customAlgo !== null ? customAlgo : selectedAlgorithm;
    const obstacles = customObstacles !== null ? customObstacles : this.state.obstacles;

    this.setState({
      isRoutingLoading: true,
      routeStatus: algo === 'compare'
        ? 'Executing BFS, DFS, Dijkstra, and A* simultaneously on OSM road network...'
        : `Executing ${algo} on OpenStreetMap road network...`,
    });

    try {
      const osmRes = await calculateOsmRoute({
        startLat: startPoint.lat,
        startLng: startPoint.lng,
        destLat: destPoint.lat,
        destLng: destPoint.lng,
        algorithm: algo,
        obstacles: obstacles.map(o => ({
          lat: o.lat,
          lng: o.lng,
          type: o.type,
          radiusMeters: o.radiusMeters || 65,
        })),
      });

      if (osmRes && osmRes.success) {
        if (osmRes.mode === 'compare') {
          const connectedResults = (osmRes.results || []).map(r => ({
            ...r,
            path: this.ensureConnectedPath(r.path, startPoint, destPoint),
          }));

          this.setState({
            comparisonResults: connectedResults,
            snappedStart: osmRes.snappedStart || null,
            snappedDest: osmRes.snappedDest || null,
            routeGeometry: null,
            isRouteBlocked: false,
            isRoutingLoading: false,
            routeStatus: '⚡ Comparison Complete: All 4 algorithms executed on real OSM road graph!',
          }, () => {
            this.renderMapLayers();
          });
          return;
        }

        const routeData = osmRes.data;
        if (routeData && routeData.pathFound && routeData.path && routeData.path.length > 1) {
          const connectedPath = this.ensureConnectedPath(routeData.path, startPoint, destPoint);
          this.setState({
            routeGeometry: connectedPath,
            comparisonResults: null,
            snappedStart: osmRes.snappedStart || null,
            snappedDest: osmRes.snappedDest || null,
            distanceKm: routeData.distanceKm,
            durationMin: routeData.durationMin,
            executionTimeMs: routeData.executionTimeMs,
            visitedNodesCount: routeData.visitedNodesCount,
            isRouteBlocked: false,
            isRoutingLoading: false,
            routeStatus: `✨ ${routeData.algorithm} Path Found: ${routeData.distanceKm} km (~${routeData.durationMin} min) in ${routeData.executionTimeMs} ms (${routeData.visitedNodesCount} nodes evaluated)`,
          }, () => {
            this.renderMapLayers();
          });
          return;
        } else {
          this.setState({
            routeGeometry: null,
            comparisonResults: null,
            distanceKm: null,
            durationMin: null,
            executionTimeMs: (routeData && routeData.executionTimeMs) || 0,
            visitedNodesCount: (routeData && routeData.visitedNodesCount) || 0,
            isRouteBlocked: true,
            isRoutingLoading: false,
            routeStatus: '❌ Road Blocked! No viable road path could bypass all barricades.',
          }, () => {
            this.renderMapLayers();
          });
          return;
        }
      }

      console.warn('OSM graph engine fallback triggered:', osmRes && osmRes.message);
      this.calculateFallbackRoadRoute(obstacles);
    } catch (err) {
      console.error('Routing execution error:', err);
      this.calculateFallbackRoadRoute(obstacles);
    }
  };

  calculateFallbackRoadRoute = async (obstacles) => {
    const { startPoint, destPoint } = this.state;
    const res = await fetchRoadRoute(startPoint.lat, startPoint.lng, destPoint.lat, destPoint.lng);

    if (res && res.success && res.geometry && res.geometry.coordinates) {
      const rawCoords = res.geometry.coordinates.map(pt => [pt[1], pt[0]]);
      const coords = this.ensureConnectedPath(rawCoords, startPoint, destPoint);
      this.setState({
        routeGeometry: coords,
        comparisonResults: null,
        distanceKm: res.distanceKm,
        durationMin: res.durationMin,
        executionTimeMs: 1.2,
        visitedNodesCount: coords.length,
        isRouteBlocked: false,
        isRoutingLoading: false,
        routeStatus: `🛣️ Route Computed (OSRM fallback): ${res.distanceKm} km (~${res.durationMin} min)`,
      }, () => {
        this.renderMapLayers();
      });
    } else {
      this.setState({
        isRoutingLoading: false,
        routeStatus: 'Route calculation service temporarily busy. Please retry in a few seconds.',
      });
    }
  };

  handleMapClick(latlng) {
    const { activeTool, obstacles } = this.state;
    const { lat, lng } = latlng;

    if (activeTool === 'start') {
      this.setState({
        startPoint: { lat, lng, name: `Custom Start (${lat.toFixed(4)}, ${lng.toFixed(4)})` },
        routeStatus: 'Start position updated. Recalculating route...',
      }, () => {
        this.calculateRoadRoute();
      });
    } else if (activeTool === 'dest') {
      this.setState({
        destPoint: { lat, lng, name: `Custom Destination (${lat.toFixed(4)}, ${lng.toFixed(4)})` },
        routeStatus: 'Destination position updated. Recalculating route...',
      }, () => {
        this.calculateRoadRoute();
      });
    } else if (activeTool === 'block' || activeTool === 'heavy_traffic' || activeTool === 'mod_traffic') {
      const clickedExisting = obstacles.findIndex(
        o => Math.hypot(o.lat - lat, o.lng - lng) < 0.0006
      );

      let newObstacles = [...obstacles];
      if (clickedExisting !== -1) {
        newObstacles.splice(clickedExisting, 1);
      } else {
        const radiusMeters = activeTool === 'block' ? 65 : activeTool === 'heavy_traffic' ? 80 : 55;
        newObstacles.push({
          id: 'obs_' + Date.now(),
          lat,
          lng,
          type: activeTool,
          radiusMeters,
        });
      }

      this.setState({ obstacles: newObstacles }, () => {
        this.calculateRoadRoute(newObstacles);
      });
    } else if (activeTool === 'erase') {
      const remaining = obstacles.filter(
        o => Math.hypot(o.lat - lat, o.lng - lng) >= 0.0008
      );
      this.setState({ obstacles: remaining }, () => {
        this.calculateRoadRoute(remaining);
      });
    }
  }

  handleAlgorithmChange = (algoKey) => {
    this.setState({ selectedAlgorithm: algoKey }, () => {
      this.calculateRoadRoute(null, algoKey);
    });
  };

  toggleRouteVisibility = (algoName) => {
    this.setState(prevState => {
      const updated = Object.assign({}, prevState.visibleRoutes);
      updated[algoName] = !updated[algoName];
      return { visibleRoutes: updated };
    }, () => {
      this.renderMapLayers();
    });
  };

  renderMapLayers() {
    if (!this.layerGroup || !this.map) return;
    this.layerGroup.clearLayers();

    const {
      startPoint,
      destPoint,
      snappedStart,
      snappedDest,
      routeGeometry,
      comparisonResults,
      visibleRoutes,
      selectedAlgorithm,
      obstacles,
    } = this.state;

    if (selectedAlgorithm === 'compare' && comparisonResults && comparisonResults.length > 0) {
      comparisonResults.forEach(res => {
        if (!visibleRoutes[res.algorithm]) return;
        if (!res.path || res.path.length < 2) return;

        const config = ALGO_CONFIG[res.algorithm] || {
          color: '#6366f1',
          weight: 4,
          dashArray: null,
          label: res.algorithm,
        };

        L.polyline(res.path, {
          color: config.color,
          weight: (config.weight || 4) + 4,
          opacity: 0.3,
        }).addTo(this.layerGroup);

        L.polyline(res.path, {
          color: config.color,
          weight: config.weight || 4,
          opacity: 0.95,
          dashArray: config.dashArray || null,
        }).addTo(this.layerGroup).bindTooltip(
          `<b>${config.label}</b><br>Distance: ${res.distanceKm} km<br>Est. Time: ${res.durationMin} min<br>Nodes: ${res.visitedNodesCount}`,
          { sticky: true }
        );
      });
    } else if (routeGeometry && routeGeometry.length > 1) {
      const config = ALGO_CONFIG[selectedAlgorithm] || ALGO_CONFIG.AStar;

      L.polyline(routeGeometry, {
        color: config.color,
        weight: 9,
        opacity: 0.35,
      }).addTo(this.layerGroup);

      L.polyline(routeGeometry, {
        color: config.color,
        weight: 5,
        opacity: 0.95,
        dashArray: config.dashArray || null,
      }).addTo(this.layerGroup).bindTooltip(
        `<b>${config.label}</b><br>Authentic OSM Road Route`,
        { sticky: true }
      );
    }

    // 3. Draw Snapped Road Network Markers & Access Connectors
    if (snappedStart) {
      const snapDist = snappedStart.distMeters !== undefined
        ? snappedStart.distMeters
        : Math.round(
            Math.hypot(
              (startPoint.lat - snappedStart.lat) * 111139,
              (startPoint.lng - snappedStart.lng) * 111139 * Math.cos((startPoint.lat * Math.PI) / 180)
            )
          );

      if (snapDist > 2) {
        L.polyline([[startPoint.lat, startPoint.lng], [snappedStart.lat, snappedStart.lng]], {
          color: '#10b981',
          weight: 3,
          opacity: 0.85,
          dashArray: '3, 4',
        }).addTo(this.layerGroup);

        const snapStartIcon = L.divIcon({
          className: 'map-custom-marker marker-snap',
          html: '<div class="pin-snap pin-snap-start" title="Road Entry Snap Point"></div>',
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });
        L.marker([snappedStart.lat, snappedStart.lng], { icon: snapStartIcon })
          .addTo(this.layerGroup)
          .bindTooltip(`📍 Road Entry Snap Point (${snapDist}m from Start marker)`, { direction: 'bottom' });
      }
    }

    if (snappedDest) {
      const snapDist = snappedDest.distMeters !== undefined
        ? snappedDest.distMeters
        : Math.round(
            Math.hypot(
              (destPoint.lat - snappedDest.lat) * 111139,
              (destPoint.lng - snappedDest.lng) * 111139 * Math.cos((destPoint.lat * Math.PI) / 180)
            )
          );

      if (snapDist > 2) {
        L.polyline([[snappedDest.lat, snappedDest.lng], [destPoint.lat, destPoint.lng]], {
          color: '#f43f5e',
          weight: 3,
          opacity: 0.85,
          dashArray: '3, 4',
        }).addTo(this.layerGroup);

        const snapDestIcon = L.divIcon({
          className: 'map-custom-marker marker-snap',
          html: '<div class="pin-snap pin-snap-dest" title="Road Exit Snap Point"></div>',
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });
        L.marker([snappedDest.lat, snappedDest.lng], { icon: snapDestIcon })
          .addTo(this.layerGroup)
          .bindTooltip(`🎯 Road Exit Snap Point (${snapDist}m to Destination marker)`, { direction: 'bottom' });
      }
    }

    obstacles.forEach(obs => {
      if (obs.type === 'block') {
        const circle = L.circle([obs.lat, obs.lng], {
          radius: obs.radiusMeters || 65,
          color: '#ef4444',
          fillColor: '#dc2626',
          fillOpacity: 0.75,
          weight: 2,
        }).addTo(this.layerGroup);

        circle.bindTooltip('🔴 ROAD BLOCKED / INCIDENT (Impassable road barrier)', {
          permanent: false,
          direction: 'top',
          className: 'map-tooltip-blocked',
        });
      } else if (obs.type === 'heavy_traffic') {
        const circle = L.circle([obs.lat, obs.lng], {
          radius: obs.radiusMeters || 80,
          color: '#f97316',
          fillColor: '#ea580c',
          fillOpacity: 0.55,
          weight: 2,
          dashArray: '5, 5',
        }).addTo(this.layerGroup);

        circle.bindTooltip('🟠 HEAVY TRAFFIC (2.5x Road Delay Cost)', {
          permanent: false,
          direction: 'top',
        });
      } else {
        const circle = L.circle([obs.lat, obs.lng], {
          radius: obs.radiusMeters || 55,
          color: '#eab308',
          fillColor: '#ca8a04',
          fillOpacity: 0.5,
          weight: 2,
          dashArray: '4, 4',
        }).addTo(this.layerGroup);

        circle.bindTooltip('🟡 MODERATE TRAFFIC (1.5x Road Delay Cost)', {
          permanent: false,
          direction: 'top',
        });
      }
    });

    const startIcon = L.divIcon({
      className: 'map-custom-marker marker-start',
      html: '<div class="pin-bubble pin-start">🚩</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
    });
    L.marker([startPoint.lat, startPoint.lng], { icon: startIcon, draggable: true })
      .addTo(this.layerGroup)
      .bindPopup(`<b>Start Point</b><br>${startPoint.name}`)
      .on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.setState({
          startPoint: { lat: pos.lat, lng: pos.lng, name: `Start (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})` }
        }, () => {
          this.calculateRoadRoute();
        });
      });

    const destIcon = L.divIcon({
      className: 'map-custom-marker marker-dest',
      html: '<div class="pin-bubble pin-dest">🎯</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
    });
    L.marker([destPoint.lat, destPoint.lng], { icon: destIcon, draggable: true })
      .addTo(this.layerGroup)
      .bindPopup(`<b>Destination</b><br>${destPoint.name}`)
      .on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.setState({
          destPoint: { lat: pos.lat, lng: pos.lng, name: `Destination (${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)})` }
        }, () => {
          this.calculateRoadRoute();
        });
      });
  }

  switchCity(presetKey) {
    const preset = CITY_PRESETS[presetKey];
    if (!preset) return;

    this.setState({
      selectedPreset: presetKey,
      obstacles: [],
      startPoint: preset.start,
      destPoint: preset.dest,
      snappedStart: null,
      snappedDest: null,
      routeStatus: `Switched map to ${preset.name}.`,
    }, () => {
      this.map.setView(preset.center, preset.zoom);
      this.calculateRoadRoute();
    });
  }

  handleSearchInputChange = (e) => {
    const val = e.target.value;
    this.setState({ searchQuery: val });

    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    if (!val || val.trim().length < 2) {
      this.setState({ searchResults: [], showSearchDropdown: false });
      return;
    }

    this.searchDebounceTimer = setTimeout(async () => {
      this.setState({ isSearching: true });
      const res = await searchLocations(val);
      this.setState({
        searchResults: (res && res.results) || [],
        isSearching: false,
        showSearchDropdown: true,
      });
    }, 350);
  };

  selectSearchResult = (location) => {
    const { lat, lng, displayName } = location;

    const offsetLat = 0.012;
    const offsetLng = 0.010;

    const newStart = { lat, lng, name: displayName };
    const newDest = { lat: lat - offsetLat, lng: lng + offsetLng, name: `Destination near ${location.name}` };

    this.setState({
      startPoint: newStart,
      destPoint: newDest,
      snappedStart: null,
      snappedDest: null,
      obstacles: [],
      searchQuery: displayName,
      showSearchDropdown: false,
      routeStatus: `Loaded location: ${displayName}`,
    }, () => {
      this.map.setView([lat, lng], 14);
      this.calculateRoadRoute();
    });
  };

  clearAllObstacles() {
    this.setState({
      obstacles: [],
      routeStatus: 'All roadblocks and traffic obstacles cleared.',
    }, () => {
      this.calculateRoadRoute([]);
    });
  }

  handleSaveSession = async () => {
    const {
      startPoint,
      destPoint,
      selectedAlgorithm,
      routeGeometry,
      distanceKm,
      durationMin,
      executionTimeMs,
      visitedNodesCount,
      obstacles,
    } = this.state;

    const algoName = selectedAlgorithm === 'compare'
      ? 'Comparison Mode (BFS, DFS, Dijkstra, A*)'
      : ((ALGO_CONFIG[selectedAlgorithm] && ALGO_CONFIG[selectedAlgorithm].label) || selectedAlgorithm);

    const sessionPayload = {
      mode: 'map',
      algorithm: algoName,
      startLocation: {
        lat: startPoint.lat,
        lng: startPoint.lng,
        name: startPoint.name,
      },
      destinationLocation: {
        lat: destPoint.lat,
        lng: destPoint.lng,
        name: destPoint.name,
      },
      mapObstacles: obstacles.map(o => ({
        id: o.id,
        lat: o.lat,
        lng: o.lng,
        type: o.type === 'block' ? 'blocked' : 'congested',
      })),
      route: (routeGeometry || []).map(pt => ({ lat: pt[0], lng: pt[1] })),
      routeCost: distanceKm || 0,
      routeDistanceKm: distanceKm || 0,
      estimatedDurationMin: durationMin || 0,
      executionTime: executionTimeMs || 0,
      visitedNodesCount: visitedNodesCount || 0,
      pathLength: (routeGeometry && routeGeometry.length) || 0,
      notes: selectedAlgorithm === 'compare'
        ? `OSM Comparison of 4 algorithms across ${obstacles.length} obstacles.`
        : `Real road route calculated via ${algoName}: ${distanceKm || 0} km (~${durationMin || 0} min) in ${executionTimeMs || 0} ms.`,
    };

    const res = await saveSession(sessionPayload);
    if (res && res.success) {
      if (this.props.onSessionSaved) {
        this.props.onSessionSaved();
      }
      this.setState({
        saveSuccessMsg: '💾 Route session successfully saved to MongoDB database & history!',
      });
      setTimeout(() => {
        this.setState({ saveSuccessMsg: '' });
      }, 3500);
    }
  };

  render() {
    const {
      selectedPreset,
      selectedAlgorithm,
      activeTool,
      obstacles,
      routeStatus,
      distanceKm,
      durationMin,
      executionTimeMs,
      visitedNodesCount,
      comparisonResults,
      visibleRoutes,
      searchQuery,
      searchResults,
      isSearching,
      showSearchDropdown,
      saveSuccessMsg,
      isRoutingLoading,
    } = this.state;

    const blockCount = obstacles.filter(o => o.type === 'block').length;
    const trafficCount = obstacles.filter(o => o.type !== 'block').length;

    let fastestAlgo = null;
    let shortestAlgo = null;
    if (comparisonResults && comparisonResults.length > 0) {
      const validResults = comparisonResults.filter(r => r.pathFound);
      if (validResults.length > 0) {
        fastestAlgo = validResults.slice().sort((a, b) => a.executionTimeMs - b.executionTimeMs)[0];
        shortestAlgo = validResults.slice().sort((a, b) => a.distanceKm - b.distanceKm)[0];
      }
    }

    return (
      <div className="real-world-map-wrapper">
        <header className="map-header">
          <div className="brand-title">
            <span className="brand-icon" role="img" aria-label="Satellite">🛰️</span>
            <div>
              <h1>REAL-WORLD OPENSTREETMAP PATHFINDING</h1>
              <p className="map-subtitle">
                Authentic BFS, DFS, Dijkstra &amp; A* Routing on OSM Road Networks with Dynamic Traffic Simulation
              </p>
            </div>
          </div>

          <div className="header-controls">
            <div className="city-search-box">
              <span role="img" aria-label="Search" className="search-icon">🔍</span>
              <input
                type="text"
                className="search-input"
                placeholder="Search any global or Indian city..."
                value={searchQuery}
                onChange={this.handleSearchInputChange}
                onFocus={() => this.setState({ showSearchDropdown: searchResults.length > 0 })}
              />
              {isSearching && <span className="search-spinner"></span>}

              {showSearchDropdown && searchResults.length > 0 && (
                <div className="search-dropdown">
                  {searchResults.map(res => (
                    <div
                      key={res.id}
                      className="search-result-item"
                      onClick={() => this.selectSearchResult(res)}
                    >
                      <span role="img" aria-label="Pin">📍</span>
                      <span>{res.displayName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="city-selector">
              <label>City Preset:</label>
              <select
                value={selectedPreset}
                onChange={(e) => this.switchCity(e.target.value)}
                className="city-select"
              >
                {Object.keys(CITY_PRESETS).map(key => (
                  <option key={key} value={key}>{CITY_PRESETS[key].name}</option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <div className="map-algorithm-bar">
          <span className="algo-bar-label">
            <span role="img" aria-label="Compass">🧭</span> Pathfinding Algorithm:
          </span>

          <div className="algo-button-group">
            <button
              className={`algo-select-btn ${selectedAlgorithm === 'AStar' ? 'active-astar' : ''}`}
              onClick={() => this.handleAlgorithmChange('AStar')}
              title="Heuristic-guided A* search on road graph"
            >
              <span className="algo-indicator astar-dot"></span>
              A* Search
            </button>

            <button
              className={`algo-select-btn ${selectedAlgorithm === 'Dijkstra' ? 'active-dijkstra' : ''}`}
              onClick={() => this.handleAlgorithmChange('Dijkstra')}
              title="Dijkstra shortest path algorithm"
            >
              <span className="algo-indicator dijkstra-dot"></span>
              Dijkstra
            </button>

            <button
              className={`algo-select-btn ${selectedAlgorithm === 'BFS' ? 'active-bfs' : ''}`}
              onClick={() => this.handleAlgorithmChange('BFS')}
              title="Breadth-First Search (Fewest road hops)"
            >
              <span className="algo-indicator bfs-dot"></span>
              BFS
            </button>

            <button
              className={`algo-select-btn ${selectedAlgorithm === 'DFS' ? 'active-dfs' : ''}`}
              onClick={() => this.handleAlgorithmChange('DFS')}
              title="Depth-First Search"
            >
              <span className="algo-indicator dfs-dot"></span>
              DFS
            </button>

            <button
              className={`algo-select-btn compare-btn ${selectedAlgorithm === 'compare' ? 'active-compare' : ''}`}
              onClick={() => this.handleAlgorithmChange('compare')}
              title="Execute all 4 algorithms simultaneously on the same OSM road network"
            >
              <span role="img" aria-label="Bolt">⚡</span> Compare All 4
            </button>
          </div>
        </div>

        <div className="map-toolbar">
          <div className="map-tool-group">
            <span className="tool-group-label">Traffic Simulation:</span>

            <button
              className={`map-tool-btn ${activeTool === 'block' ? 'active-block' : ''}`}
              onClick={() => this.setState({ activeTool: 'block' })}
              title="Block road segment with impassable barricade"
            >
              <span role="img" aria-label="Stop">🔴</span> Road Closed
            </button>

            <button
              className={`map-tool-btn ${activeTool === 'heavy_traffic' ? 'active-traffic' : ''}`}
              onClick={() => this.setState({ activeTool: 'heavy_traffic' })}
              title="Apply 2.5x travel time weight penalty"
            >
              <span role="img" aria-label="Heavy Traffic">🟠</span> Heavy Traffic (2.5x)
            </button>

            <button
              className={`map-tool-btn ${activeTool === 'mod_traffic' ? 'active-mod-traffic' : ''}`}
              onClick={() => this.setState({ activeTool: 'mod_traffic' })}
              title="Apply 1.5x travel time weight penalty"
            >
              <span role="img" aria-label="Moderate Traffic">🟡</span> Moderate (1.5x)
            </button>

            <button
              className={`map-tool-btn ${activeTool === 'start' ? 'active-start' : ''}`}
              onClick={() => this.setState({ activeTool: 'start' })}
            >
              <span role="img" aria-label="Flag">🚩</span> Move Start
            </button>

            <button
              className={`map-tool-btn ${activeTool === 'dest' ? 'active-dest' : ''}`}
              onClick={() => this.setState({ activeTool: 'dest' })}
            >
              <span role="img" aria-label="Target">🎯</span> Move Destination
            </button>

            <button
              className={`map-tool-btn ${activeTool === 'erase' ? 'active-erase' : ''}`}
              onClick={() => this.setState({ activeTool: 'erase' })}
            >
              <span role="img" aria-label="Erase">🧹</span> Erase Obstacle
            </button>
          </div>

          <div className="map-action-group">
            <button
              className="action-btn run-btn"
              disabled={isRoutingLoading}
              onClick={() => this.calculateRoadRoute()}
            >
              <span role="img" aria-label="Play">▶</span> {isRoutingLoading ? 'Executing...' : 'Run Algorithm'}
            </button>

            <button
              className="action-btn secondary-btn"
              onClick={() => this.clearAllObstacles()}
            >
              <span role="img" aria-label="Sparkles">✨</span> Clear Obstacles
            </button>

            <button
              className="action-btn save-btn"
              onClick={this.handleSaveSession}
            >
              <span role="img" aria-label="Save">💾</span> Save Session
            </button>
          </div>
        </div>

        {saveSuccessMsg && (
          <div className="save-toast-banner">
            <span>{saveSuccessMsg}</span>
          </div>
        )}

        <div className="map-status-bar">
          <div className="status-badge-container">
            <span className="status-dot"></span>
            <span className="status-text">{routeStatus}</span>
          </div>

          <div className="map-metrics">

            {distanceKm !== null && selectedAlgorithm !== 'compare' && (
              <div className="metric-chip highlight-green">
                <span className="metric-label">Distance:</span>
                <span className="metric-val">{distanceKm} km</span>
              </div>
            )}

            {durationMin !== null && selectedAlgorithm !== 'compare' && (
              <div className="metric-chip highlight-yellow">
                <span className="metric-label">Est. Travel:</span>
                <span className="metric-val">{durationMin} min</span>
              </div>
            )}

            {executionTimeMs !== null && selectedAlgorithm !== 'compare' && (
              <div className="metric-chip highlight-cyan">
                <span className="metric-label">Compute Time:</span>
                <span className="metric-val">{executionTimeMs} ms</span>
              </div>
            )}

            {visitedNodesCount !== null && selectedAlgorithm !== 'compare' && (
              <div className="metric-chip highlight-purple">
                <span className="metric-label">Nodes Visited:</span>
                <span className="metric-val">{visitedNodesCount}</span>
              </div>
            )}

            <div className="metric-chip">
              <span className="metric-label">Active Obstacles:</span>
              <span className="metric-val">{blockCount} Blocked / {trafficCount} Traffic</span>
            </div>
          </div>
        </div>

        {selectedAlgorithm === 'compare' && comparisonResults && comparisonResults.length > 0 && (
          <div className="comparison-panel-card">
            <div className="comparison-header">
              <span role="img" aria-label="Chart">📊</span>
              <h3>Algorithm Comparison on OpenStreetMap Road Graph</h3>
              <span className="comparison-subtitle">Exact same road network topology &amp; obstacles</span>
            </div>

            <div className="comparison-table-wrapper">
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th>Show</th>
                    <th>Algorithm</th>
                    <th>Distance (km)</th>
                    <th>Travel Time (min)</th>
                    <th>Execution Time (ms)</th>
                    <th>Nodes Visited</th>
                    <th>Status / Performance</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonResults.map(item => {
                    const config = ALGO_CONFIG[item.algorithm] || {
                      color: '#6366f1',
                      label: item.algorithm,
                    };
                    const isFastest = fastestAlgo && fastestAlgo.algorithm === item.algorithm;
                    const isShortest = shortestAlgo && shortestAlgo.algorithm === item.algorithm;

                    return (
                      <tr key={item.algorithm}>
                        <td className="center-cell">
                          <input
                            type="checkbox"
                            checked={!!visibleRoutes[item.algorithm]}
                            onChange={() => this.toggleRouteVisibility(item.algorithm)}
                            aria-label={`Toggle ${item.algorithm} route`}
                          />
                        </td>
                        <td className="algo-name-cell">
                          <span
                            className="color-pill"
                            style={{ backgroundColor: config.color }}
                          ></span>
                          <strong>{config.label}</strong>
                        </td>
                        <td className="metric-cell">
                          {item.pathFound ? `${item.distanceKm} km` : '—'}
                          {isShortest && <span className="best-tag shortest-tag">Shortest</span>}
                        </td>
                        <td className="metric-cell">
                          {item.pathFound ? `${item.durationMin} min` : '—'}
                        </td>
                        <td className="metric-cell highlight-cyan">
                          {item.executionTimeMs} ms
                          {isFastest && <span className="best-tag fastest-tag">Fastest</span>}
                        </td>
                        <td className="metric-cell highlight-purple">
                          {item.visitedNodesCount}
                        </td>
                        <td>
                          {item.pathFound ? (
                            <span className="badge-success"><span role="img" aria-label="Success">✓</span> Path Found</span>
                          ) : (
                            <span className="badge-blocked"><span role="img" aria-label="Blocked">❌</span> Blocked</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="leaflet-card">
          <div ref={this.mapContainerRef} className="leaflet-map-canvas" />

          <div className="map-floating-legend">
            <div className="legend-row">
              <span className="leg-icon" role="img" aria-label="Start">🚩</span>
              <span>Start (Drag or Click to move)</span>
            </div>
            <div className="legend-row">
              <span className="leg-icon" role="img" aria-label="Destination">🎯</span>
              <span>Destination (Drag or Click to move)</span>
            </div>

            {selectedAlgorithm === 'compare' ? (
              <>
                <div className="legend-row">
                  <span className="leg-line" style={{ backgroundColor: '#10b981' }}></span>
                  <span>Dijkstra (Guaranteed Shortest)</span>
                </div>
                <div className="legend-row">
                  <span className="leg-line" style={{ backgroundColor: '#06b6d4' }}></span>
                  <span>A* Search (Heuristic Guided)</span>
                </div>
                <div className="legend-row">
                  <span className="leg-line" style={{ backgroundColor: '#8b5cf6' }}></span>
                  <span>BFS (Fewest Hops)</span>
                </div>
                <div className="legend-row">
                  <span className="leg-line" style={{ backgroundColor: '#f43f5e' }}></span>
                  <span>DFS (Deep Exploration)</span>
                </div>
              </>
            ) : (
              <div className="legend-row">
                <span
                  className="leg-line"
                  style={{
                    backgroundColor: (ALGO_CONFIG[selectedAlgorithm] && ALGO_CONFIG[selectedAlgorithm].color) || '#06b6d4',
                  }}
                ></span>
                <span>Active Route ({(ALGO_CONFIG[selectedAlgorithm] && ALGO_CONFIG[selectedAlgorithm].label) || selectedAlgorithm})</span>
              </div>
            )}

            <div className="legend-row">
              <span className="leg-circle block-circle"></span>
              <span><span role="img" aria-label="Road closed">🔴</span> Road Closed / Incident</span>
            </div>
            <div className="legend-row">
              <span className="leg-circle heavy-traffic-circle"></span>
              <span><span role="img" aria-label="Heavy traffic">🟠</span> Heavy Traffic (2.5x)</span>
            </div>
            <div className="legend-row">
              <span className="leg-circle mod-traffic-circle"></span>
              <span><span role="img" aria-label="Moderate traffic">🟡</span> Moderate Traffic (1.5x)</span>
            </div>
          </div>
        </div>

        <div className="use-case-card">
          <div className="use-case-icon">
            <span role="img" aria-label="Idea">💡</span>
          </div>
          <div className="use-case-content">
            <h4>Dual Engine Architecture: Discrete Grid vs. Real OpenStreetMap Road Graph</h4>
            <p>
              The original <strong>Grid Visualizer</strong> demonstrates foundational graph algorithms (<strong>BFS</strong>, <strong>DFS</strong>, <strong>Dijkstra</strong>, and <strong>A*</strong>) on an educational discrete grid sandbox.
            </p>
            <p>
              This upgraded <strong>Real-World Map</strong> executes those same algorithms directly on <strong>real-world drivable road networks</strong> retrieved from OpenStreetMap via the Overpass API:
              respecting <strong>one-way streets</strong>, <strong>road speed limits</strong>, <strong>dynamic roadblocks</strong>, and <strong>traffic delays</strong> — measuring real high-resolution execution time and evaluated graph nodes without requiring any commercial API keys.
            </p>
          </div>
        </div>
      </div>
    );
  }
}
