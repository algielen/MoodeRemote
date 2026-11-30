import { useCallback } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Android 13+ (API 33+) requires the NEARBY_WIFI_DEVICES runtime permission for mDNS
 * (NSD browsing and multicast sockets). On older versions CHANGE_WIFI_MULTICAST_STATE
 * alone suffices (it is a normal, install-time permission).
 *
 * The request is only triggered from a user gesture (the Discover button): firing it
 * at mount races with the notification permission request and the dialog can get
 * cancelled, leaving the promise unresolved.
 */
export function useNearbyDevicesPermission(): {
  check: () => Promise<boolean>;
  request: () => Promise<boolean>;
} {
  const check = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android' || Platform.Version < 33) return true;
    try {
      return await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
    } catch {
      return false;
    }
  }, []);

  const request = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android' || Platform.Version < 33) return true;
    if (await check()) return true;
    try {
      // Race with a timeout: if the system dialog is dismissed without an answer
      // (callback lost), fall back to the current grant state instead of hanging.
      const result = await Promise.race([
        PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES, {
          title: 'Find moOde on your network',
          message:
            'MoodeRemote uses "nearby devices" to discover your moOde player via mDNS on the local network.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }),
        new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), 60000)),
      ]);
      if (result === PermissionsAndroid.RESULTS.GRANTED) return true;
      return await check();
    } catch {
      return false;
    }
  }, [check]);

  return { check, request };
}
