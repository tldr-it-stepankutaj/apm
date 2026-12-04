// @ts-nocheck
/*
 * decaffeinate suggestions:
 * DS101: Remove unnecessary use of Array.from
 * DS102: Remove unnecessary code created because of implicit returns
 * DS206: Consider reworking classes to avoid initClass
 * DS207: Consider shorter variations of null checks
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let Search;
const _ = require('underscore-plus');
const yargs = require('yargs');

const Command = require('./command');
const config = require('./apm');
const request = require('./request');
const tree = require('./tree');
const {isDeprecatedPackage} = require('./deprecated-packages');

module.exports =
(Search = (function() {
  Search = class Search extends Command {
    static initClass() {
      this.commandNames = ['search'];
    }

    parseOptions(argv) {
      const options = yargs(argv).help(false).version(false).wrap(Math.min(100, (process.stdout.columns || 80)));
      options.usage(`\

Usage: apm search <package_name>

Search for Atomium packages/themes on the atomium.app registry.\
`
      );
      options.alias('h', 'help').describe('help', 'Print this usage message');
      options.boolean('json').describe('json', 'Output matching packages as JSON array');
      options.boolean('packages').describe('packages', 'Search only non-theme packages').alias('p', 'packages');
      return options.boolean('themes').describe('themes', 'Search only themes').alias('t', 'themes');
    }

    searchPackages(query, opts, callback) {
      const qs =
        {q: query};

      if (opts.packages) {
        qs.filter = 'package';
      } else if (opts.themes) {
        qs.filter = 'theme';
      }

      const requestSettings = {
        url: `${config.getAtomiumPackagesUrl()}/search`,
        qs,
        json: true
      };

      return request.get(requestSettings, function(error, response, body) {
        if (body == null) { body = {}; }
        if (error != null) {
          return callback(error);
        } else if (response.statusCode === 200) {
          let packages = body.filter(pack => (pack.releases != null ? pack.releases.latest : undefined) != null);
          // The static registry cannot search or filter on the server: it returns every package,
          // so match the query and the package/theme filter here (a no-op for a searching server).
          const needle = String(query).toLowerCase();
          packages = packages.filter(pack => {
            const meta = pack.metadata != null ? pack.metadata : {};
            if (qs.filter && ((qs.filter === 'theme') !== !!meta.theme)) { return false; }
            const haystack = `${pack.name} ${meta.description || ''} ${(meta.keywords || []).join(' ')}`.toLowerCase();
            return haystack.includes(needle);
          });
          packages = packages.map(({readme, metadata, downloads, stargazers_count}) => _.extend({}, metadata, {readme, downloads, stargazers_count}));
          packages = packages.filter(({name, version}) => !isDeprecatedPackage(name, version));
          return callback(null, packages);
        } else {
          const message = request.getErrorMessage(response, body);
          return callback(`Searching packages failed: ${message}`);
        }
      });
    }

    run(options) {
      const {callback} = options;
      options = this.parseOptions(options.commandArgs);
      const [query] = Array.from(options.argv._);

      if (!query) {
        callback("Missing required search query");
        return;
      }

      const searchOptions = {
        packages: options.argv.packages,
        themes: options.argv.themes
      };

      return this.searchPackages(query, searchOptions, function(error, packages) {
        if (error != null) {
          callback(error);
          return;
        }

        if (options.argv.json) {
          console.log(JSON.stringify(packages));
        } else {
          const heading = `Search Results For '${query}'`.cyan;
          console.log(`${heading} (${packages.length})`);

          tree(packages, function({name, version, description, downloads, stargazers_count}) {
            let label = name.yellow;
            if (description) { label += ` ${description.replace(/\s+/g, ' ')}`; }
            if ((downloads >= 0) && (stargazers_count >= 0)) { label += ` (${_.pluralize(downloads, 'download')}, ${_.pluralize(stargazers_count, 'star')})`.grey; }
            return label;
          });

          console.log();
          console.log(`Use \`apm install\` to install them or visit ${'http://atomium.app/packages'.underline} to read more about them.`);
          console.log();
        }

        return callback();
      });
    }
  };
  Search.initClass();
  return Search;
})());
