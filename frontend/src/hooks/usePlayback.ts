import { usePlayerContext } from '../contexts/PlayerContext';

export function usePlayback() {
  return usePlayerContext();
}

