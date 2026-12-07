const { withProjectBuildGradle } = require('@expo/config-plugins');

module.exports = function withKotlinFix(config) {
  return withProjectBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('suppressKotlinVersionCompatibilityCheck')) {
      contents = contents.replace(
        /allprojects\s*\{/,
        `allprojects {\n    tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {\n        kotlinOptions {\n            freeCompilerArgs += [\n                "-P",\n                "plugin:androidx.compose.compiler.plugins.kotlin:suppressKotlinVersionCompatibilityCheck=true"\n            ]\n        }\n    }`
      );
      cfg.modResults.contents = contents;
    }
    return cfg;
  });
};
