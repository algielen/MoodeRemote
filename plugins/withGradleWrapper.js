// Pins the Android Gradle wrapper to 9.9.3 and the Kotlin Gradle plugin to 2.4.20.
// The SDK 58 template ships Gradle 9.4.1, which cannot run on JDK 27 (Gradle >= 9.8.0
// is required for that), and RN 0.88 / Expo 58 pin KGP 2.2.x in their own Gradle plugin
// builds, which cannot compile against Gradle >= 9.7 (embedded Kotlin 2.4 metadata).
// Kotlin 2.4.20 is the newest with a pika-compiler build (pika-compiler:1.1.0-2.4.20).
// This runs on every `expo prebuild`, which re-copies the template's wrapper files.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const GRADLE_VERSION = '9.9.3';
const GRADLE_DIST_SHA256 = '4f2135b741f272acc88c168a52202a0a63fceee0cd61ee753da79694cd2b1e4b';
const KOTLIN_VERSION = '2.4.20';

function upsertProperty(content, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key.replace(/\./g, '\\.')}=.*$`, 'm');
  if (re.test(content)) return content.replace(re, line);
  return `${content.replace(/\s+$/, '')}\n\n${line}\n`;
}

function pinAndroidGradle(projectRoot) {
  const wrapperPropsPath = path.join(projectRoot, 'gradle', 'wrapper', 'gradle-wrapper.properties');
  if (fs.existsSync(wrapperPropsPath)) {
    let props = fs.readFileSync(wrapperPropsPath, 'utf8');
    props = upsertProperty(
      props,
      'distributionUrl',
      `https\\://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip`,
    );
    if (/^distributionSha256Sum=/m.test(props)) {
      props = props.replace(
        /^distributionSha256Sum=.*$/m,
        `distributionSha256Sum=${GRADLE_DIST_SHA256}`,
      );
    } else {
      props = props.replace(
        /^(distributionUrl=.*)$/m,
        `$1\ndistributionSha256Sum=${GRADLE_DIST_SHA256}`,
      );
    }
    fs.writeFileSync(wrapperPropsPath, props);
  }

  const gradlePropsPath = path.join(projectRoot, 'gradle.properties');
  if (fs.existsSync(gradlePropsPath)) {
    let props = fs.readFileSync(gradlePropsPath, 'utf8');
    props = upsertProperty(props, 'android.kotlinVersion', KOTLIN_VERSION);
    props = upsertProperty(props, 'org.gradle.tooling.parallel', 'true');
    props = upsertProperty(props, 'expo.inlineModules.watchedDirectories', '[]');
    fs.writeFileSync(gradlePropsPath, props);
  }
}

function withGradleWrapper(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      pinAndroidGradle(cfg.modRequest.platformProjectRoot);
      return cfg;
    },
  ]);
}

module.exports = withGradleWrapper;
