#!/usr/bin/env node
// Minimal file-based package registry for apm (development / self-hosting).
//
//   node script/registry-server.js [dataDir] [port]
//
// dataDir layout (default ./registry):  <name>/<version>.tgz
// Each tarball is `npm pack` output (top folder "package/", with package.json).
// Themes are packages whose package.json has  "theme": "ui" | "syntax".
//
// Use it:  ATOMIUM_API_URL=http://localhost:3000/api apm search foo
//
// Remote mode (used in Kubernetes): with REGISTRY_SOURCE_URL set, the server holds no tarballs. It loads the registry
// index (JSON array of package documents, built by atomium-packages/script/build-registry.js and published as the
// release asset registry.json) into memory, refreshes it every REGISTRY_REFRESH_SECONDS (default 300) and answers
// search/filter queries on the server. Tarball URLs point to the dist.tarball of each version (GitHub Releases), the
// tarball route redirects there.
//   REGISTRY_SOURCE_URL=https://github.com/<owner>/atomium-packages/releases/download/packages/registry.json
const fs = require('fs');
const path = require('path');
const http = require('http');
const {execFileSync} = require('child_process');
const express = require('express');

const dataDir = path.resolve(process.argv[2] || process.env.REGISTRY_DIR || 'registry');
const port = Number(process.argv[3] || process.env.PORT || 3000);
const publicUrl = (process.env.REGISTRY_PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');

const semverKey = v => v.split(/[.-]/).map(n => parseInt(n, 10) || 0);
const cmp = (a, b) => { const x = semverKey(a), y = semverKey(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

function readPackage(name) {
  const dir = path.join(dataDir, name);
  if (!/^[\w.@-]+$/.test(name) || !fs.existsSync(dir)) return null;
  const versions = {};
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.tgz'))) {
    const version = file.slice(0, -4);
    let meta;
    try {
      meta = JSON.parse(execFileSync('tar', ['-xOzf', path.join(dir, file), 'package/package.json']));
    } catch (e) { continue; }
    versions[version] = Object.assign({}, meta, {
      name, version,
      dist: {tarball: `${publicUrl}/api/packages/${name}/versions/${version}/tarball`}
    });
  }
  const list = Object.keys(versions).sort(cmp);
  if (!list.length) return null;
  const latest = list[list.length - 1];
  return {
    name, versions, releases: {latest},
    metadata: versions[latest], repository: versions[latest].repository,
    readme: '', downloads: 0, stargazers_count: 0
  };
}

// ---- remote mode: index loaded from REGISTRY_SOURCE_URL ----
const sourceUrl = process.env.REGISTRY_SOURCE_URL || '';
const refreshMs = 1000 * Number(process.env.REGISTRY_REFRESH_SECONDS || 300);
let remote = {byName: new Map(), loadedAt: null, error: 'not loaded yet'};

async function refreshRemote() {
  try {
    const res = await fetch(sourceUrl, {redirect: 'follow', signal: AbortSignal.timeout(30000)});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const docs = await res.json();
    if (!Array.isArray(docs) || docs.some(d => !d || typeof d.name !== 'string' || !d.versions)) {
      throw new Error('unexpected index format');
    }
    remote = {byName: new Map(docs.map(d => [d.name, d])), loadedAt: new Date().toISOString(), error: null};
    console.log(`index loaded: ${docs.length} packages`);
  } catch (e) {
    // keep serving the last good index; only report the error
    remote = Object.assign({}, remote, {error: String(e.message || e)});
    console.error(`index refresh failed: ${remote.error}`);
  }
}

// Listings carry only the latest version of each package; the package document has all of them.
const latestOnly = d => Object.assign({}, d, {versions: {[d.releases.latest]: d.versions[d.releases.latest]}});

const allPackages = () => sourceUrl
  ? [...remote.byName.values()].map(latestOnly)
  : (fs.existsSync(dataDir) ? fs.readdirSync(dataDir).map(readPackage).filter(Boolean) : []);
const getPackage = name => sourceUrl ? (remote.byName.get(name) || null) : readPackage(name);
const isTheme = p => !!p.metadata.theme;
const matches = (p, q) => !q ||
  (p.name + ' ' + (p.metadata.description || '') + ' ' + (p.metadata.keywords || []).join(' ')).toLowerCase().includes(q);

const app = express();
const api = express.Router();
api.use(express.json());

const search = (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const filter = req.query.filter;
  res.json(allPackages().filter(p => (!filter || (filter === 'theme') === isTheme(p)) && matches(p, q)));
};
api.get('/packages/search', search);
api.get('/packages/featured', (req, res) => res.json(allPackages().filter(p => !isTheme(p))));
api.get('/themes/featured', (req, res) => res.json(allPackages().filter(isTheme)));
api.get('/packages', search);
api.get('/stars', (req, res) => res.json([]));
api.get('/users/:user/stars', (req, res) => res.json([]));

api.get('/packages/:name', (req, res) => {
  const pack = getPackage(req.params.name);
  pack ? res.json(pack) : res.status(404).json({message: 'Package not found'});
});
api.get('/packages/:name/versions/:version/tarball', (req, res) => {
  if (sourceUrl) {
    // remote mode: tarballs live on GitHub Releases
    const v = (getPackage(req.params.name) || {versions: {}}).versions[req.params.version];
    return v && v.dist && v.dist.tarball ? res.redirect(302, v.dist.tarball) : res.status(404).json({message: 'Not found'});
  }
  const file = path.join(dataDir, req.params.name, `${req.params.version}.tgz`);
  if (!/^[\w.@-]+$/.test(req.params.name) || !/^[\w.+-]+$/.test(req.params.version) || !fs.existsSync(file)) {
    return res.status(404).json({message: 'Not found'});
  }
  res.type('application/gzip').sendFile(file);
});
// Event/stat endpoints apm pings; accept and ignore.
api.post('/packages/:name/versions/:version/events/uninstall', (req, res) => res.json({}));
api.post('/packages/:name/star', (req, res) => res.status(501).json({message: 'Not implemented'}));
api.delete('/packages/:name/star', (req, res) => res.status(501).json({message: 'Not implemented'}));
// Publishing needs accounts/tokens: not implemented yet. Drop <name>/<version>.tgz into the data dir.
api.post('/packages', (req, res) => res.status(501).json({message: 'Publishing is not implemented; add tarballs to the data directory'}));
api.post('/packages/:name/versions', (req, res) => res.status(501).json({message: 'Publishing is not implemented'}));
api.delete('/packages/:name', (req, res) => res.status(501).json({message: 'Not implemented'}));

// liveness/readiness: in remote mode ready once an index has been loaded at least once
app.get('/healthz', (req, res) => {
  const ready = !sourceUrl || remote.loadedAt !== null;
  res.status(ready ? 200 : 503).json({ok: ready, packages: allPackages().length, loadedAt: remote.loadedAt, error: remote.error});
});
app.use('/api', api);
app.get('/', (req, res) => res.send('atomium registry'));
http.createServer(app).listen(port, () => console.log(`registry on ${publicUrl}/api  (${sourceUrl ? 'index: ' + sourceUrl : 'data: ' + dataDir})`));
if (sourceUrl) {
  refreshRemote();
  setInterval(refreshRemote, refreshMs).unref();
}
