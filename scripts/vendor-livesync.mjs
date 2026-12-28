import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Review a new upstream release and its license, change the pins, then run
// node scripts/vendor-livesync.mjs. Ordinary builds are completely offline.
const version = "1.0.54";
const repository = "vrtmrz/obsidian-livesync";
const root = fileURLToPath(new URL("../", import.meta.url));
const pins = {
  "main.js": "RPk8L4f5A8Hl+e1t4kAY/QWbdzKTiePIrpbFI2ySJhQ=",
  "manifest.json": "9RcFE5IPHGPUNUC77tpD101ghCfjGPwBJjaxWGssYBM=",
  "styles.css": "6Pm1iBxPAEinMkW6hnnVxP2X67GCyr40XXWwbjP2jtQ=",
  LICENSE: "76X/KlTcjFeC1JWLkSKTK3QSz06/UL483R5YIjF7Or0="
};

function pathFor(name) {
  return resolve(root, name === "LICENSE" ? "licenses/livesync.txt" : `vendor/livesync/${name}`);
}

function verify(name, bytes) {
  if (createHash("sha256").update(bytes).digest("base64") !== pins[name]) {
    throw new Error(`Unexpected LiveSync ${version} ${name}. Check the upstream release and pins.`);
  }
}

// Keep the upstream CommonJS bundle byte-for-byte intact. Its browser shims,
// workers and module initializers must only run when the user enables sync.
export function liveSyncFooter() {
  const files = {};
  for (const name of Object.keys(pins)) {
    const bytes = readFileSync(pathFor(name));
    verify(name, bytes);
    files[name] = bytes.toString("utf8");
  }
  return `/* ${repository} ${version}\n${files.LICENSE}\n*/
function __setupRequireLiveSync(module, exports) {
${files["main.js"]}
}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await Promise.all(Object.keys(pins).map(async name => {
    const url = name === "LICENSE"
      ? `https://raw.githubusercontent.com/${repository}/${version}/LICENSE`
      : `https://github.com/${repository}/releases/download/${version}/${name}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`Failed to download ${name}: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    verify(name, bytes);
    return { name, bytes };
  }));
  for (const { name, bytes } of files) {
    const path = pathFor(name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  console.log(`Verified and installed ${repository} ${version}.`);
}
