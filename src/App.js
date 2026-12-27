import React, { useState, useEffect } from 'react';
import './App.css';
import NavBar from './components/Navigation/NavBar';
import PathfindingVisualizer from './PathfindingVisualizer/PathfindingVisualizer';
import RealWorldMap from './components/RealWorldMap/RealWorldMap';
import History from './components/History/History';
import { getSessions } from './services/api';

function App() {
  const [activeTab, setActiveTab] = useState('visualizer');
  const [savedCount, setSavedCount] = useState(0);

  const refreshCount = async () => {
    try {
      const res = await getSessions();
      if (res.success && Array.isArray(res.data)) {
        setSavedCount(res.data.length);
      }
    } catch (e) {
      console.warn('Error fetching count:', e);
    }
  };

  useEffect(() => {
    refreshCount();
  }, []);

  return (
    <div className="App">
      <NavBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        savedCount={savedCount}
      />

      <main className="app-main-content">
        {activeTab === 'visualizer' && (
          <PathfindingVisualizer onSessionSaved={refreshCount} />
        )}

        {activeTab === 'map' && (
          <RealWorldMap onSessionSaved={refreshCount} />
        )}

        {activeTab === 'history' && (
          <History onCountUpdate={setSavedCount} />
        )}
      </main>

      <footer className="app-global-footer">
        <p>
          PATH FINDER &copy; {new Date().getFullYear()} • MERN Architecture • Leaflet &amp; OpenStreetMap Integration
        </p>
      </footer>
    </div>
  );
}

export default App;
