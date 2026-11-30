import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { normalizeBaseUrl } from '../api/client';

interface SettingsState {
  /**
   * Normalized base URL of the moOde instance, e.g. http://192.168.1.50.
   * `null` until the user configures it on first start (the app then opens
   * the Settings screen first).
   */
  baseUrl: string | null;
  /** How often playback status is polled, in milliseconds */
  pollIntervalMs: number;
  setBaseUrl: (raw: string) => void;
  setPollIntervalMs: (ms: number) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      baseUrl: null,
      pollIntervalMs: 1000,
      setBaseUrl: (raw) => set({ baseUrl: normalizeBaseUrl(raw) || null }),
      setPollIntervalMs: (ms) => set({ pollIntervalMs: Math.min(60_000, Math.max(250, ms)) }),
    }),
    {
      name: 'mooderemote-settings',
      version: 2,
      storage: createJSONStorage(() => Storage),
      migrate: (persisted) => {
        const p = (persisted ?? {}) as { baseUrl?: unknown; pollIntervalMs?: unknown };
        return {
          baseUrl: typeof p.baseUrl === 'string' && p.baseUrl !== '' ? p.baseUrl : null,
          pollIntervalMs: typeof p.pollIntervalMs === 'number' ? p.pollIntervalMs : 1000,
        };
      },
    },
  ),
);
