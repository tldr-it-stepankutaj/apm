// @ts-nocheck
const path = require('path');
const fs = require('fs');
const temp = require('../lib/temp');
const { portSource, portPackageJson, portDirectory } = require('../lib/port');

describe('apm port', function() {
  describe('portSource', function() {
    it('renames the atom global and the module name', function() {
      expect(portSource("atom.commands.add('atom-workspace', {})")).toBe("atomium.commands.add('atomium-workspace', {})");
      expect(portSource("const {CompositeDisposable} = require('atom')")).toBe("const {CompositeDisposable} = require('atomium')");
      expect(portSource('import {File} from "atom"')).toBe('import {File} from "atomium"');
    });

    it('renames the core custom elements in selectors', function() {
      expect(portSource('atom-text-editor.is-focused::shadow .line { }')).toBe('atomium-text-editor.is-focused::shadow .line { }');
      expect(portSource('atom-pane-container atom-pane > atom-panel { }')).toBe('atomium-pane-container atomium-pane > atomium-panel { }');
    });

    it('renames atom:// URIs', function() {
      expect(portSource("open('atom://config')")).toBe("open('atomium://config')");
    });

    it('leaves unrelated names alone', function() {
      for (const text of [
        'https://atom.io/packages',
        'my-atom.thing',
        'atom-text-editor-minimap',
        'atomic.value',
        'const atom = 1;',
        "require('atom-select-list')",
        'node_modules/atom.js'
      ]) {
        expect(portSource(text)).toBe(text);
      }
    });
  });

  describe('portPackageJson', function() {
    it('moves engines.atom to engines.atomium and keeps the order and the range', function() {
      const result = JSON.parse(portPackageJson(JSON.stringify({ name: 'x', engines: { node: '*', atom: '>=1.0.0 <2.0.0' } }, null, 2) + '\n'));
      expect(result.engines).toEqual({ node: '*', atomium: '>=1.0.0 <2.0.0' });
      expect(Object.keys(result.engines)).toEqual(['node', 'atomium']);
    });

    it('keeps an existing engines.atomium', function() {
      const result = JSON.parse(portPackageJson(JSON.stringify({ engines: { atom: '*', atomium: '^1.0.0' } })));
      expect(result.engines).toEqual({ atomium: '^1.0.0' });
    });

    it('returns the text unchanged without engines.atom', function() {
      const text = '{"name":"x"}';
      expect(portPackageJson(text)).toBe(text);
    });
  });

  describe('portDirectory', function() {
    let directory;
    beforeEach(function() {
      directory = temp.mkdirSync('apm-port-');
      fs.mkdirSync(path.join(directory, 'lib'));
      fs.mkdirSync(path.join(directory, 'node_modules'));
      fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ name: 'p', engines: { atom: '*' } }, null, 2));
      fs.writeFileSync(path.join(directory, 'lib', 'main.js'), "atom.workspace.open('atom://about')\n");
      fs.writeFileSync(path.join(directory, 'node_modules', 'dep.js'), 'atom.workspace\n');
    });

    it('reports without writing on a dry run', function() {
      expect(portDirectory(directory, { dryRun: true }).sort()).toEqual(['lib/main.js', 'package.json']);
      expect(fs.readFileSync(path.join(directory, 'lib', 'main.js'), 'utf8')).toContain('atom.workspace');
    });

    it('rewrites the sources and skips node_modules', function() {
      expect(portDirectory(directory).sort()).toEqual(['lib/main.js', 'package.json']);
      expect(fs.readFileSync(path.join(directory, 'lib', 'main.js'), 'utf8')).toBe("atomium.workspace.open('atomium://about')\n");
      expect(JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8')).engines).toEqual({ atomium: '*' });
      expect(fs.readFileSync(path.join(directory, 'node_modules', 'dep.js'), 'utf8')).toBe('atom.workspace\n');
      expect(portDirectory(directory)).toEqual([]);
    });
  });
});
