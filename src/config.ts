// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS206: Consider reworking classes to avoid initClass
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Config;
const path = require('path');
const _ = require('underscore-plus');
const yargs = require('yargs');
const apm = require('./apm');
const Command = require('./command');

module.exports =
(Config = (function() {
  Config = class Config extends Command {
    static initClass() {
      this.commandNames = ['config'];
    }

    constructor() {
      super();
      const atomiumDirectory = apm.getAtomiumDirectory();
      this.atomiumNodeDirectory = path.join(atomiumDirectory, '.node-gyp');
      this.atomiumNpmPath = apm.getNpmCliPath();
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm config set <key> <value>
       apm config get <key>
       apm config delete <key>
       apm config list
       apm config edit
\
`
      );
      return options.alias('h', 'help').describe('help', 'Print this usage message');
    }

    run(options) {
      const {callback} = options;
      options = this.parseOptions(options.commandArgs);

      let configArgs = ['--globalconfig', apm.getGlobalConfigPath(), '--userconfig', apm.getUserConfigPath(), 'config'];
      configArgs = configArgs.concat(options.argv._);

      const env = _.extend({}, process.env, {HOME: this.atomiumNodeDirectory, RUSTUP_HOME: apm.getRustupHomeDirPath()});
      const configOptions = {env};

      return this.fork(this.atomiumNpmPath, configArgs, configOptions, function(code, stderr, stdout) {
        if (stderr == null) { stderr = ''; }
        if (stdout == null) { stdout = ''; }
        if (code === 0) {
          if (stdout) { process.stdout.write(stdout); }
          return callback();
        } else {
          if (stderr) { process.stdout.write(stderr); }
          return callback(new Error(`npm config failed: ${code}`));
        }
      });
    }
  };
  Config.initClass();
  return Config;
})());
