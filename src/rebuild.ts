// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS206: Consider reworking classes to avoid initClass
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Rebuild;
const path = require('path');

const _ = require('underscore-plus');
const yargs = require('yargs');

const config = require('./apm');
const Command = require('./command');
const fs = require('./fs');
const Install = require('./install');

module.exports =
(Rebuild = (function() {
  Rebuild = class Rebuild extends Command {
    static initClass() {
      this.commandNames = ['rebuild'];
    }

    constructor() {
      super();
      this.atomiumDirectory = config.getAtomiumDirectory();
      this.atomiumNodeDirectory = path.join(this.atomiumDirectory, '.node-gyp');
      this.atomiumNpmPath = config.getNpmCliPath();
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm rebuild [<name> [<name> ...]]

Rebuild the given modules currently installed in the node_modules folder
in the current working directory.

All the modules will be rebuilt if no module names are specified.\
`
      );
      return options.alias('h', 'help').describe('help', 'Print this usage message');
    }

    forkNpmRebuild(options, callback) {
      process.stdout.write('Rebuilding modules ');

      const rebuildArgs = ['--globalconfig', config.getGlobalConfigPath(), '--userconfig', config.getUserConfigPath(), 'rebuild'];
      rebuildArgs.push(...Array.from(this.getNpmBuildFlags() || []));
      rebuildArgs.push(...Array.from(options.argv._ || []));

      fs.makeTreeSync(this.atomiumDirectory);

      const env = _.extend({}, process.env, {HOME: this.atomiumNodeDirectory, RUSTUP_HOME: config.getRustupHomeDirPath()});
      this.addBuildEnvVars(env);

      return this.fork(this.atomiumNpmPath, rebuildArgs, {env}, callback);
    }

    run(options) {
      const {callback} = options;
      options = this.parseOptions(options.commandArgs);

      return config.loadNpm((error, npm) => {
        this.npm = npm;
        return this.loadInstalledAtomiumMetadata(() => {
          return this.forkNpmRebuild(options, (code, stderr) => {
            if (stderr == null) { stderr = ''; }
            if (code === 0) {
              this.logSuccess();
              return callback();
            } else {
              this.logFailure();
              return callback(stderr);
            }
          });
        });
      });
    }
  };
  Rebuild.initClass();
  return Rebuild;
})());
