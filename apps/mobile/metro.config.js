// Metro configuration for the FALC Expo app living inside an npm workspace.
//
// Two monorepo-specific concerns are handled here:
//  1. Metro must watch the repository root and look for modules in both
//     `apps/mobile/node_modules` and the hoisted `node_modules` at the root so
//     `@falc/core` (a workspace symlink) resolves cleanly.
//  2. `packages/core` uses NodeNext `.js` import specifiers for TypeScript
//     sources (e.g. `import ... from "./types.js"`). Metro does not rewrite
//     those to `.ts` on its own, so a resolveRequest hook maps relative `.js`
//     requests coming from `packages/core` back to their `.ts` source file.
const fs = require("fs");
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];
config.resolver.unstable_enableSymlinks = true;
config.resolver.disableHierarchicalLookup = false;

const coreSrcDir = path.resolve(monorepoRoot, "packages", "core", "src") + path.sep;

function isInsideCoreSource(filePath) {
  return path.resolve(filePath).startsWith(coreSrcDir);
}

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const origin = context.originModulePath || "";

  if (
    moduleName.startsWith(".") &&
    moduleName.endsWith(".js") &&
    isInsideCoreSource(origin)
  ) {
    const jsPath = path.resolve(path.dirname(origin), moduleName);
    const tsPath = jsPath.slice(0, -".js".length) + ".ts";

    if (fs.existsSync(tsPath)) {
      return { type: "sourceFile", filePath: tsPath };
    }
  }

  if (typeof defaultResolveRequest === "function") {
    return defaultResolveRequest(context, moduleName, platform);
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
