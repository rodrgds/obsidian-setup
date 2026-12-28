export { default as syncCSS } from "../../vendor/livesync/styles.css";
export { default as syncManifest } from "../../vendor/livesync/manifest.json";

let engine;

export function loadEngine() {
  if (!engine) {
    const module = { exports: {} };
    // esbuild appends this module factory without rewriting the release.
    __setupRequireLiveSync(module, module.exports);
    engine = module.exports.default;
  }
  return engine;
}
