// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
const _ = require('underscore-plus');
const fs = require('fs-plus');
const rm = (target, callback) => require('fs').rm(target, {recursive: true, force: true}, callback);
const nodeFs = require('fs');
const path = require('path');

const fsAdditions = {
  list(directoryPath) {
    if (fs.isDirectorySync(directoryPath)) {
      try {
        return fs.readdirSync(directoryPath);
      } catch (e) {
        return [];
      }
    } else {
      return [];
    }
  },

  listRecursive(directoryPath) {
    return nodeFs.readdirSync(directoryPath, {recursive: true});
  },

  cp(sourcePath, destinationPath, callback) {
    return rm(destinationPath, function(error) {
      if (error != null) {
        return callback(error);
      } else {
        // Pass only the error on: extra callback arguments would be forwarded by
        // async.waterfall to the next task.
        return nodeFs.cp(sourcePath, destinationPath, {recursive: true, verbatimSymlinks: true}, copyError => callback(copyError != null ? copyError : null));
      }
    });
  },

  mv(sourcePath, destinationPath, callback) {
    return rm(destinationPath, function(error) {
      if (error != null) {
        return callback(error);
      } else {
        nodeFs.mkdirSync(path.dirname(destinationPath), {recursive: true, mode: 0o755});
        return fs.rename(sourcePath, destinationPath, renameError => callback(renameError != null ? renameError : null));
      }
    });
  }
};

module.exports = new Proxy({}, {
  get(target, key) {
    return fsAdditions[key] || fs[key];
  },

  set(target, key, value) {
    return fsAdditions[key] = value;
  }
});
