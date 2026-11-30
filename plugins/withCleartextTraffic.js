// moOde serves plain HTTP on the LAN, and Android blocks cleartext by default.
// This sets android:usesCleartextTraffic="true" on the <application> element.
const { withAndroidManifest } = require('expo/config-plugins');

function withCleartextTraffic(config) {
  return withAndroidManifest(config, (cfg) => {
    const applications = cfg.modResults.manifest.application;
    if (applications && applications.length > 0) {
      applications[0].$['android:usesCleartextTraffic'] = 'true';
    }
    return cfg;
  });
}

module.exports = withCleartextTraffic;
