// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS002: Fix invalid constructor
 * DS102: Remove unnecessary code created because of implicit returns
 * DS206: Consider reworking classes to avoid initClass
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Login;
const _ = require('underscore-plus');
const yargs = require('yargs');
const {read} = require('read');
const open = require('open').default;

const auth = require('./auth');
const Command = require('./command');

module.exports =
(Login = (function() {
  Login = class Login extends Command {
    constructor(...args) {
      this.welcomeMessage = this.welcomeMessage.bind(this);
      this.getToken = this.getToken.bind(this);
      this.saveToken = this.saveToken.bind(this);
      super(...args);
    }

    static initClass() {
  
      this.commandNames = ['login'];
    }
    static getTokenOrLogin(callback) {
      return auth.getToken(function(error, token) {
        if (error != null) {
          return new Login().run({callback, commandArgs: []});
        } else {
          return callback(null, token);
        }
      });
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));

      options.usage(`\
Usage: apm login

Enter your Atomium.app API token and save it to the keychain. This token will
be used to identify you when publishing packages to atomium.app.\
`
      );
      options.alias('h', 'help').describe('help', 'Print this usage message');
      return options.string('token').describe('token', 'atomium.app API token');
    }

    run(options) {
      const {callback} = options;
      options = this.parseOptions(options.commandArgs);
      return Promise.resolve({token: options.argv.token})
        .then(this.welcomeMessage)
        .then(this.openURL)
        .then(this.getToken)
        .then(this.saveToken)
        .then(token => callback(null, token))
        .catch(callback);
    }

    prompt(options) {
      return read(options);
    }

    welcomeMessage(state) {
      if (state.token) { return Promise.resolve(state); }

      const welcome = `\
Welcome to Atomium!

Before you can publish packages, you'll need an API token.

Visit your account page on Atomium.app ${'https://atomium.app/account'.underline},
copy the token and paste it below when prompted.
\
`;
      console.log(welcome);

      return this.prompt({prompt: "Press [Enter] to open your account page on Atomium.app."});
    }

    openURL(state) {
      if (state.token) { return Promise.resolve(state); }

      return open('https://atomium.app/account');
    }

    getToken(state) {
      if (state.token) { return Promise.resolve(state); }

      return this.prompt({prompt: 'Token>', edit: true})
        .then(function(token) {
          state.token = token;
          return state;
      });
    }

    saveToken({token}) {
      if (!token) { throw new Error("Token is required"); }

      process.stdout.write('Saving token to Keychain ');
      auth.saveToken(token);
      this.logSuccess();
      return Promise.resolve(token);
    }
  };
  Login.initClass();
  return Login;
})());
