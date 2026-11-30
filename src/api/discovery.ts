import { Platform } from 'react-native';

import { requireNativeModule } from 'expo-modules-core';

export interface DiscoveredService {
  name: string;
  host: string;
  port: number;
}

interface MdnsDiscoveryNativeModule {
  discoverMoode(timeoutMs: number): Promise<DiscoveredService[]>;
}

let nativeModule: MdnsDiscoveryNativeModule | null | undefined;

function getNativeModule(): MdnsDiscoveryNativeModule | null {
  if (Platform.OS !== 'android') return null;
  if (nativeModule === undefined) {
    try {
      nativeModule = requireNativeModule<MdnsDiscoveryNativeModule>('MdnsDiscovery');
    } catch {
      nativeModule = null;
    }
  }
  return nativeModule;
}

/**
 * Browses the LAN via mDNS (Android NSD) for moOde's advertised services.
 * Resolves to an empty array on non-Android platforms or when nothing is found.
 */
export async function discoverMoode(timeoutMs = 5000): Promise<DiscoveredService[]> {
  const mod = getNativeModule();
  if (!mod) return [];
  try {
    return await mod.discoverMoode(timeoutMs);
  } catch {
    return [];
  }
}

/** Builds the moOde base URL from the best discovered candidate (port 80 preferred). */
export function moodeUrlFromCandidate(services: DiscoveredService[]): string | null {
  if (services.length === 0) return null;
  const sorted = [...services].sort(
    (a, b) => Number(b.port === 80) - Number(a.port === 80) || a.name.localeCompare(b.name),
  );
  const best = sorted[0];
  if (!best) return null;
  return best.port === 80 ? `http://${best.host}` : `http://${best.host}:${best.port}`;
}
