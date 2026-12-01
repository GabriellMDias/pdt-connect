const { createRequire } = require("node:module");
const { join } = require("node:path");

module.exports = function withCmakeStaging(config) {
  const requireFromApp = createRequire(join(config._internal.projectRoot, "package.json"));
  const { withProjectBuildGradle } = requireFromApp("expo/config-plugins");

  return withProjectBuildGradle(config, (config) => {
    const applyScript = 'apply from: file("../../../infra/android/cmake-staging.gradle")';
    if (!config.modResults.contents.includes(applyScript)) {
      config.modResults.contents += `\n${applyScript}\n`;
    }
    return config;
  });
};
