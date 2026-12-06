##### This is a package of [Atomium](https://github.com/tldr-it-stepankutaj/atomium), a community fork of Atom. The original Atom repositories were archived by GitHub on December 15, 2022.
 # apm - Atomium Package Manager

[![CI](https://github.com/tldr-it-stepankutaj/apm/actions/workflows/CI.yml/badge.svg)](https://github.com/tldr-it-stepankutaj/apm/actions/workflows/CI.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE.md)
[![last commit](https://img.shields.io/github/last-commit/tldr-it-stepankutaj/apm?color=5B4FE9)](https://github.com/tldr-it-stepankutaj/apm/commits/main)

`apm` discovers, installs, updates and removes packages and themes for the [Atomium](https://github.com/tldr-it-stepankutaj/atomium) editor. Packages come from the read-only registry API at `https://api.atomium.app/api` (`script/registry-server.js` in this repository, fed by the `registry.json` that [atomium-packages](https://github.com/tldr-it-stepankutaj/atomium-packages) publishes) and are installed into `~/.atomium/packages`. Browse them on [atomium.app/packages](https://atomium.app/packages).

You can configure apm by using the `apm config` command line option (recommended) or by manually editing the `~/.atomium/.apmrc` file as per the [npm config](https://docs.npmjs.com/misc/config).

## Relation to npm

apm bundles [npm](https://github.com/npm/npm) with it and spawns `npm` processes to install Atomium packages. The major difference is that `apm` sets multiple command line arguments to `npm` to ensure that native modules are built against Chromium's v8 headers instead of node's v8 headers.

The other major difference is that Atomium packages are installed to `~/.atomium/packages` instead of a local `node_modules` folder and Atomium packages are installed from the registry's release tarballs instead of [npmjs.com](https://www.npmjs.com/)

Therefore you can think of `apm` as a simple `npm` wrapper that builds on top of the many strengths of `npm` but is customized and optimized to be used for Atomium packages.

## Installing

`apm` is bundled and installed automatically with Atomium. You can run the _Atomium > Install Shell Commands_ menu option to install it again if you aren't able to run it from a terminal (macOS only).

## Building

  * Clone the repository
  * :penguin: Install `libsecret-1-dev` (or the relevant `libsecret` development dependency) if you are on Linux
  * Run `npm install` (builds the native dependencies with your Node; `bin/node` is linked to it, apm no longer downloads a bundled Node)
  * Run `npm run build` to transpile `src/*.ts` to `lib/` (esbuild; `npm run typecheck` runs `tsc`)
  * Run `npm test` to type check, build and run the specs

The sources are TypeScript (`// @ts-nocheck` while the migration is in progress) and are
transpiled with esbuild. Native modules are built against Electron by `apm install`
(`--runtime=electron`, headers from `https://electronjs.org/headers`, arch = host arch).

## Configuration

  * `ATOMIUM_HOME` - data directory (default `~/.atomium`)
  * `ATOMIUM_BASE_URL` - public base URL (default `https://atomium.app`); the registry is `https://api.<base host>/api` (`https://api.atomium.app/api`)
  * `ATOMIUM_API_URL`, `ATOMIUM_PACKAGES_URL`, `ATOMIUM_ELECTRON_URL`, `ATOMIUM_ARCH` - override individual values

## Using

Run `apm help` to see all the supported commands and `apm help <command>` to
learn more about a specific command.

The common commands are `apm install <package_name>` to install a new package,
`apm featured` to see all the featured packages, `apm outdated` / `apm upgrade` to update installed
and bundled packages, `apm search <text>` to find packages, and `apm port [<directory>] [--dry-run]` to convert a package written for the
original Atom editor (`engines.atom` becomes `engines.atomium`; the `atom` global, `require('atom')`, `atom://` URIs and
elements such as `atom-text-editor` are renamed; test the package afterwards). Publishing and starring are not supported
by the registry, so `apm login` and `apm publish` have nothing to talk to.

## Behind a firewall?

If you are behind a firewall and seeing SSL errors when installing packages
you can disable strict SSL by running:

```
apm config set strict-ssl false
```

## Using a proxy?

If you are using a HTTP(S) proxy you can configure `apm` to use it by running:

```
apm config set https-proxy https://9.0.2.1:0
```

You can run `apm config get https-proxy` to verify it has been set correctly.

## Viewing configuration

You can also run `apm config list` to see all the custom config settings.

## Contributing, changelog, license

See [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md) and [SECURITY.md](SECURITY.md).
Released under the [MIT license](LICENSE.md). Part of the Atomium family:
[atomium](https://github.com/tldr-it-stepankutaj/atomium),
[atomium-packages](https://github.com/tldr-it-stepankutaj/atomium-packages),
[atomium-libs](https://github.com/tldr-it-stepankutaj/atomium-libs).
