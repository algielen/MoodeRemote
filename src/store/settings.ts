import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_BASE_URL, normalizeBaseUrl } from '../api/client';

interface SettingsState {
  /** Normalized base URL of the moOde instance, e.g. http://moode.local */
  baseUrl: string;
  /** How often playback status is polled, in milliseconds */
  pollIntervalMs: number;
  setBaseUrl: (raw: string) => void;
  setPollIntervalMs: (ms: number) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      baseUrl: DEFAULT_BASE_URL,
      pollIntervalMs: 1000,
      setBaseUrl: (raw) => set({ baseUrl: normalizeBaseUrl(raw) }),
      setPollIntervalMs: (ms) => set({ pollIntervalMs: Math.min(60_000, Math.max(250, ms)) }),
    }),
    {
      name: 'mooderemote-settings',
      version: 1,
      storage: createJSONStorage(() => Storage),
    },
  ),
);
