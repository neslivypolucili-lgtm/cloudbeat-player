const { withProjectBuildGradle } = require('@expo/config-plugins');

module.exports = function withKotlinFix(config) {
  return withProjectBuildGradle(config, (cfg) => {
    const contents = cfg.modResults.contents;
    if (!contents.includes('composeCompiler')) {
      cfg.modResults.contents = contents.replace(
        /buildscript\s*\{/,
        `buildscript {\n    ext {\n        composeCompiler = "1.5.15"\n    }`
      );
    }
    return cfg;
  });
};
