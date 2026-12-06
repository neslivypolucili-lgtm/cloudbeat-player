const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

module.exports = function withKotlinFix(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const buildGradlePath = path.join(cfg.modRequest.platformProjectRoot, 'build.gradle');
      if (fs.existsSync(buildGradlePath)) {
        let content = fs.readFileSync(buildGradlePath, 'utf8');
        const hook = `
allprojects {
  tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {
    kotlinOptions {
      freeCompilerArgs += [
        "-P",
        "plugin:androidx.compose.compiler.plugins.kotlin:suppressKotlinVersionCompatibilityCheck=true"
      ]
    }
  }
}
`;
        if (!content.includes('suppressKotlinVersionCompatibilityCheck')) {
          content += `\n${hook}`;
          fs.writeFileSync(buildGradlePath, content, 'utf8');
        }
      }
      return cfg;
    },
  ]);
};
