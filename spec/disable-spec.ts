// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
const fs = require('fs-plus');
const wrench = {copyDirSyncRecursive: (from, to) => require("fs").cpSync(from, to, {recursive: true})};
const path = require('path');
const temp = require('../lib/temp');
const CSON = require('season');

const apm = require('../lib/apm-cli');

describe('apm disable', function() {
  beforeEach(function() {
    silenceOutput();
    return spyOnToken();
  });

  it('disables an enabled package', function() {
    const atomiumHome = temp.mkdirSync('apm-home-dir-');
    process.env.ATOMIUM_HOME = atomiumHome;
    const callback = jasmine.createSpy('callback');
    const configFilePath = path.join(atomiumHome, 'config.cson');

    CSON.writeFileSync(configFilePath, { '*': {
      core: {
        disabledPackages: [
          "test-module"
        ]
      }
    }
  });

    const packagesPath = path.join(atomiumHome, 'packages');
    const packageSrcPath = path.join(__dirname, 'fixtures');
    fs.makeTreeSync(packagesPath);
    wrench.copyDirSyncRecursive(path.join(packageSrcPath, 'test-module'), path.join(packagesPath, 'test-module'));
    wrench.copyDirSyncRecursive(path.join(packageSrcPath, 'test-module-two'), path.join(packagesPath, 'test-module-two'));
    wrench.copyDirSyncRecursive(path.join(packageSrcPath, 'test-module-three'), path.join(packagesPath, 'test-module-three'));

    runs(() => apm.run(['disable', 'test-module-two', 'not-installed', 'test-module-three'], callback));

    waitsFor('waiting for disable to complete', () => callback.callCount > 0);

    return runs(function() {
      expect(console.log).toHaveBeenCalled();
      expect(console.log.argsForCall[0][0]).toMatch(/Not Installed:\s*not-installed/);
      expect(console.log.argsForCall[1][0]).toMatch(/Disabled:\s*test-module-two/);

      const config = CSON.readFileSync(configFilePath);
      return expect(config).toEqual({'*': {
        core: {
          disabledPackages: [
            "test-module",
            "test-module-two",
            "test-module-three"
          ]
        }
      }});});
});

  it('does nothing if a package is already disabled', function() {
    const atomiumHome = temp.mkdirSync('apm-home-dir-');
    process.env.ATOMIUM_HOME = atomiumHome;
    const callback = jasmine.createSpy('callback');
    const configFilePath = path.join(atomiumHome, 'config.cson');

    CSON.writeFileSync(configFilePath, { '*': {
      core: {
        disabledPackages: [
          "vim-mode",
          "file-icons",
          "metrics",
          "exception-reporting"
        ]
      }
    }
  });

    runs(() => apm.run(['disable', 'vim-mode', 'metrics'], callback));

    waitsFor('waiting for disable to complete', () => callback.callCount > 0);

    return runs(function() {
      const config = CSON.readFileSync(configFilePath);
      return expect(config).toEqual({'*': {
        core: {
          disabledPackages: [
            "vim-mode",
            "file-icons",
            "metrics",
            "exception-reporting"
          ]
        }
      }});});
});

  it('produces an error if config.cson doesn\'t exist', function() {
    const atomiumHome = temp.mkdirSync('apm-home-dir-');
    process.env.ATOMIUM_HOME = atomiumHome;
    const callback = jasmine.createSpy('callback');

    runs(() => apm.run(['disable', 'vim-mode'], callback));

    waitsFor('waiting for disable to complete', () => callback.callCount > 0);

    return runs(function() {
      expect(console.error).toHaveBeenCalled();
      return expect(console.error.argsForCall[0][0].length).toBeGreaterThan(0);
    });
  });

  return it('complains if user supplies no packages', function() {
    const atomiumHome = temp.mkdirSync('apm-home-dir-');
    process.env.ATOMIUM_HOME = atomiumHome;
    const callback = jasmine.createSpy('callback');

    runs(() => apm.run(['disable'], callback));

    waitsFor('waiting for disable to complete', () => callback.callCount > 0);

    return runs(function() {
      expect(console.error).toHaveBeenCalled();
      return expect(console.error.argsForCall[0][0].length).toBeGreaterThan(0);
    });
  });
});
