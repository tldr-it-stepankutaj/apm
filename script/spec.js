#!/usr/bin/env node
'use strict';

// Minimal Jasmine 1.3 spec runner (replaces the unmaintained jasmine-focused /
// jasmine-node, which pulled in deprecated and vulnerable dependencies).
//
//   node script/spec.js                 # all spec/*-spec.js
//   node script/spec.js spec/view-spec.js [...]
const fs = require('fs');
const path = require('path');

const specDir = path.join(__dirname, '..', 'spec');
const { jasmine } = require('./vendor/jasmine.js');
const env = jasmine.getEnv();

global.jasmine = jasmine;
global.describe = (description, specDefinitions) => env.describe(description, specDefinitions);
global.xdescribe = (description, specDefinitions) => env.xdescribe(description, specDefinitions);
global.it = (description, func) => env.it(description, func);
global.xit = (description, func) => env.xit(description, func);
global.beforeEach = func => env.beforeEach(func);
global.afterEach = func => env.afterEach(func);
global.expect = actual => env.currentSpec.expect(actual);
global.spyOn = (obj, methodName) => env.currentSpec.spyOn(obj, methodName);
global.runs = func => env.currentSpec.runs(func);
global.waits = timeout => env.currentSpec.waits(timeout);
global.waitsFor = (...args) => env.currentSpec.waitsFor(...args);

// Write straight to the file descriptors: specs replace process.stdout.write
// with spies.
const out = text => fs.writeSync(1, text);
const useColor = process.stdout.isTTY || process.env.FORCE_COLOR;
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);

const failures = [];
let specCount = 0;
let assertionCount = 0;
const startedAt = Date.now();

const suiteName = suite => {
  const names = [];
  for (let current = suite; current; current = current.parentSuite) {
    names.unshift(current.description);
  }
  return names.join(' ');
};

env.addReporter({
  reportRunnerStarting() {},
  reportSpecStarting() {},
  reportSuiteResults() {},
  log() {},
  reportSpecResults(spec) {
    specCount++;
    const results = spec.results();
    assertionCount += results.totalCount;
    if (results.skipped) return;
    if (results.passed()) {
      out(paint(32, '.'));
    } else {
      out(paint(31, 'F'));
      const messages = results
        .getItems()
        .filter(item => item.type === 'log' || (item.type === 'expect' && !item.passed()))
        .map(item => (item.trace && item.trace.stack) || item.message);
      failures.push({ name: `${suiteName(spec.suite)} ${spec.description}`, messages });
    }
  },
  reportRunnerResults() {
    out('\n');
    for (const failure of failures) {
      out(`\n${failure.name}\n`);
      for (const message of failure.messages) {
        out(`  ${paint(31, String(message).split('\n').join('\n  '))}\n`);
      }
    }
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(3);
    out(`\nFinished in ${seconds} seconds\n`);
    const summary = `${specCount} tests, ${assertionCount} assertions, ${failures.length} failures`;
    out(`${paint(failures.length ? 31 : 32, summary)}\n`);
    process.exit(failures.length ? 1 : 0);
  }
});

// An exception nobody caught belongs to whatever spec is running.
process.on('uncaughtException', error => {
  const spec = env.currentSpec;
  if (spec) {
    spec.fail(error);
  } else {
    out(`${error.stack}\n`);
    process.exit(1);
  }
});

const requested = process.argv.slice(2);
const files = requested.length
  ? requested.map(file => path.resolve(file))
  : fs
      .readdirSync(specDir)
      .filter(file => file.endsWith('-spec.js'))
      .sort()
      .map(file => path.join(specDir, file));

require(path.join(specDir, 'spec-helper.js'));
for (const file of files) require(file);

env.execute();
