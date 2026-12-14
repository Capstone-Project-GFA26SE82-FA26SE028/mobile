const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// GHSA-586q-8676-p43g: keep the patched wrapper after Expo regenerates Android.
// Use the patched 8.x branch: Gradle 9.9.4 embeds Kotlin 2.4, which the current
// Expo/RN build plugins (Kotlin 2.1.20) cannot compile against. AGP 8.12 needs 8.13+.
const distributionUrl = 'https\\://services.gradle.org/distributions/gradle-8.14.9-bin.zip';
const distributionSha256Sum = 'a74b0d619ee5e00f660528209c00d653b176ff2bdd98f449573c5817c74cb8ff';

module.exports = function withPatchedGradle(config) {
  return withDangerousMod(config, ['android', async (modConfig) => {
    const wrapperPath = path.join(
      modConfig.modRequest.platformProjectRoot,
      'gradle', 'wrapper', 'gradle-wrapper.properties',
    );
    let contents = await fs.readFile(wrapperPath, 'utf8');
    if (!/^distributionUrl=.*$/m.test(contents)) {
      throw new Error('Cannot patch Gradle: distributionUrl is missing from the Android wrapper.');
    }
    contents = contents.replace(/^distributionUrl=[^\r\n]*/m, `distributionUrl=${distributionUrl}`);
    if (/^distributionSha256Sum=/m.test(contents)) {
      contents = contents.replace(/^distributionSha256Sum=[^\r\n]*/m, `distributionSha256Sum=${distributionSha256Sum}`);
    } else {
      contents = contents.trimEnd() + `\ndistributionSha256Sum=${distributionSha256Sum}\n`;
    }
    await fs.writeFile(wrapperPath, contents, 'utf8');
    return modConfig;
  }]);
};
