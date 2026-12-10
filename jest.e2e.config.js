/**
 * Separate E2E jest config — NOT part of `npm test` (package.json ignores /e2e/).
 *
 * These tests drive a full playback session against a LIVE moOde, including
 * side-effecting commands (play/pause/volume/seek). They must only ever run
 * against the disposable moode-docker test container — never a real Pi:
 *
 *   pwsh ../moode-docker/scripts/wslc.ps1 up
 *   $env:MOODE_BASE_URL = 'http://localhost:8080'
 *   npx jest -c jest.e2e.config.js
 */
module.exports = {
  preset: 'jest-expo',
  testEnvironment: 'node',
  roots: ['<rootDir>/e2e'],
  testTimeout: 30000,
};
