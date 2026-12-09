const { execFileSync } = require("node:child_process");
const path = require("node:path");

/**
 * Ad-hoc sign the unpacked macOS .app bundle before electron-builder packages
 * it into .dmg / .zip so Apple Silicon Macs launch it without AMFI signature errors
 * when no Apple Developer ID certificate is configured.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "darwin") {
    return;
  }
  // Skip ad-hoc signing if an Apple Developer ID certificate is provided.
  if (process.env.CSC_LINK || process.env.CSC_NAME) {
    return;
  }
  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  console.log(`[afterPack] Ad-hoc signing ${appPath}`);
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", appPath], {
    stdio: "inherit",
  });
};
