#!/usr/bin/env node
// Transpiles src/*.ts to CommonJS in lib/ and spec/*.ts to spec/*.js (one output
// file per source file). Type checking is `npm run typecheck` (tsc); esbuild only
// strips types.
const fs = require('fs')
const path = require('path')
const esbuild = require('esbuild')

const root = path.join(__dirname, '..')

function build (srcDir, outDir) {
  const entryPoints = fs.readdirSync(srcDir)
    .filter(name => name.endsWith('.ts') && !name.endsWith('.d.ts'))
    .map(name => path.join(srcDir, name))
  esbuild.buildSync({
    entryPoints,
    outdir: outDir,
    platform: 'node',
    format: 'cjs',
    target: 'node24',
    bundle: false,
    sourcemap: 'linked',
    logLevel: 'warning'
  })
}

fs.rmSync(path.join(root, 'lib'), {recursive: true, force: true})
build(path.join(root, 'src'), path.join(root, 'lib'))
// Specs are only needed for development; skip when esbuild specs are not wanted.
if (!process.argv.includes('--no-spec')) {
  build(path.join(root, 'spec'), path.join(root, 'spec'))
}
