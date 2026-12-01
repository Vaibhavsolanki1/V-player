import React, { useState } from 'react';
import { usePlayback } from '../../hooks/usePlayback';
import type { MusicProviderId } from '../../types/music';
import type { ActivePanel } from '../../types/player';
import './SourceSelector.css';

const SOURCES: Array<{ id: MusicProviderId; label: string }> = [
  { id: 'local', label: 'Local' },
  { id: 'apple', label: 'Apple Music' },
  { id: 'echo', label: 'Echo Music' },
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
    if (id === 'echo') {
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="8" cy="8" r="2.6" />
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

