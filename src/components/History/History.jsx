import React, { Component } from 'react';
import { getSessions, deleteSession } from '../../services/api';
import './History.css';

export default class History extends Component {
  constructor(props) {
    super(props);
    this.state = {
      sessions: [],
      filter: 'all', // 'all', 'grid', 'map'
      isLoading: true,
      error: null,
      deletingId: null,
    };
  }

  componentDidMount() {
    this.loadSessions();
  }

  loadSessions = async () => {
    this.setState({ isLoading: true, error: null });
    const res = await getSessions();
    if (res.success) {
      this.setState({
        sessions: res.data || [],
        isLoading: false,
      });
      if (this.props.onCountUpdate) {
        this.props.onCountUpdate((res.data || []).length);
      }
    } else {
      this.setState({
        error: res.warning || 'Failed to fetch sessions from server.',
        isLoading: false,
      });
    }
  };

  handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this saved session?')) {
      this.setState({ deletingId: id });
      const res = await deleteSession(id);
      if (res.success) {
        const updated = this.state.sessions.filter(s => s._id !== id);
        this.setState({
          sessions: updated,
          deletingId: null,
        });
        if (this.props.onCountUpdate) {
          this.props.onCountUpdate(updated.length);
        }
      } else {
        alert('Failed to delete session.');
        this.setState({ deletingId: null });
      }
    }
  };

  formatDate = (isoStr) => {
    if (!isoStr) return 'Just now';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  render() {
    const { sessions, filter, isLoading, error, deletingId } = this.state;

    const filtered = sessions.filter(s => {
      if (filter === 'grid') return s.mode === 'grid';
      if (filter === 'map') return s.mode === 'map';
      return true;
    });

    return (
      <div className="history-container">
        {/* History Header */}
        <header className="history-header">
          <div className="brand-title">
            <span className="brand-icon" role="img" aria-label="Archive">📜</span>
            <div>
              <h1>SESSION ARCHIVE & HISTORY</h1>
              <p className="history-subtitle">
                Persistent MongoDB records of grid and smart map pathfinding executions
              </p>
            </div>
          </div>

          {/* Filter Pills & Refresh */}
          <div className="history-controls">
            <div className="filter-group">
              <button
                className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => this.setState({ filter: 'all' })}
              >
                All ({sessions.length})
              </button>
              <button
                className={`filter-btn ${filter === 'grid' ? 'active' : ''}`}
                onClick={() => this.setState({ filter: 'grid' })}
              >
                Grid ({sessions.filter(s => s.mode === 'grid').length})
              </button>
              <button
                className={`filter-btn ${filter === 'map' ? 'active' : ''}`}
                onClick={() => this.setState({ filter: 'map' })}
              >
                Map ({sessions.filter(s => s.mode === 'map').length})
              </button>
            </div>

            <button
              className="refresh-btn"
              onClick={this.loadSessions}
              disabled={isLoading}
              title="Refresh saved sessions"
            >
              <span role="img" aria-label="refresh">🔄</span> Refresh
            </button>
          </div>
        </header>

        {/* Content Area */}
        {isLoading ? (
          <div className="history-loading">
            <div className="spinner"></div>
            <p>Loading saved pathfinding records from database...</p>
          </div>
        ) : error ? (
          <div className="history-error">
            <span className="error-icon" role="img" aria-label="warning">⚠️</span>
            <p>{error}</p>
            <button className="secondary-btn" onClick={this.loadSessions}>Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="history-empty">
            <span className="empty-icon" role="img" aria-label="folder">📂</span>
            <h3>No Saved Sessions Found</h3>
            <p>
              Run a pathfinding algorithm on the <strong>Visualizer</strong> or <strong>Real-World Map</strong>, then click <strong>"Save Session"</strong> to record your results here!
            </p>
          </div>
        ) : (
          <div className="sessions-grid">
            {filtered.map(session => {
              const isMap = session.mode === 'map';
              return (
                <div key={session._id} className="session-card">
                  <div className="session-card-header">
                    <div className="session-badge-row">
                      <span className={`mode-badge ${isMap ? 'mode-map' : 'mode-grid'}`}>
                        {isMap ? '🛰️ REAL-WORLD MAP' : '▦ GRID VISUALIZER'}
                      </span>
                      <span className="algo-badge">{session.algorithm}</span>
                    </div>

                    <span className="session-date">{this.formatDate(session.createdAt)}</span>
                  </div>

                  <div className="session-card-body">
                    {/* Points / Coordinates */}
                    <div className="session-data-row">
                      <span className="data-label">Origin:</span>
                      <span className="data-val start-val">
                        {isMap
                          ? (session.startLocation && session.startLocation.name) ||
                            (session.startLocation && session.startLocation.lat !== undefined
                              ? `(${session.startLocation.lat.toFixed(3)}, ${session.startLocation.lng.toFixed(3)})`
                              : 'Map Origin')
                          : (session.startNode
                              ? `Row ${session.startNode.row}, Col ${session.startNode.col}`
                              : 'Grid Origin')}
                      </span>
                    </div>

                    <div className="session-data-row">
                      <span className="data-label">Destination:</span>
                      <span className="data-val dest-val">
                        {isMap
                          ? (session.destinationLocation && session.destinationLocation.name) ||
                            (session.destinationLocation && session.destinationLocation.lat !== undefined
                              ? `(${session.destinationLocation.lat.toFixed(3)}, ${session.destinationLocation.lng.toFixed(3)})`
                              : 'Map Target')
                          : (session.endNode
                              ? `Row ${session.endNode.row}, Col ${session.endNode.col}`
                              : 'Grid Target')}
                      </span>
                    </div>

                    {/* Stats Grid */}
                    <div className="session-stats-grid">
                      <div className="stat-box">
                        <span className="stat-title">{isMap ? 'Road Distance' : 'Path Length'}</span>
                        <span className="stat-number highlight-yellow">
                          {isMap
                            ? (session.routeDistanceKm ? `${session.routeDistanceKm} km` : `${session.pathLength || 0} pts`)
                            : (session.pathLength ? `${session.pathLength} steps` : 'None')}
                        </span>
                      </div>

                      <div className="stat-box">
                        <span className="stat-title">{isMap && session.executionTime ? 'Exec Time' : 'Obstacles'}</span>
                        <span className="stat-number highlight-cyan">
                          {isMap && session.executionTime
                            ? `${session.executionTime} ms`
                            : isMap
                            ? `${(session.mapObstacles && session.mapObstacles.length) || 0} zones`
                            : `${session.obstaclesCount || 0} walls`}
                        </span>
                      </div>

                      <div className="stat-box">
                        <span className="stat-title">{isMap ? 'Est. Duration' : 'Visited Nodes'}</span>
                        <span className="stat-number">
                          {isMap
                            ? (session.estimatedDurationMin ? `${session.estimatedDurationMin} min` : '< 1 min')
                            : (session.visitedNodesCount || 0)}
                        </span>
                      </div>

                      <div className="stat-box">
                        <span className="stat-title">Exec Time</span>
                        <span className="stat-number highlight-green">
                          {session.executionTime ? `${session.executionTime} ms` : '< 1 ms'}
                        </span>
                      </div>
                    </div>

                    {session.notes && (
                      <p className="session-notes">{session.notes}</p>
                    )}
                  </div>

                  <div className="session-card-footer">
                    <span className="session-id-tag">ID: {session._id.slice(-8)}</span>
                    <button
                      className="delete-btn"
                      disabled={deletingId === session._id}
                      onClick={() => this.handleDelete(session._id)}
                      title="Delete Session"
                    >
                      {deletingId === session._id ? 'Deleting...' : (
                        <span><span role="img" aria-label="trash">🗑️</span> Delete</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
}
