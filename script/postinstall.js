#!/usr/bin/env node
// apm no longer downloads a bundled Node (v12 has no Apple Silicon build);
// bin/apm runs with the Node that installed it. Atomium's packaging replaces
// the last line of bin/apm to run through the app binary instead.
const fs = require('fs')
const path = require('path')

const bin = path.join(__dirname, '..', 'bin')
for (const name of ['apm', 'npm']) {
  try { fs.chmodSync(path.join(bin, name), 0o755) } catch (e) {}
}

const nodeLink = path.join(bin, process.platform === 'win32' ? 'node.exe' : 'node')
try { fs.rmSync(nodeLink, {force: true}) } catch (e) {}
try {
  fs.symlinkSync(process.execPath, nodeLink)
} catch (e) {
  console.warn(`apm: could not link ${nodeLink} -> ${process.execPath}: ${e.message}`)
}
