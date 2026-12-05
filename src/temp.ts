// Minimal replacement for the unmaintained `temp` module (which dragged in the
// vulnerable rimraf 2 / glob 7 chain): temporary directories and files that are
// removed when the process exits (once `track()` has been called).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const created = new Set();
let tracking = false;

const cleanup = () => {
  for (const target of created) {
    try {
      fs.rmSync(target, {recursive: true, force: true});
    } catch (error) {}
  }
  created.clear();
};

const baseDir = () => module.exports.dir || os.tmpdir();

const randomName = (prefix = '', suffix = '') =>
  `${prefix}${Date.now().toString(36)}-${process.pid}-${crypto.randomBytes(6).toString('hex')}${suffix}`;

const affixes = value => (typeof value === 'string' ? {prefix: value} : value || {});

module.exports = {
  dir: null,

  track() {
    if (!tracking) {
      tracking = true;
      process.on('exit', cleanup);
    }
    return module.exports;
  },

  path(options) {
    const {prefix, suffix} = affixes(options);
    return path.join(baseDir(), randomName(prefix, suffix));
  },

  mkdirSync(options) {
    const {prefix, suffix} = affixes(options);
    const directory = path.join(baseDir(), randomName(prefix, suffix));
    fs.mkdirSync(directory, {recursive: true, mode: 0o700});
    created.add(directory);
    return directory;
  },

  openSync(options) {
    const {prefix, suffix} = affixes(options);
    const file = path.join(baseDir(), randomName(prefix, suffix));
    const fd = fs.openSync(file, 'wx', 0o600);
    created.add(file);
    return {path: file, fd};
  }
};
