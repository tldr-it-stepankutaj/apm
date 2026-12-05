// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS103: Rewrite code to no longer use __guard__, or convert again using --optional-chaining
 * DS104: Avoid inline assignments
 * DS206: Consider reworking classes to avoid initClass
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Upgrade;
const path = require('path');

const _ = require('underscore-plus');
const async = require('async');
const yargs = require('yargs');
const {read} = require('read');
const semver = require('semver');
const Git = require('git-utils');

const Command = require('./command');
const config = require('./apm');
const fs = require('./fs');
const Install = require('./install');
const Packages = require('./packages');
const request = require('./request');
const tree = require('./tree');
const git = require('./git');

module.exports =
(Upgrade = (function() {
  Upgrade = class Upgrade extends Command {
    static initClass() {
      this.commandNames = ['upgrade', 'outdated', 'update'];
    }

    constructor() {
      super();
      this.atomiumDirectory = config.getAtomiumDirectory();
      this.atomiumPackagesDirectory = path.join(this.atomiumDirectory, 'packages');
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm upgrade
       apm upgrade --list
       apm upgrade [<package_name>...]

Upgrade out of date packages installed to ~/.atomium/packages

This command lists the out of date packages and then prompts to install
available updates.\
`
      );
      options.alias('c', 'confirm').boolean('confirm').default('confirm', true).describe('confirm', 'Confirm before installing updates');
      options.alias('h', 'help').describe('help', 'Print this usage message');
      options.alias('l', 'list').boolean('list').describe('list', 'List but don\'t install the outdated packages');
      options.boolean('json').describe('json', 'Output outdated packages as a JSON array');
      options.string('compatible').describe('compatible', 'Only list packages/themes compatible with this Atomium version');
      return options.boolean('verbose').default('verbose', false).describe('verbose', 'Show verbose debug information');
    }

    getInstalledPackages(options) {
      let packages = [];
      for (var name of Array.from(fs.list(this.atomiumPackagesDirectory))) {
        var pack;
        if (pack = this.getIntalledPackage(name)) {
          packages.push(pack);
        }
      }

      const packageNames = this.packageNamesFromArgv(options.argv);
      if (packageNames.length > 0) {
        packages = packages.filter(({name}) => packageNames.indexOf(name) !== -1);
      }

      return packages;
    }

    getIntalledPackage(name) {
      const packageDirectory = path.join(this.atomiumPackagesDirectory, name);
      if (fs.isSymbolicLinkSync(packageDirectory)) { return; }
      try {
        const metadata = JSON.parse(fs.readFileSync(path.join(packageDirectory, 'package.json')));
        if ((metadata != null ? metadata.name : undefined) && (metadata != null ? metadata.version : undefined)) { return metadata; }
      } catch (error) {}
    }

    loadInstalledAtomiumVersion(options, callback) {
      if (options.argv.compatible) {
        return process.nextTick(() => {
          const version = this.normalizeVersion(options.argv.compatible);
          if (semver.valid(version)) { this.installedAtomiumVersion = version; }
          return callback();
        });
      } else {
        return this.loadInstalledAtomiumMetadata(callback);
      }
    }

    folderIsRepo(pack) {
      const repoGitFolderPath = path.join(this.atomiumPackagesDirectory, pack.name, '.git');
      return fs.existsSync(repoGitFolderPath);
    }

    getLatestVersion(pack, callback) {
      const requestSettings = {
        url: `${config.getAtomiumPackagesUrl()}/${pack.name}`,
        json: true
      };
      return request.get(requestSettings, (error, response, body) => {
        if (body == null) { body = {}; }
        if (error != null) {
          return callback(`Request for package information failed: ${error.message}`);
        } else if (response.statusCode === 404) {
          return callback();
        } else if (response.statusCode !== 200) {
          let left;
          const message = (left = body.message != null ? body.message : body.error) != null ? left : body;
          return callback(`Request for package information failed: ${message}`);
        } else {
          let version;
          const atomiumVersion = this.installedAtomiumVersion;
          let latestVersion = pack.version;
          const object = body.versions != null ? body.versions : {};
          for (version in object) {
            var metadata = object[version];
            if (!semver.valid(version)) { continue; }
            if (!metadata) { continue; }

            var engine = (metadata.engines != null ? metadata.engines.atomium : undefined) != null ? (metadata.engines != null ? metadata.engines.atomium : undefined) : '*';
            if (!semver.validRange(engine)) { continue; }
            if (!semver.satisfies(atomiumVersion, engine)) { continue; }

            if (semver.gt(version, latestVersion)) { latestVersion = version; }
          }

          if ((latestVersion !== pack.version) && this.hasRepo(pack)) {
            return callback(null, latestVersion);
          } else {
            return callback();
          }
        }
      });
    }

    getLatestSha(pack, callback) {
      const repoPath = path.join(this.atomiumPackagesDirectory, pack.name);
      return config.getSetting('git', command => {
        if (command == null) { command = 'git'; }
        const args = ['fetch', 'origin', 'master'];
        git.addGitToEnv(process.env);
        return this.spawn(command, args, {cwd: repoPath}, function(code, stderr, stdout) {
          if (stderr == null) { stderr = ''; }
          if (stdout == null) { stdout = ''; }
          if (code !== 0) { return callback(new Error('Exit code: ' + code + ' - ' + stderr)); }
          const repo = Git.open(repoPath);
          const sha = repo.getReferenceTarget(repo.getUpstreamBranch('refs/heads/master'));
          if (sha !== pack.apmInstallSource.sha) {
            return callback(null, sha);
          } else {
            return callback();
          }
        });
      });
    }

    hasRepo(pack) {
      return (Packages.getRepository(pack) != null);
    }

    getAvailableUpdates(packages, callback) {
      const getLatestVersionOrSha = (pack, done) => {
        if (this.folderIsRepo(pack) && ((pack.apmInstallSource != null ? pack.apmInstallSource.type : undefined) === 'git')) {
          return this.getLatestSha(pack, (err, sha) => done(err, {pack, sha}));
        } else {
          return this.getLatestVersion(pack, (err, latestVersion) => done(err, {pack, latestVersion}));
        }
      };

      return async.mapLimit(packages, 10, getLatestVersionOrSha, function(error, updates) {
        if (error != null) { return callback(error); }

        updates = _.filter(updates, update => (update.latestVersion != null) || (update.sha != null));
        updates.sort((updateA, updateB) => updateA.pack.name.localeCompare(updateB.pack.name));

        return callback(null, updates);
      });
    }

    promptForConfirmation(callback) {
      return read({prompt: 'Would you like to install these updates? (yes)', edit: true}).then(function(answer) {
        answer = answer ? answer.trim().toLowerCase() : 'yes';
        return callback(null, (answer === 'y') || (answer === 'yes'));
      }, error => callback(error));
    }

    installUpdates(updates, callback) {
      const installCommands = [];
      const {
        verbose
      } = this;
      for (var {pack, latestVersion} of Array.from(updates)) {
        (((pack, latestVersion) => installCommands.push(function(callback) {
          let commandArgs;
          if ((pack.apmInstallSource != null ? pack.apmInstallSource.type : undefined) === 'git') {
            commandArgs = [pack.apmInstallSource.source];
          } else {
            commandArgs = [`${pack.name}@${latestVersion}`];
          }
          if (verbose) { commandArgs.unshift('--verbose'); }
          return new Install().run({callback, commandArgs});
        })))(pack, latestVersion);
      }

      return async.waterfall(installCommands, callback);
    }

    run(options) {
      const {callback, command} = options;
      options = this.parseOptions(options.commandArgs);
      options.command = command;

      this.verbose = options.argv.verbose;
      if (this.verbose) {
        request.debug(true);
        process.env.NODE_DEBUG = 'request';
      }

      return this.loadInstalledAtomiumVersion(options, () => {
        if (this.installedAtomiumVersion) {
          return this.upgradePackages(options, callback);
        } else {
          return callback('Could not determine current Atomium version installed');
        }
      });
    }

    // Packages bundled with the application (resourcePath/node_modules, named in
    // `packageDependencies`). Installing a newer version into the user packages
    // directory shadows the bundled copy, so they can be upgraded like any other.
    getBundledPackages(resourcePath, options) {
      const bundled = [];
      try {
        const {packageDependencies} = JSON.parse(fs.readFileSync(path.join(resourcePath, 'package.json')));
        for (const name of Object.keys(packageDependencies != null ? packageDependencies : {})) {
          if (fs.existsSync(path.join(this.atomiumPackagesDirectory, name))) { continue; }
          try {
            const metadata = JSON.parse(fs.readFileSync(path.join(resourcePath, 'node_modules', name, 'package.json')));
            // installed copies carry the scoped npm name; the registry knows the folder name
            if (metadata.version) { bundled.push(Object.assign({}, metadata, {name})); }
          } catch (error) {}
        }
      } catch (error) {}

      const packageNames = this.packageNamesFromArgv(options.argv);
      if (packageNames.length > 0) {
        return bundled.filter(({name}) => packageNames.indexOf(name) !== -1);
      }
      return bundled;
    }

    upgradePackages(options, callback) {
      this.getResourcePath(resourcePath => {
        const packages = this.getInstalledPackages(options);
        if (resourcePath) { packages.push(...this.getBundledPackages(resourcePath, options)); }
        this.upgradeGivenPackages(packages, options, callback);
      });
    }

    upgradeGivenPackages(packages, options, callback) {
      return this.getAvailableUpdates(packages, (error, updates) => {
        if (error != null) { return callback(error); }

        if (options.argv.json) {
          const packagesWithLatestVersionOrSha = updates.map(function({pack, latestVersion, sha}) {
            if (latestVersion) { pack.latestVersion = latestVersion; }
            if (sha) { pack.latestSha = sha; }
            return pack;
          });
          console.log(JSON.stringify(packagesWithLatestVersionOrSha));
        } else {
          console.log("Package Updates Available".cyan + ` (${updates.length})`);
          tree(updates, function({pack, latestVersion, sha}) {
            let {name, apmInstallSource, version} = pack;
            name = name.yellow;
            if (sha != null) {
              version = apmInstallSource.sha.substr(0, 8).red;
              latestVersion = sha.substr(0, 8).green;
            } else {
              version = version.red;
              latestVersion = latestVersion.green;
            }
            latestVersion = (latestVersion != null ? latestVersion.green : undefined) || __guard__(apmInstallSource != null ? apmInstallSource.sha : undefined, x => x.green);
            return `${name} ${version} -> ${latestVersion}`;
          });
        }

        if (options.command === 'outdated') { return callback(); }
        if (options.argv.list) { return callback(); }
        if (updates.length === 0) { return callback(); }

        console.log();
        if (options.argv.confirm) {
          return this.promptForConfirmation((error, confirmed) => {
            if (error != null) { return callback(error); }

            if (confirmed) {
              console.log();
              return this.installUpdates(updates, callback);
            } else {
              return callback();
            }
          });
        } else {
          return this.installUpdates(updates, callback);
        }
      });
    }
  };
  Upgrade.initClass();
  return Upgrade;
})());

function __guard__(value, transform) {
  return (typeof value !== 'undefined' && value !== null) ? transform(value) : undefined;
}