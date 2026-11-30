// Registers the react-native-track-player MusicService in the Android manifest.
// react-native-track-player v4 ships no Expo config plugin of its own, so we add
// the service declared in its android/src/main/AndroidManifest.xml here.
const { withAndroidManifest } = require('expo/config-plugins');

const SERVICE_NAME = 'com.doublesymmetry.trackplayer.service.MusicService';

function withTrackPlayerService(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    const applications = manifest.manifest.application;
    if (!applications || applications.length === 0) return cfg;
    const app = applications[0];
    const services = app.service ?? (app.service = []);
    const exists = services.some((s) => s.$ && s.$['android:name'] === SERVICE_NAME);
    if (!exists) {
      services.push({
        $: {
          'android:name': SERVICE_NAME,
          'android:enabled': 'true',
          'android:exported': 'true',
          'android:foregroundServiceType': 'mediaPlayback',
        },
        'intent-filter': [
          { action: [{ $: { 'android:name': 'android.intent.action.MEDIA_BUTTON' } }] },
        ],
      });
    }
    return cfg;
  });
}

module.exports = withTrackPlayerService;
