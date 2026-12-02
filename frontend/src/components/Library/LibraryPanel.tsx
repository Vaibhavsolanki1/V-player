import React, { useMemo, useRef, useState } from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import { useMusicLibrary } from '../../hooks/useMusicLibrary';
import { usePlayback } from '../../hooks/usePlayback';
import { formatDuration } from '../../services/storage';
import type { Playlist, Track } from '../../types/music';
import type { LibraryTab } from '../../types/player';
import './LibraryPanel.css';

const TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: 'all', label: 'All Songs' },
  { id: 'recent', label: 'Recent' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'playlists', label: 'Playlists' },
];

export const LibraryPanel: React.FC = () => {
  const {
    tracks,
    playlists,
    favoriteIds,
    recentIds,
    importLocalFiles,
    removeTrack,
    toggleFavorite,
    isFavorite,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
  } = useMusicLibrary();

  const { activeProvider, currentTrack, playTrack, addToQueue, notify } = usePlayback();

  const [tab, setTab] = useState<LibraryTab>('all');
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<'title' | 'artist' | 'recent'>('recent');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const scopedTracks = useMemo(
    () => tracks.filter((t) => t.provider === activeProvider),
    [tracks, activeProvider],
  );

  const displayedTracks = useMemo(() => {
    let base: Track[] = scopedTracks;
    if (tab === 'favorites') {
      base = scopedTracks.filter((t) => favoriteIds.includes(t.id));
    } else if (tab === 'recent') {
      base = recentIds
        .map((id) => scopedTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
    }

    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q),
        )
      : base;

    if (sortBy === 'title') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'artist') {
      return [...filtered].sort((a, b) => a.artist.localeCompare(b.artist));
    }
    return filtered;
  }, [scopedTracks, tab, favoriteIds, recentIds, filterText, sortBy]);

  const albums = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of scopedTracks) {
      const list = map.get(t.album) ?? [];
      list.push(t);
      map.set(t.album, list);
    }
    return Array.from(map.entries());
  }, [scopedTracks]);

  const artists = useMemo(() => {
    const map = new Map<string, Track[]>();
    for (const t of scopedTracks) {
      const list = map.get(t.artist) ?? [];
      list.push(t);
      map.set(t.artist, list);
    }
    return Array.from(map.entries());
  }, [scopedTracks]);

  const selectedPlaylist: Playlist | null = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId],
  );

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const targetProvider = activeProvider === 'echo' ? 'echo' : 'local';
    const added = await importLocalFiles(files, targetProvider);
    notify(
      added.length > 0
        ? `IMPORTED ${added.length} ${targetProvider.toUpperCase()} TRACK${added.length > 1 ? 'S' : ''}`
        : 'NO SUPPORTED AUDIO FILES FOUND',
    );
    e.target.value = '';
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await createPlaylist(newPlaylistName);
    if (created) {
      setNewPlaylistName('');
      setSelectedPlaylistId(created.id);
      notify(`PLAYLIST CREATED: ${created.name.toUpperCase()}`);
    }
  };

  const playPlaylist = (pl: Playlist, shuffled = false) => {
    const plTracks = pl.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (plTracks.length === 0) {
      notify('PLAYLIST IS EMPTY');
      return;
    }
    const list = shuffled ? [...plTracks].sort(() => Math.random() - 0.5) : plTracks;
    void playTrack(list[0], list);
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <span className="panel-title">Library · {activeProvider.toUpperCase()}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac"
            multiple
            hidden
            onChange={(e) => void handleImport(e)}
          />
          <button
            type="button"
            className="retro-btn is-primary"
            onClick={() => fileInputRef.current?.click()}
          >
            + Import Audio
          </button>
        </div>
      </div>

      <div className="library-subtabs" role="tablist" aria-label="Library sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`subtab-btn ${tab === item.id ? 'is-active' : ''}`}
            onClick={() => {
              setTab(item.id);
              setSelectedPlaylistId(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {(tab === 'all' || tab === 'recent' || tab === 'favorites') && (
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <input
            type="search"
            className="retro-input"
            placeholder="Filter songs, artists, albums..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          <button
            type="button"
            className="retro-btn"
            onClick={() =>
              setSortBy((s) => (s === 'recent' ? 'title' : s === 'title' ? 'artist' : 'recent'))
            }
            title="Cycle sort order"
          >
            Sort: {sortBy}
          </button>
        </div>
      )}

      <div className="panel-scroll">
        {(tab === 'all' || tab === 'recent' || tab === 'favorites') && (
          <>
            {displayedTracks.length === 0 ? (
              <div className="empty-state">
                {activeProvider === 'local'
                  ? 'No tracks found here. Import audio files to build your local deck.'
                  : `${activeProvider.toUpperCase()} tracks appear after connecting in Settings.`}
              </div>
            ) : (
              displayedTracks.map((track) => {
                const isCurrent = currentTrack?.id === track.id;
                const fav = isFavorite(track.id);
                return (
                  <div key={track.id} className={`track-row ${isCurrent ? 'is-current' : ''}`}>
                    <img
                      className="track-row-thumb"
                      src={track.artworkUrl || DEFAULT_RETRO_ARTWORK}
                      alt=""
                      loading="lazy"
                      onClick={() => void playTrack(track, displayedTracks)}
                    />
                    <button
                      type="button"
                      className="track-row-main"
                      onClick={() => void playTrack(track, displayedTracks)}
                    >
                      <span className="track-row-title">{track.title}</span>
                      <span className="track-row-sub">
                        {track.artist} · {formatDuration(track.duration)}
                      </span>
                    </button>
                    <div className="track-row-actions">
                      <button
                        type="button"
                        className={`mini-btn ${fav ? 'is-fav' : ''}`}
                        onClick={() => toggleFavorite(track.id)}
                        title="Favorite"
                      >
                        {fav ? '♥' : '♡'}
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => addToQueue(track, true)}
                        title="Play Next"
                      >
                        Next
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => addToQueue(track, false)}
                        title="Add to Queue"
                      >
                        +Q
                      </button>
                      {playlists.length > 0 && (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => {
                            void addTrackToPlaylist(playlists[0].id, track.id);
                            notify(`ADDED TO ${playlists[0].name.toUpperCase()}`);
                          }}
                          title={`Add to ${playlists[0].name}`}
                        >
                          +PL
                        </button>
                      )}
                      {!track.isDemo && (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => void removeTrack(track.id)}
                          title="Delete local track"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'albums' &&
          (albums.length === 0 ? (
            <div className="empty-state">No albums available for this provider.</div>
          ) : (
            albums.map(([albumName, albumTracks]) => (
              <div key={albumName} className="group-card">
                <div className="track-row-main" style={{ cursor: 'default' }}>
                  <span className="track-row-title">{albumName}</span>
                  <span className="track-row-sub">{albumTracks.length} track(s)</span>
                </div>
                <button
                  type="button"
                  className="retro-btn"
                  onClick={() => void playTrack(albumTracks[0], albumTracks)}
                >
                  Play
                </button>
              </div>
            ))
          ))}

        {tab === 'artists' &&
          (artists.length === 0 ? (
            <div className="empty-state">No artists available for this provider.</div>
          ) : (
            artists.map(([artistName, artistTracks]) => (
              <div key={artistName} className="group-card">
                <div className="track-row-main" style={{ cursor: 'default' }}>
                  <span className="track-row-title">{artistName}</span>
                  <span className="track-row-sub">{artistTracks.length} track(s)</span>
                </div>
                <button
                  type="button"
                  className="retro-btn"
                  onClick={() => void playTrack(artistTracks[0], artistTracks)}
                >
                  Play
                </button>
              </div>
            ))
          ))}

        {tab === 'playlists' && !selectedPlaylist && (
          <>
            <form className="playlist-create-row" onSubmit={(e) => void handleCreatePlaylist(e)}>
              <input
                type="text"
                className="retro-input"
                placeholder="New playlist name..."
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
              />
              <button type="submit" className="retro-btn is-primary">
                Create
              </button>
            </form>

            {playlists.length === 0 ? (
              <div className="empty-state">No playlists yet. Create one above.</div>
            ) : (
              playlists.map((pl) => (
                <div key={pl.id} className="group-card">
                  {renamingId === pl.id ? (
                    <div style={{ display: 'flex', gap: 6, flex: 1 }}>
                      <input
                        className="retro-input"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                      />
                      <button
                        type="button"
                        className="retro-btn is-primary"
                        onClick={() => {
                          void renamePlaylist(pl.id, renameDraft);
                          setRenamingId(null);
                        }}
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="track-row-main"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                      >
                        <span className="track-row-title">{pl.name}</span>
                        <span className="track-row-sub">{pl.trackIds.length} track(s)</span>
                      </button>
                      <div className="track-row-actions">
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => playPlaylist(pl, false)}
                        >
                          Play
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => playPlaylist(pl, true)}
                        >
                          Shuffle
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => {
                            setRenamingId(pl.id);
                            setRenameDraft(pl.name);
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => void deletePlaylist(pl.id)}
                        >
                          Del
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </>
        )}

        {tab === 'playlists' && selectedPlaylist && (
          <>
            <div className="group-card">
              <button
                type="button"
                className="retro-btn"
                onClick={() => setSelectedPlaylistId(null)}
              >
                ← Back
              </button>
              <span className="panel-title">{selectedPlaylist.name}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="retro-btn is-primary"
                  onClick={() => playPlaylist(selectedPlaylist, false)}
                >
                  Play All
                </button>
                <button
                  type="button"
                  className="retro-btn"
                  onClick={() => playPlaylist(selectedPlaylist, true)}
                >
                  Shuffle
                </button>
              </div>
            </div>

            {selectedPlaylist.trackIds.length === 0 ? (
              <div className="empty-state">
                Empty playlist. Use +PL on any song in All Songs to add tracks.
              </div>
            ) : (
              selectedPlaylist.trackIds.map((tid, idx) => {
                const track = tracks.find((t) => t.id === tid);
                if (!track) return null;
                return (
                  <div key={`${tid}-${idx}`} className="track-row">
                    <img
                      className="track-row-thumb"
                      src={track.artworkUrl || DEFAULT_RETRO_ARTWORK}
                      alt=""
                      loading="lazy"
                      onClick={() => void playTrack(track)}
                    />
                    <button
                      type="button"
                      className="track-row-main"
                      onClick={() => void playTrack(track)}
                    >
                      <span className="track-row-title">{track.title}</span>
                      <span className="track-row-sub">{track.artist}</span>
                    </button>
                    <div className="track-row-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        disabled={idx === 0}
                        onClick={() =>
                          void reorderPlaylistTracks(selectedPlaylist.id, idx, idx - 1)
                        }
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        disabled={idx === selectedPlaylist.trackIds.length - 1}
                        onClick={() =>
                          void reorderPlaylistTracks(selectedPlaylist.id, idx, idx + 1)
                        }
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() =>
                          void removeTrackFromPlaylist(selectedPlaylist.id, tid)
                        }
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
};

