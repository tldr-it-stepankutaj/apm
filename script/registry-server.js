#!/usr/bin/env node
// Minimal file-based package registry for apm (development / self-hosting).
//
//   node script/registry-server.js [dataDir] [port]
//
// dataDir layout (default ./registry):  <name>/<version>.tgz
// Each tarball is `npm pack` output (top folder "package/", with package.json).
// Themes are packages whose package.json has  "theme": "ui" | "syntax".
//
// Use it:  ATOM_API_URL=http://localhost:3000/api apm search foo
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

const allPackages = () =>
  fs.existsSync(dataDir) ? fs.readdirSync(dataDir).map(readPackage).filter(Boolean) : [];
const isTheme = p => !!p.metadata.theme;

const app = express();
const api = express.Router();
api.use(express.json());

api.get('/packages/search', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const filter = req.query.filter;
  res.json(allPackages().filter(p =>
    (!filter || (filter === 'theme') === isTheme(p)) &&
    (p.name + ' ' + (p.metadata.description || '') + ' ' + (p.metadata.keywords || []).join(' ')).toLowerCase().includes(q)));
});
api.get('/packages/featured', (req, res) => res.json(allPackages().filter(p => !isTheme(p))));
api.get('/themes/featured', (req, res) => res.json(allPackages().filter(isTheme)));
api.get('/packages', (req, res) => res.json(allPackages()));
api.get('/stars', (req, res) => res.json([]));
api.get('/users/:user/stars', (req, res) => res.json([]));

api.get('/packages/:name', (req, res) => {
  const pack = readPackage(req.params.name);
  pack ? res.json(pack) : res.status(404).json({message: 'Package not found'});
});
api.get('/packages/:name/versions/:version/tarball', (req, res) => {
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

app.use('/api', api);
app.get('/', (req, res) => res.send('atomium registry'));
http.createServer(app).listen(port, () => console.log(`registry on ${publicUrl}/api  (data: ${dataDir})`));
