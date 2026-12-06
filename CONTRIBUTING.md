# Contributing to apm

`apm` is the package manager CLI of [Atomium](https://github.com/tldr-it-stepankutaj/atomium). General
guidelines (reporting bugs, pull requests, style, code of conduct) are in the
[Atomium contributing guide](https://github.com/tldr-it-stepankutaj/atomium/blob/main/CONTRIBUTING.md).
Questions go to [Discussions](https://github.com/tldr-it-stepankutaj/atomium/discussions).

## Development

Requirements: Node 24+ (CI runs 24), npm 12, and on Linux `libsecret-1-dev`. Native dependencies
(`git-utils`, `oniguruma`) come from GitHub Packages, so `~/.npmrc` needs a token with `read:packages`:

```
//npm.pkg.github.com/:_authToken=<your token>
```

```sh
npm install        # builds native dependencies with your Node
npm run build      # transpile src/*.ts to lib/ (esbuild)
npm run typecheck  # tsc --noEmit
npm test           # type check, build and run the Jasmine 1.3 specs (script/spec.js)
```

Sources are TypeScript in `src/` (`// @ts-nocheck` while the migration is in progress). `lib/` is generated and ignored by
git: Atomium installs apm from this repository (a git dependency), and its `prepare` script runs the build. Run
`npm run build` before you test your change. `apm/package-lock.json` in the Atomium repository pins an apm commit, so after your
change is merged delete that file there to pick it up.

## Pull requests

- Keep changes focused, add specs in `spec/` for new behavior and update `CHANGELOG.md`.
- npm 12 policy applies: install scripts only run for packages listed in `allowScripts` in `package.json`.
- After you merge and push a change that Atomium should pick up, Atomium's `apm/package-lock.json` pins an apm
  commit; the maintainer refreshes it (`script/build-local.sh --clean` in the Atomium repository does).

## Releases (maintainers)

Bump `version` in `package.json`, update `CHANGELOG.md`, push to `main` and tag `vX.Y.Z`.

## Commit messages and branch rules

### Format

Commit messages and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <summary>

<optional body: what and why, wrapped at ~72 characters>

<optional footer: Fixes #123, BREAKING CHANGE: ...>
```

| Type | Use for |
| --- | --- |
| `feat` | a new user-visible feature |
| `fix` | a bug fix |
| `docs` | documentation only |
| `style` | formatting, whitespace (no code change) |
| `refactor` | code change that neither fixes a bug nor adds a feature |
| `perf` | performance improvement |
| `test` | adding or fixing tests |
| `build` | build system, dependencies, packaging |
| `ci` | CI / workflow configuration |
| `chore` | maintenance that fits nowhere else (version bumps, tooling) |
| `revert` | reverting an earlier commit |

Rules: lowercase type, optional scope in parentheses (a package, module or area, e.g. `tree-view`, `install`),
a colon and a space, then a short imperative summary without a trailing period, ideally up to 72 characters.
Mark a breaking change with `!` after the type (`feat(api)!: drop the legacy option`) or a `BREAKING CHANGE:` footer.

Examples:

```
feat(language-json): add json:format command
fix(tree-view): keep selection after rename
docs: describe the release process
build(deps): bump esbuild to 0.25
ci: run commit lint on pull requests
chore: release 1.0.2
```

### How it is checked

- The **Commit lint** workflow runs on every pull request. It checks every commit in the PR and the PR title
  (with squash merging the title becomes the commit on `main`, so it matters most). The rules are in
  `.commitlintrc.json` (the `@commitlint/config-conventional` preset).
- To check locally before you push, enable the bundled hook once: `git config core.hooksPath .githooks`.
- If the check fails, read the message in the workflow log. Fix the title by editing the PR; fix a commit message with
  `git commit --amend` (last commit) or `git rebase -i` (older ones) and `git push --force-with-lease` on your branch.
- Merge commits, reverts and `fixup!`/`squash!` commits created by git are tolerated locally; squash them before merging.

### Branch rules

`main` is protected: changes arrive through pull requests, and force pushes and branch deletion are blocked.
Only the repository owner can bypass this. Keep pull requests small and use the pull request template.
