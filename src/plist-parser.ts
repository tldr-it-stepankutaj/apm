// Thin wrapper over the maintained `plist` module that keeps the small API of
// the old `@atom/plist` (which depended on a vulnerable xmldom).
const fs = require('fs');
const plist = require('plist');

module.exports = {
  parseStringSync(contents) {
    return plist.parse(String(contents));
  },

  parseFileSync(filePath) {
    return plist.parse(fs.readFileSync(filePath, 'utf8'));
  }
};
