// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS103: Rewrite code to no longer use __guard__, or convert again using --optional-chaining
 * DS206: Consider reworking classes to avoid initClass
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Uninstall;
const path = require('path');

const async = require('async');
const CSON = require('season');
const yargs = require('yargs');

const auth = require('./auth');
const Command = require('./command');
const config = require('./apm');
const fs = require('./fs');
const request = require('./request');

module.exports =
(Uninstall = (function() {
  Uninstall = class Uninstall extends Command {
    static initClass() {
      this.commandNames = ['deinstall', 'delete', 'erase', 'remove', 'rm', 'uninstall'];
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm uninstall <package_name>...

Delete the installed package(s) from the ~/.atomium/packages directory.\
`
      );
      options.alias('h', 'help').describe('help', 'Print this usage message');
      options.alias('d', 'dev').boolean('dev').describe('dev', 'Uninstall from ~/.atomium/dev/packages');
      return options.boolean('hard').describe('hard', 'Uninstall from ~/.atomium/packages and ~/.atomium/dev/packages');
    }

    getPackageVersion(packageDirectory) {
      try {
        return __guard__(CSON.readFileSync(path.join(packageDirectory, 'package.json')), x => x.version);
      } catch (error) {
        return null;
      }
    }

    registerUninstall({packageName, packageVersion}, callback) {
      if (!packageVersion) { return callback(); }

      return auth.getToken(function(error, token) {
        if (!token) { return callback(); }

        const requestOptions = {
          url: `${config.getAtomiumPackagesUrl()}/${packageName}/versions/${packageVersion}/events/uninstall`,
          json: true,
          headers: {
            authorization: token
          }
        };

        return request.post(requestOptions, (error, response, body) => callback());
      });
    }

    run(options) {
      const {callback} = options;
      options = this.parseOptions(options.commandArgs);
      const packageNames = this.packageNamesFromArgv(options.argv);

      if (packageNames.length === 0) {
        callback("Please specify a package name to uninstall");
        return;
      }

      const packagesDirectory = path.join(config.getAtomiumDirectory(), 'packages');
      const devPackagesDirectory = path.join(config.getAtomiumDirectory(), 'dev', 'packages');

      const uninstallsToRegister = [];
      let uninstallError = null;

      for (var packageName of Array.from(packageNames)) {
        if (packageName === '.') {
          packageName = path.basename(process.cwd());
        }
        process.stdout.write(`Uninstalling ${packageName} `);
        try {
          var packageDirectory;
          if (!options.argv.dev) {
            packageDirectory = path.join(packagesDirectory, packageName);
            var packageManifestPath = path.join(packageDirectory, 'package.json');
            if (fs.existsSync(packageManifestPath)) {
              var packageVersion = this.getPackageVersion(packageDirectory);
              fs.removeSync(packageDirectory);
              if (packageVersion) {
                uninstallsToRegister.push({packageName, packageVersion});
              }
            } else if (!options.argv.hard) {
              throw new Error(`No package.json found at ${packageManifestPath}`);
            }
          }

          if (options.argv.hard || options.argv.dev) {
            packageDirectory = path.join(devPackagesDirectory, packageName);
            if (fs.existsSync(packageDirectory)) {
              fs.removeSync(packageDirectory);
            } else if (!options.argv.hard) {
              throw new Error("Does not exist");
            }
          }

          this.logSuccess();
        } catch (error) {
          this.logFailure();
          uninstallError = new Error(`Failed to delete ${packageName}: ${error.message}`);
          break;
        }
      }

      return async.eachSeries(uninstallsToRegister, this.registerUninstall.bind(this), () => callback(uninstallError));
    }
  };
  Uninstall.initClass();
  return Uninstall;
})());

function __guard__(value, transform) {
  return (typeof value !== 'undefined' && value !== null) ? transform(value) : undefined;
}