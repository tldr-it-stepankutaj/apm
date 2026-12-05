// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
const path = require('path');
const fs = require('fs-plus');
const temp = require('../lib/temp');
const express = require('express');
const http = require('http');
const apm = require('../lib/apm-cli');

describe('apm publish', function() {
  let [server] = Array.from([]);

  beforeEach(function() {
    spyOnToken();
    silenceOutput();

    const app = express();
    server =  http.createServer(app);

    let live = false;
    server.listen(3000, '127.0.0.1', function() {
      const atomiumHome = temp.mkdirSync('apm-home-dir-');
      process.env.ATOMIUM_HOME = atomiumHome;
      process.env.ATOMIUM_API_URL = "http://localhost:3000/api";
      process.env.ATOMIUM_RESOURCE_PATH = temp.mkdirSync('atomium-resource-path-');
      return live = true;
    });
    return waitsFor(() => live);
  });

  afterEach(function() {
    let done = false;
    server.close(() => done = true);
    return waitsFor(() => done);
  });

  it("validates the package's package.json file", function() {
    const packageToPublish = temp.mkdirSync('apm-test-package-');
    fs.writeFileSync(path.join(packageToPublish, 'package.json'), '}{');
    process.chdir(packageToPublish);
    const callback = jasmine.createSpy('callback');
    apm.run(['publish'], callback);

    waitsFor('waiting for publish to complete', 600000, () => callback.callCount === 1);

    return runs(() => expect(callback.mostRecentCall.args[0].message).toMatch(/^Error parsing package\.json file: Unexpected token '?\}'?/));
  });

  it("validates the package is in a Git repository", function() {
    const packageToPublish = temp.mkdirSync('apm-test-package-');
    const metadata = {
      name: 'test',
      version: '1.0.0'
    };
    fs.writeFileSync(path.join(packageToPublish, 'package.json'), JSON.stringify(metadata));
    process.chdir(packageToPublish);
    const callback = jasmine.createSpy('callback');
    apm.run(['publish'], callback);

    waitsFor('waiting for publish to complete', 600000, () => callback.callCount === 1);

    return runs(() => expect(callback.mostRecentCall.args[0].message).toBe('Package must be in a Git repository before publishing: https://help.github.com/articles/create-a-repo'));
  });

  it("validates the engines.atomium range in the package.json file", function() {
    const packageToPublish = temp.mkdirSync('apm-test-package-');
    const metadata = {
      name: 'test',
      version: '1.0.0',
      engines: {
        atomium: '><>'
      }
    };
    fs.writeFileSync(path.join(packageToPublish, 'package.json'), JSON.stringify(metadata));
    process.chdir(packageToPublish);
    const callback = jasmine.createSpy('callback');
    apm.run(['publish'], callback);

    waitsFor('waiting for publish to complete', 600000, () => callback.callCount === 1);

    return runs(() => expect(callback.mostRecentCall.args[0].message).toBe('The Atomium engine range in the package.json file is invalid: ><>'));
  });

  it("validates the dependency semver ranges in the package.json file", function() {
    const packageToPublish = temp.mkdirSync('apm-test-package-');
    const metadata = {
      name: 'test',
      version: '1.0.0',
      engines: {
        atomium: '1'
      },
      dependencies: {
        abc: 'git://github.com/user/project.git',
        abcd: 'latest',
        foo: '^^'
      }
    };
    fs.writeFileSync(path.join(packageToPublish, 'package.json'), JSON.stringify(metadata));
    process.chdir(packageToPublish);
    const callback = jasmine.createSpy('callback');
    apm.run(['publish'], callback);

    waitsFor('waiting for publish to complete', 600000, () => callback.callCount === 1);

    return runs(() => expect(callback.mostRecentCall.args[0].message).toBe('The foo dependency range in the package.json file is invalid: ^^'));
  });

  return it("validates the dev dependency semver ranges in the package.json file", function() {
    const packageToPublish = temp.mkdirSync('apm-test-package-');
    const metadata = {
      name: 'test',
      version: '1.0.0',
      engines: {
        atomium: '1'
      },
      dependencies: {
        foo: '^5'
      },
      devDependencies: {
        abc: 'git://github.com/user/project.git',
        abcd: 'latest',
        bar: '1,3'
      }
    };
    fs.writeFileSync(path.join(packageToPublish, 'package.json'), JSON.stringify(metadata));
    process.chdir(packageToPublish);
    const callback = jasmine.createSpy('callback');
    apm.run(['publish'], callback);

    waitsFor('waiting for publish to complete', 600000, () => callback.callCount === 1);

    return runs(() => expect(callback.mostRecentCall.args[0].message).toBe('The bar dev dependency range in the package.json file is invalid: 1,3'));
  });
});
