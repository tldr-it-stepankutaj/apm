// @ts-nocheck
// Minimal replacement for the `npm` programmatic API (removed in npm 8): apm only
// needs to read settings (registry, proxy, strict-ssl, git, python, ...) from
// the user/global .apmrc files, `npm_config_*` environment variables and npm's
// defaults. Installing and building is still done by spawning the npm CLI.
const fs = require('fs');
const ini = require('ini');

const defaults = () => ({
  registry: 'https://registry.npmjs.org/',
  'strict-ssl': true,
  git: 'git',
  'user-agent': `npm/${require('npm/package.json').version} node/${process.version} ${process.platform} ${process.arch}`
});

const readIni = function(file) {
  try {
    return ini.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return {};
  }
};

const coerce = function(value) {
  if (value === 'true') { return true; }
  if (value === 'false') { return false; }
  return value;
};

const fromEnv = function() {
  const result = {};
  for (const name of Object.keys(process.env)) {
    const match = /^npm_config_(.+)$/i.exec(name);
    if (match && process.env[name] !== '') { result[match[1].toLowerCase().replace(/_/g, '-')] = coerce(process.env[name]); }
  }
  return result;
};

const npm = {
  config: {
    values: defaults(),
    get(key) { return this.values[key]; }
  },

  // Same signature as the old npm.load(options, callback).
  load(options, callback) {
    if (typeof options === 'function') { callback = options; options = {}; }
    const values = Object.assign(
      defaults(),
      readIni(options.globalconfig),
      readIni(options.userconfig),
      fromEnv()
    );
    for (const key of Object.keys(values)) { values[key] = coerce(values[key]); }
    // Same fallbacks npm used for the proxy settings.
    if (values['https-proxy'] == null) {
      values['https-proxy'] = process.env.HTTPS_PROXY || process.env.https_proxy || values.proxy;
    }
    if (values.proxy == null) { values.proxy = process.env.HTTP_PROXY || process.env.http_proxy; }
    this.config.values = values;
    return process.nextTick(callback);
  }
};

module.exports = npm;
