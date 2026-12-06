# Changelog

All notable changes to apm are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `apm port [<directory>] [--dry-run]` converts a package written for the original Atom editor: `engines.atom` becomes
  `engines.atomium`, and the `atom` global, `require('atom')`, `atom://` URIs and the `atom-text-editor`,
  `atom-workspace`, `atom-pane`, ... elements in selectors are renamed to their Atomium names.

## [1.0.1] - 2026-12-05

### Added
- `apm outdated` and `apm upgrade` include the packages bundled with Atomium; a newer version is installed into
  `~/.atomium/packages` and shadows the bundled copy.
- Static, server-less registry client (`getRegistryUrl()`, default `https://api.atomium.app/api`), configurable with
  `ATOMIUM_API_URL`, `ATOMIUM_PACKAGES_URL` and `ATOMIUM_ELECTRON_URL`.

### Changed
- Renamed from the Atom package manager: data in `~/.atomium` (`ATOMIUM_HOME`), `atomium-*` package names.
- Rewritten in TypeScript (transpiled with esbuild, `lib/` is committed).
- Dropped deprecated dependencies: `request` → built-in `fetch` (undici), `keytar` → `@napi-rs/keyring`,
  `temp` → own helper, `wrench` → `fs.cpSync`, `jasmine-focused` → own Jasmine 1.3 runner.
- No bundled Node download any more (it does not exist for Apple Silicon); `bin/node` links to the Node in use.
- Native modules are built against Electron headers (`--runtime=electron`), arch = host arch.
- CI runs on Node 24 with npm 12 on Linux, macOS and Windows.

### Removed
- Package publishing and starring (the static registry is read-only).
- Atom-specific telemetry and update-server calls.

## [1.0.0] - 2026-11-01

Initial fork of [atom/apm](https://github.com/atom/apm) for Atomium.

[Unreleased]: https://github.com/tldr-it-stepankutaj/apm/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/tldr-it-stepankutaj/apm/releases/tag/v1.0.1
[1.0.0]: https://github.com/tldr-it-stepankutaj/apm/commits/main
