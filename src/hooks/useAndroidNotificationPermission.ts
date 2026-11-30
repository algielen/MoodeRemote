import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

/**
 * Android 13+ requires the POST_NOTIFICATIONS runtime permission before the
 * media notification from react-native-track-player becomes visible.
 */
export function useAndroidNotificationPermission(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    Notifications.requestPermissionsAsync().catch(() => {
      // Permission denied: the media notification simply will not be shown.
    });
  }, []);
}
