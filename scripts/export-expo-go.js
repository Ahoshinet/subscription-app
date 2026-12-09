#!/usr/bin/env node
// Exports the iOS bundle that tools/expo-go-server hands to Expo Go:
//   expo export (JavaScript, iOS) -> expo config -> export.json
//
// CI copies the export into tools/expo-go-server/bundle/ to build the release
// binaries that carry it.
//
// Each export goes to dist-expo-go/<time>/, and only once it is complete does
// dist-expo-go/current.txt name it, so the server never hands out a
// half-written export. The export before stays, in case a phone is still
// fetching it; older ones are deleted.
//
// --no-bytecode: Expo Go takes Hermes bytecode from EAS Update's host only.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/* global __dirname */
const appRoot = path.resolve(__dirname, '..');
const root = path.join(appRoot, 'dist-expo-go');
const currentFile = path.join(root, 'current.txt');

function run(args, options = {}) {
  return execFileSync('npx', args, {
    cwd: appRoot,
    stdio: options.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const name = stamp();
const out = path.join(root, name);
fs.mkdirSync(root, { recursive: true });

console.log(`==> expo export (ios) -> dist-expo-go/${name}`);
run(['expo', 'export', '--platform', 'ios', '--no-bytecode', '--output-dir', path.relative(appRoot, out)]);

// The app's public config: the manifest's extra.expoClient and its runtime.
console.log('==> expo config');
const config = JSON.parse(run(['expo', 'config', '--json', '--type', 'public'], { capture: true }));
if (!config.slug || !config.sdkVersion) {
  throw new Error('expo config did not include a slug and an sdkVersion');
}
fs.writeFileSync(path.join(out, 'expoConfig.json'), JSON.stringify(config));
// The update's creation time, which a release binary cannot take from its
// embedded files.
fs.writeFileSync(path.join(out, 'export.json'), JSON.stringify({ createdAt: new Date().toISOString() }));

// Switch: one small file, written whole and moved over the old one.
const previous = fs.existsSync(currentFile) ? fs.readFileSync(currentFile, 'utf8').trim() : '';
fs.writeFileSync(`${currentFile}.tmp`, name);
fs.renameSync(`${currentFile}.tmp`, currentFile);
console.log(`==> dist-expo-go/current.txt -> ${name} (SDK ${config.sdkVersion}, app ${config.version})`);

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name === name || entry.name === previous) continue;
  try {
    fs.rmSync(path.join(root, entry.name), { recursive: true, force: true });
  } catch (error) {
    console.warn(`    left ${entry.name}: ${error.message}`);
  }
}
