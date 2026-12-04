// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS206: Consider reworking classes to avoid initClass
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Dedupe;
const path = require('path');

const async = require('async');
const _ = require('underscore-plus');
const yargs = require('yargs');

const config = require('./apm');
const Command = require('./command');
const fs = require('./fs');

module.exports =
(Dedupe = (function() {
  Dedupe = class Dedupe extends Command {
    static initClass() {
      this.commandNames = ['dedupe'];
    }

    constructor() {
      super();
      this.atomiumDirectory = config.getAtomiumDirectory();
      this.atomiumPackagesDirectory = path.join(this.atomiumDirectory, 'packages');
      this.atomiumNodeDirectory = path.join(this.atomiumDirectory, '.node-gyp');
      this.atomiumNpmPath = config.getNpmCliPath();
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm dedupe [<package_name>...]

Reduce duplication in the node_modules folder in the current directory.

This command is experimental.\
`
      );
      return options.alias('h', 'help').describe('help', 'Print this usage message');
    }

    dedupeModules(options, callback) {
      process.stdout.write('Deduping modules ');

      return this.forkDedupeCommand(options, (...args) => {
        return this.logCommandResults(callback, ...Array.from(args));
      });
    }

    forkDedupeCommand(options, callback) {
      const dedupeArgs = ['--globalconfig', config.getGlobalConfigPath(), '--userconfig', config.getUserConfigPath(), 'dedupe'];
      dedupeArgs.push(...Array.from(this.getNpmBuildFlags() || []));
      if (options.argv.silent) { dedupeArgs.push('--silent'); }
      if (options.argv.quiet) { dedupeArgs.push('--quiet'); }

      for (var packageName of Array.from(options.argv._)) { dedupeArgs.push(packageName); }

      fs.makeTreeSync(this.atomiumDirectory);

      const env = _.extend({}, process.env, {HOME: this.atomiumNodeDirectory, RUSTUP_HOME: config.getRustupHomeDirPath()});
      this.addBuildEnvVars(env);

      const dedupeOptions = {env};
      if (options.cwd) { dedupeOptions.cwd = options.cwd; }

      return this.fork(this.atomiumNpmPath, dedupeArgs, dedupeOptions, callback);
    }

    createAtomiumDirectories() {
      fs.makeTreeSync(this.atomiumDirectory);
      return fs.makeTreeSync(this.atomiumNodeDirectory);
    }

    run(options) {
      const {callback, cwd} = options;
      options = this.parseOptions(options.commandArgs);
      options.cwd = cwd;

      this.createAtomiumDirectories();

      const commands = [];
      commands.push(callback => this.loadInstalledAtomiumMetadata(callback));
      commands.push(callback => this.dedupeModules(options, callback));
      return async.waterfall(commands, callback);
    }
  };
  Dedupe.initClass();
  return Dedupe;
})());
