/**
 * Runs Gradle release build in android/.
 * Usage:
 *   node scripts/build-android.js          -> assembleRelease (APK)
 *   node scripts/build-android.js aab       -> bundleRelease (Play Store AAB)
 *   node scripts/build-android.js apk       -> assembleRelease
 */
const { execSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const isWindows = process.platform === 'win32';
const gradleCmd = isWindows ? 'gradlew.bat' : './gradlew';
const target = (process.argv[2] || 'apk').toLowerCase();
const gradleTask =
  target === 'aab' || target === 'bundle' ? 'bundleRelease' : 'assembleRelease';

execSync(`${gradleCmd} ${gradleTask} --stacktrace`, {
  cwd: androidDir,
  stdio: 'inherit',
  shell: true,
});
