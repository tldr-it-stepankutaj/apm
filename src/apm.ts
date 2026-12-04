// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
const child_process = require('child_process');
const fs = require('./fs');
const path = require('path');
const npm = require('./npm-config');
const semver = require('semver');
let asarPath = null;

module.exports = {
  // node-gyp bundled with npm; npm >= 12 always uses it for dependency builds.
  getNodeGypPath() {
    return require.resolve('node-gyp/bin/node-gyp.js', {paths: [path.dirname(require.resolve('npm/package.json'))]});
  },

  // npm's package.json `exports` hides bin/, so resolve the CLI by directory.
  getNpmCliPath() {
    return path.join(path.dirname(require.resolve('npm/package.json')), 'bin', 'npm-cli.js');
  },

  getHomeDirectory() {
    if (process.platform === 'win32') { return process.env.USERPROFILE; } else { return process.env.HOME; }
  },

  getAtomiumDirectory() {
    return process.env.ATOMIUM_HOME != null ? process.env.ATOMIUM_HOME : path.join(this.getHomeDirectory(), '.atomium');
  },

  getRustupHomeDirPath() {
    if (process.env.RUSTUP_HOME) {
      return process.env.RUSTUP_HOME;
    } else {
      return path.join(this.getHomeDirectory(), '.multirust');
    }
  },

  getCacheDirectory() {
    return path.join(this.getAtomiumDirectory(), '.apm');
  },

  getResourcePath(callback) {
    if (process.env.ATOMIUM_RESOURCE_PATH) {
      return process.nextTick(() => callback(process.env.ATOMIUM_RESOURCE_PATH));
    }

    if (asarPath) { // already calculated
      return process.nextTick(() => callback(asarPath));
    }

    let apmFolder = path.resolve(__dirname, '..');
    let appFolder = path.dirname(apmFolder);
    if ((path.basename(apmFolder) === 'apm') && (path.basename(appFolder) === 'app')) {
      asarPath = `${appFolder}.asar`;
      if (fs.existsSync(asarPath)) {
        return process.nextTick(() => callback(asarPath));
      }
    }

    apmFolder = path.resolve(__dirname, '..', '..', '..');
    appFolder = path.dirname(apmFolder);
    if ((path.basename(apmFolder) === 'apm') && (path.basename(appFolder) === 'app')) {
      asarPath = `${appFolder}.asar`;
      if (fs.existsSync(asarPath)) {
        return process.nextTick(() => callback(asarPath));
      }
    }

    switch (process.platform) {
      case 'darwin':
        return child_process.exec('mdfind "kMDItemCFBundleIdentifier == \'com.github.atomium\'"', function(error, stdout, stderr) {
          let appLocation;
          if (stdout == null) { stdout = ''; }
          if (!error) { [appLocation] = Array.from(stdout.split('\n')); }
          if (!appLocation) { appLocation = '/Applications/Atomium.app'; }
          asarPath = `${appLocation}/Contents/Resources/app.asar`;
          return process.nextTick(() => callback(asarPath));
        });
      case 'linux':
        asarPath = '/usr/local/share/atomium/resources/app.asar';
        if (!fs.existsSync(asarPath)) {
          asarPath = '/usr/share/atomium/resources/app.asar';
        }
        return process.nextTick(() => callback(asarPath));
      case 'win32':
        var glob = require('glob');
        var pattern = `/Users/${process.env.USERNAME}/AppData/Local/atomium/app-+([0-9]).+([0-9]).+([0-9])/resources/app.asar`;
        var asarPaths = glob.sync(pattern); // [] | a sorted array of locations with the newest version being last
        asarPath = asarPaths[asarPaths.length - 1];
        return process.nextTick(() => callback(asarPath));
      default:
        return process.nextTick(() => callback(''));
    }
  },

  getReposDirectory() {
    return process.env.ATOMIUM_REPOS_HOME != null ? process.env.ATOMIUM_REPOS_HOME : path.join(this.getHomeDirectory(), 'github');
  },

  // Public base URL of the Atomium project; override with ATOMIUM_BASE_URL
  // (same variable as the editor, see atomium/src/urls.js).
  getBaseUrl() {
    return (process.env.ATOMIUM_BASE_URL || 'https://atomium.app').replace(/\/+$/, '');
  },

  // Electron headers used to build native modules (node-gyp --dist-url).
  getElectronUrl() {
    return process.env.ATOMIUM_ELECTRON_URL != null ? process.env.ATOMIUM_ELECTRON_URL : 'https://electronjs.org/headers';
  },

  // Package registry API: https://api.<base host>/api (https://api.atomium.app/api). Layout: <url>/packages/<name>, <url>/packages/search,
  // <url>/packages/featured, <url>/themes/featured. It is script/registry-server.js running in Kubernetes, fed by the index
  // that atomium-packages/script/build-registry.js publishes; package tarballs are GitHub Release assets.
  // Override with ATOMIUM_API_URL (e.g. the static copy on GitHub Pages).
  getRegistryUrl() {
    // https://atomium.app -> https://api.atomium.app/api (Kubernetes, host api.<base host>)
    return `${this.getBaseUrl().replace('://', '://api.')}/api`;
  },

  getAtomiumPackagesUrl() {
    return process.env.ATOMIUM_PACKAGES_URL != null ? process.env.ATOMIUM_PACKAGES_URL : `${this.getAtomiumApiUrl()}/packages`;
  },

  getAtomiumApiUrl() {
    return process.env.ATOMIUM_API_URL != null ? process.env.ATOMIUM_API_URL : this.getRegistryUrl();
  },

  getElectronArch() {
    // Atomium is built for the host architecture (arm64 on Apple Silicon).
    return process.env.ATOMIUM_ARCH != null ? process.env.ATOMIUM_ARCH : process.arch;
  },

  getUserConfigPath() {
    return path.resolve(this.getAtomiumDirectory(), '.apmrc');
  },

  getGlobalConfigPath() {
    return path.resolve(this.getAtomiumDirectory(), '.apm', '.apmrc');
  },

  isWin32() {
    return process.platform === 'win32';
  },

  x86ProgramFilesDirectory() {
    return process.env["ProgramFiles(x86)"] || process.env["ProgramFiles"];
  },

  getInstalledVisualStudioFlag() {
    if (!this.isWin32()) { return null; }

    // Use the explictly-configured version when set
    if (process.env.GYP_MSVS_VERSION) { return process.env.GYP_MSVS_VERSION; }

    if (this.visualStudioIsInstalled("2019")) { return '2019'; }
    if (this.visualStudioIsInstalled("2017")) { return '2017'; }
    if (this.visualStudioIsInstalled("14.0")) { return '2015'; }
  },

  visualStudioIsInstalled(version) {
    if (version < 2017) {
      return fs.existsSync(path.join(this.x86ProgramFilesDirectory(), `Microsoft Visual Studio ${version}`, "Common7", "IDE"));
    } else {
      return fs.existsSync(path.join(this.x86ProgramFilesDirectory(), "Microsoft Visual Studio", `${version}`, "BuildTools", "Common7", "IDE")) || fs.existsSync(path.join(this.x86ProgramFilesDirectory(), "Microsoft Visual Studio", `${version}`, "Community", "Common7", "IDE")) || fs.existsSync(path.join(this.x86ProgramFilesDirectory(), "Microsoft Visual Studio", `${version}`, "Enterprise", "Common7", "IDE")) || fs.existsSync(path.join(this.x86ProgramFilesDirectory(), "Microsoft Visual Studio", `${version}`, "Professional", "Common7", "IDE")) || fs.existsSync(path.join(this.x86ProgramFilesDirectory(), "Microsoft Visual Studio", `${version}`, "WDExpress", "Common7", "IDE"));
    }
  },

  loadNpm(callback) {
    const npmOptions = {
      userconfig: this.getUserConfigPath(),
      globalconfig: this.getGlobalConfigPath()
    };
    return npm.load(npmOptions, () => callback(null, npm));
  },

  getSetting(key, callback) {
    return this.loadNpm(() => callback(npm.config.get(key)));
  },

  setupApmRcFile() {
    try {
      fs.mkdirSync(path.dirname(this.getGlobalConfigPath()), {recursive: true});
      return fs.writeFileSync(this.getGlobalConfigPath(), `\
; This file is auto-generated and should not be edited since any
; modifications will be lost the next time any apm command is run.
;
; You should instead edit your .apmrc config located in ~/.atomium/.apmrc
cache = ${this.getCacheDirectory()}
; Hide progress-bar to prevent npm from altering apm console output.
progress = false\
`
      );
    } catch (error) {}
  }
};
