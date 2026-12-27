import React from 'react';
import './NavBar.css';

export default function NavBar({ activeTab, onSelectTab, savedCount }) {
  return (
    <nav className="app-nav-container">
      <div className="app-nav-brand">
        <span className="nav-logo" role="img" aria-label="Compass">🧭</span>
        <div className="nav-brand-text">
          <span className="brand-main">PATH FINDER</span>
        </div>
      </div>

      <div className="app-nav-tabs">
        <button
          className={`nav-tab-btn ${activeTab === 'visualizer' ? 'active' : ''}`}
          onClick={() => onSelectTab('visualizer')}
        >
          <span role="img" aria-label="Grid" className="tab-icon">▦</span>
          <span>Visualizer</span>
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'map' ? 'active' : ''}`}
          onClick={() => onSelectTab('map')}
        >
          <span role="img" aria-label="Map" className="tab-icon">🗺️</span>
          <span>Real-World Map</span>
          <span className="nav-badge-pill">SMART ROUTE</span>
        </button>

        <button
          className={`nav-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          onClick={() => onSelectTab('history')}
        >
          <span role="img" aria-label="History" className="tab-icon">📜</span>
          <span>History</span>
          {typeof savedCount === 'number' && savedCount > 0 && (
            <span className="nav-count-badge">{savedCount}</span>
          )}
        </button>
      </div>
    </nav>
  );
}
