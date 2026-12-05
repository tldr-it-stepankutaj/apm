// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
// Credentials live in the OS keychain through @napi-rs/keyring (maintained,
// N-API prebuilds, no libsecret needed on Linux). The entries are the same
// (service, account) pairs the former keytar based version wrote.
let Entry;
try {
  ({ Entry } = require('@napi-rs/keyring'));
} catch (error) {
  // Gracefully handle the keychain failing to load (for example a Linux
  // system without a Secret Service): fall back to ATOMIUM_ACCESS_TOKEN.
  if (process.platform !== 'linux') {
    throw error;
  }
}

const tokenName = 'Atomium.app API Token';
const tokenAccount = 'atomium.app';

const tokenEntry = () => {
  if (Entry == null) { throw new Error('keychain not available'); }
  return new Entry(tokenName, tokenAccount);
};

module.exports = {
  // Get the Atomium.app API token from the keychain.
  //
  // callback - A function to call with an error as the first argument and a
  //            string token as the second argument.
  getToken(callback) {
    return Promise.resolve()
      .then(function() {
        const token = tokenEntry().getPassword();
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
    return Promise.resolve().then(() => tokenEntry().setPassword(token));
  }
};
