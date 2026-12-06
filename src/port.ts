// @ts-nocheck
// `apm port`: converts a package written for the original Atom editor so that it can run in Atomium.
//
//   package.json   `engines.atom` -> `engines.atomium`
//   source files   the `atom` global -> `atomium`, `require('atom')` -> `require('atomium')`,
//                  `atom://` URIs -> `atomium://`, `atom-text-editor`-style custom elements -> `atomium-*`
const path = require('path');
const yargs = require('yargs');
const colors = require('colors');

const Command = require('./command');
const fs = require('fs');

const SOURCE_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.coffee', '.cson', '.less', '.css', '.json', '.md'
]);
const SKIPPED_DIRECTORIES = new Set(['node_modules', '.git', 'dist', 'out', 'coverage']);

// Custom elements defined by Atom's core. Third-party elements such as `atom-text-editor-minimap` are left alone
// because the lookahead below only accepts the exact tag name.
const ELEMENTS = [
  'atom-text-editor',
  'atom-workspace-axis',
  'atom-workspace',
  'atom-pane-container',
  'atom-pane-axis',
  'atom-pane',
  'atom-panel-container',
  'atom-panel',
  'atom-dock'
];
const ELEMENT_PATTERN = new RegExp(`(?<![\\w-])(${ELEMENTS.join('|')})(?![\\w-])`, 'g');

// Rewrites the Atom specific names in `text`. Returns the new text; it is the same string when nothing changed.
function portSource(text) {
  return text
    .replace(/\b(require\s*\(\s*)(['"])atom\2/g, '$1$2atomium$2')
    .replace(/\bfrom\s+(['"])atom\1/g, 'from $1atomium$1')
    .replace(/(?<![\w.\-/@$:])atom:\/\//g, 'atomium://')
    .replace(/(?<![\w.\-/@$])atom\.(?!io\b)(?=[A-Za-z_$])/g, 'atomium.')
    .replace(ELEMENT_PATTERN, match => match.replace(/^atom/, 'atomium'));
}

// Moves `engines.atom` to `engines.atomium` (keeping the version range) and returns the new JSON text.
function portPackageJson(text) {
  const metadata = JSON.parse(text);
  const engines = metadata.engines;
  if (!engines || engines.atom == null) return text;
  const ported = {};
  for (const key of Object.keys(engines)) {
    if (key === 'atom') {
      if (engines.atomium == null) ported.atomium = engines.atom;
    } else {
      ported[key] = engines[key];
    }
  }
  metadata.engines = ported;
  const indent = /^\{\n( +|\t)/.exec(text);
  return JSON.stringify(metadata, null, indent ? indent[1] : 2) + (text.endsWith('\n') ? '\n' : '');
}

function* walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) yield* walk(full);
    } else if (entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      yield full;
    }
  }
}

// Returns the list of files that were (or, with `dryRun`, would be) changed.
function portDirectory(directory, { dryRun = false } = {}) {
  const changed = [];
  for (const file of walk(directory)) {
    const original = fs.readFileSync(file, 'utf8');
    const isManifest = path.basename(file) === 'package.json' && path.dirname(file) === directory;
    const updated = isManifest ? portPackageJson(original) : path.extname(file) === '.json' ? original : portSource(original);
    if (updated === original) continue;
    changed.push(path.relative(directory, file));
    if (!dryRun) fs.writeFileSync(file, updated);
  }
  return changed;
}

class Port extends Command {
  static commandNames = ['port'];

  parseOptions(argv) {
    const options = yargs(argv).help(false).version(false).wrap(Math.min(100, process.stdout.columns || 80));
    options.usage(`\
Usage: apm port [<package_directory>] [--dry-run]

Converts a package written for the original Atom editor to Atomium. It rewrites
engines.atom in package.json, the atom global and require('atom'), atom:// URIs and
the atom-text-editor, atom-workspace, atom-pane, ... elements in selectors.

The directory defaults to the current one. Review the result (for example with
git diff) and test the package: APIs that Atom removed are not restored.\
`);
    options.alias('h', 'help').describe('help', 'Print this usage message');
    return options.boolean('dry-run').describe('dry-run', 'List the files that would change without writing them');
  }

  run(options) {
    const { callback } = options;
    options = this.parseOptions(options.commandArgs);
    const directory = path.resolve(options.argv._[0] || '.');
    const dryRun = Boolean(options.argv['dry-run']);

    if (!fs.existsSync(path.join(directory, 'package.json'))) {
      return callback(`${directory} does not contain a package.json`);
    }

    let changed;
    try {
      changed = portDirectory(directory, { dryRun });
    } catch (error) {
      return callback(error.message);
    }

    if (changed.length === 0) {
      console.log('Nothing to change: the package already looks compatible with Atomium.');
    } else {
      console.log(`${dryRun ? 'Would update' : 'Updated'} ${changed.length} file(s):`);
      for (const file of changed) console.log(`  ${colors.green(file)}`);
    }
    return callback();
  }
}

module.exports = Port;
module.exports.portSource = portSource;
module.exports.portPackageJson = portPackageJson;
module.exports.portDirectory = portDirectory;
