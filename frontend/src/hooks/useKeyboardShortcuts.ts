import { useEffect } from 'react';
import { useLibraryContext } from '../contexts/LibraryContext';
import { usePlayerContext } from '../contexts/PlayerContext';

export function useKeyboardShortcuts() {
  const {
    currentTrack,
    togglePlayPause,
    nextTrack,
    previousTrack,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    setActivePanel,
  } = usePlayerContext();
  const { toggleFavorite } = useLibraryContext();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        void nextTrack();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        void previousTrack();
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 's' || e.key === 'S') {
        toggleShuffle();
      } else if (e.key === 'r' || e.key === 'R') {
        cycleRepeat();
      } else if ((e.key === 'f' || e.key === 'F') && currentTrack) {
        toggleFavorite(currentTrack.id);
      } else if (e.key === 'Escape') {
        setActivePanel('player');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentTrack,
    cycleRepeat,
    nextTrack,
    previousTrack,
    setActivePanel,
    toggleFavorite,
    toggleMute,
    togglePlayPause,
    toggleShuffle,
  ]);
}

