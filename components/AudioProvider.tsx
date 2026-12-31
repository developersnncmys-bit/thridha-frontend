'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

type AudioContextValue = {
  unlocked: boolean;
  muted: boolean;
  startAudio: () => void;
  markEntered: () => void;
  toggle: () => void;
  setVolume: (v: number) => void;
};

const AudioCtx = createContext<AudioContextValue | null>(null);

export default function AudioProvider({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);

  const startAudio = useCallback(() => {}, []);
  const markEntered = useCallback(() => { setUnlocked(true); }, []);
  const toggle = useCallback(() => {}, []);
  const setVolume = useCallback((_v: number) => {}, []);

  const value = useMemo(
    () => ({ unlocked, muted: true, startAudio, markEntered, toggle, setVolume }),
    [unlocked, startAudio, markEntered, toggle, setVolume],
  );

  return <AudioCtx.Provider value={value}>{children}</AudioCtx.Provider>;
}

export function useAudio() {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error('useAudio must be used inside AudioProvider');
  return ctx;
}
