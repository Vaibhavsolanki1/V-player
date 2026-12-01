import React, { useState } from 'react';
import { usePlayback } from '../../hooks/usePlayback';
import type { MusicProviderId } from '../../types/music';
import type { ActivePanel } from '../../types/player';
import './SourceSelector.css';

const SOURCES: Array<{ id: MusicProviderId; label: string }> = [
  { id: 'local', label: 'Local' },
  { id: 'spotify', label: 'Spotify' },
  { id: 'apple', label: 'Music' },
];

const PANELS: Array<{ id: ActivePanel; label: string }> = [
  { id: 'player', label: 'Player' },
  { id: 'library', label: 'Library' },
  { id: 'queue', label: 'Queue' },
  { id: 'search', label: 'Search' },
  { id: 'settings', label: 'Settings' },
];

export const SourceSelector: React.FC = () => {
  const { activeProvider, selectProvider, activePanel, setActivePanel } = usePlayback();
  const [menuOpen, setMenuOpen] = useState(false);

  const renderIcon = (id: MusicProviderId) => {
    if (id === 'local') {
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M1 3h5l1.5 2H15v8H1V3zm1.5 3.5V11.5h11v-5h-11z" />
        </svg>
      );
    }
    if (id === 'spotify') {
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm3.1 10.1a.55.55 0 01-.76.18c-2.08-1.27-4.7-1.56-7.79-.85a.55.55 0 11-.24-1.07c3.38-.77 6.27-.44 8.61.99.26.16.34.5.18.75zm.83-1.84a.68.68 0 01-.94.22c-2.38-1.46-6-1.89-8.82-1.03a.68.68 0 11-.4-1.3c3.22-.98 7.21-.5 9.94 1.18.32.19.42.61.22.93zm.07-1.92C9.15 5.65 4.46 5.5 1.74 6.32a.82.82 0 11-.47-1.57c3.13-.95 8.31-.76 11.6 1.19a.82.82 0 01-.87 1.4z" />
        </svg>
      );
    }
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M11.6 8.4c0-1.6 1.3-2.4 1.4-2.5-.8-1.1-2-1.3-2.4-1.3-1-.1-2 .6-2.5.6-.5 0-1.3-.6-2.2-.6-1.1 0-2.2.7-2.8 1.7-1.2 2-.3 5 .8 6.6.6.8 1.2 1.7 2.1 1.6.8 0 1.2-.5 2.2-.5 1 0 1.3.5 2.2.5.9 0 1.5-.8 2-1.6.6-.9.9-1.8.9-1.9-.1 0-1.7-.7-1.7-2.6zM9.9 3.6c.4-.5.7-1.2.6-2-.6 0-1.4.4-1.9 1-.4.5-.7 1.2-.6 1.9.7.1 1.4-.3 1.9-.9z" />
      </svg>
    );
  };

  return (
    <>
      <header className="source-bar" aria-label="Music Source Selector">
        <div className="source-tabs" role="tablist" aria-label="Music Sources">
          {SOURCES.map((source, idx) => {
            const isActive = activeProvider === source.id;
            return (
              <React.Fragment key={source.id}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`source-tab-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    void selectProvider(source.id);
                    setActivePanel('player');
                  }}
                >
                  {renderIcon(source.id)}
                  <span>{source.label}</span>
                </button>
                {idx < SOURCES.length - 1 && <span className="source-divider" aria-hidden="true" />}
              </React.Fragment>
            );
          })}
        </div>

        <span className="source-divider" aria-hidden="true" />

        <button
          type="button"
          className={`source-more-btn ${menuOpen || activePanel !== 'player' ? 'is-active' : ''}`}
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation panels"
          title="Library, Queue, Search & Settings"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="3.5" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="12.5" cy="8" r="1.4" />
          </svg>
        </button>
      </header>

      {(menuOpen || activePanel !== 'player') && (
        <nav className="panel-nav-strip" aria-label="App Panels">
          {PANELS.map((panel) => (
            <button
              key={panel.id}
              type="button"
              className={`panel-nav-pill ${activePanel === panel.id ? 'is-active' : ''}`}
              onClick={() => {
                setActivePanel(panel.id);
                if (panel.id === 'player') setMenuOpen(false);
              }}
            >
              {panel.label}
            </button>
          ))}
        </nav>
      )}
    </>
  );
};

