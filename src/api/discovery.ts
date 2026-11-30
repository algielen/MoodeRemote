import { Platform } from 'react-native';

import { requireNativeModule } from 'expo-modules-core';

import { normalizeBaseUrl } from './client';

export interface DiscoveredService {
  name: string;
  host: string;
  port: number;
}

interface MdnsDiscoveryNativeModule {
  discoverMoode(timeoutMs: number): Promise<DiscoveredService[]>;
  resolveHost(host: string, timeoutMs: number): Promise<string | null>;
}

/** moOde's default mDNS hostname — used as a fallback when service browsing finds nothing. */
export const DEFAULT_MOODE_HOST = 'moode.local';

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

/**
 * Resolves a hostname to an IP address via the native module (raw mDNS query for
 * `.local` names, system resolver otherwise). Null when it cannot be resolved.
 */
export async function resolveHost(host: string, timeoutMs = 4000): Promise<string | null> {
  const mod = getNativeModule();
  if (!mod) return null;
  try {
    return await mod.resolveHost(host.trim(), timeoutMs);
  } catch {
    return null;
  }
}

/**
 * Normalizes a user-entered moOde URL and, when its host is a `.local` (mDNS) name,
 * resolves it to an IP via mDNS and rewrites the URL to use the IP — Android's own
 * resolver cannot be relied on for `.local`. Returns null when resolution fails.
 */
export async function resolveMoodeUrl(raw: string, timeoutMs = 4000): Promise<string | null> {
  const normalized = normalizeBaseUrl(raw);
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }
  if (!/\.local$/i.test(url.hostname)) return normalized;
  const ip = await resolveHost(url.hostname, timeoutMs);
  if (!ip) return null;
  const port = url.port ? `:${url.port}` : '';
  return `${url.protocol.replace(':', '')}://${ip}${port}`;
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
