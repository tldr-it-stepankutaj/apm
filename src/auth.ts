// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let keytar;
try {
  keytar = require('keytar');
} catch (error) {
  // Gracefully handle keytar failing to load due to missing library on Linux
  if (process.platform === 'linux') {
    keytar = {
      findPassword() { return Promise.reject(); },
      setPassword() { return Promise.reject(); }
    };
  } else {
    throw error;
  }
}

const tokenName = 'Atomium.app API Token';

module.exports = {
  // Get the Atomium.app API token from the keychain.
  //
  // callback - A function to call with an error as the first argument and a
  //            string token as the second argument.
  getToken(callback) {
    return keytar.findPassword(tokenName)
      .then(function(token) {
        if (token) {
          return callback(null, token);
        } else {
          return Promise.reject();
        }}).catch(function() {
        let token;
        if ((token = process.env.ATOMIUM_ACCESS_TOKEN)) {
          return callback(null, token);
        } else {
          return callback(`\
No Atomium.app API token in keychain
Run \`apm login\` or set the \`ATOMIUM_ACCESS_TOKEN\` environment variable.\
`
          );
        }
    });
  },

  // Save the given token to the keychain.
  //
  // token - A string token to save.
  saveToken(token) {
    return keytar.setPassword(tokenName, 'atomium.app', token);
  }
};
