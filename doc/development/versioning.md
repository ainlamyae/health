# Versioning

[Docs](../README.md) › Development

How the footer version and the changelog are generated from commit messages.

## At a glance

- **Format:** `vMAJOR.MINOR.PATCH` in the footer, e.g. `v7.2.1`.
- **Source:** computed from commit messages; nothing is edited by hand.
- **Hook:** `script/hook/post-commit` stamps `version.js` and rewrites [Changelog](../changelog.md) into each commit.
- **Setup:** once per clone, `git config core.hooksPath script/hook`.

## Bump rules

Start each commit message with a [Conventional Commits](https://www.conventionalcommits.org/) type.

| Commit message | Bump | Example |
|---|---|---|
| `type!:` (e.g. `feat!:`, `fix!:`) or a `BREAKING CHANGE:` footer | Major; minor and patch reset | 3.6.2 → 4.0.0 |
| `feat:` or `feat(scope):` | Minor; patch resets | 3.6.2 → 3.7.0 |
| Anything else (`fix:`, `docs:`, `chore:`, no prefix) | Patch | 3.6.2 → 3.6.3 |

- **Replay:** `script/version.cjs` walks every non-merge commit from `0.0.0`, or from the latest `v*.*.*` tag if one exists.
- **Major:** a new main feature, or a change to how the data is stored.
- **Minor:** an improvement to something that exists.

| Major | What it brought |
|---|---|
| 1 | Physique: one row per day |
| 2 | Micronutrients from USDA |
| 3 | Pages and the sidebar |
| 4 | The scientific paper |
| 5 | Goals: maintenance, lean gain, recomposition |
| 6 | An app on each user's own sheet |
| 7 | DRI |
| 8 | Works offline |
| 9 | Settings kept in JSON rows |
| 10 | A history of goals |
| 11 | The Meal page |
| 12 | Each day's loads |
| 13 | Sleep on a schedule of its own |

## Commands

| Command | Does |
|---|---|
| `node script/version.cjs` | Prints HEAD's version |
| `node script/version.cjs --write` | Updates `asset/script/version.js` without committing |
| `node script/version.cjs --changelog` | Rewrites `doc/changelog.md` with every commit id filled in |
| `node script/version.cjs --hook` | What the post-commit hook runs |

## Hooks

- **`post-commit`:** writes `version.js` and `doc/changelog.md`, then amends both into the commit just made, leaving anything else staged untouched.
- **Skipped:** during a rebase, cherry-pick, revert or bisect; the next normal commit catches up.
- **Needs Node:** without `node` the hook does nothing.
- **`commit-msg`:** removes trailer lines (`…-by:`, email trailers, "generated with/by") and trailing blank lines; plain `sh`, no Node.
- **Newest changelog row:** reads *(this commit)*, since a commit can't contain its own id; the next commit fills it in.

## In the app

- **Footer:** `app.js` fills `#footer-version` from `APP_VERSION` (`version.js`) at boot; no runtime call.

## Related

- [Changelog](../changelog.md): every commit with its version.
- [Getting started](getting-started.md): Google Cloud, `config.js`, local server, tests, API keys.
- [Project structure](project-structure.md): every file, one line each.
