# `versions-guard`

Fail a pull request when a project changed without moving its version far
enough for what changed.

How far is not a judgement about the size of a diff. It follows from what the
changes say they are, by
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html), which is the
[releasetools conventions](https://github.com/releasetools/conventions)'
`bump-from-type`.

## Quick start

```yaml
- uses: actions/checkout@v6
  with:
    # The comparison needs the fork point, so the whole history.
    fetch-depth: 0

- uses: releasetools/actions/versions-guard@v0
  if: github.event_name == 'pull_request'
```

A pull request already says what it is against, and the repository already
says what it holds, so including the action is the whole of switching the
check on.

## What it asks

| the changes say | the version has to reach |
| --- | --- |
| `fix`, `perf`, `security` | the next patch |
| `feat`, `deprecate` | the next minor |
| anything with `!` or a `BREAKING CHANGE:` footer | the next minor |
| only `docs`, `chore`, `refactor`, `test`, `build`, `ci`, `style` | nothing |

The largest in the range wins, so one `feat` among forty fixes asks for a
minor. Reaching further than asked is not a failure: a minor already claimed
by an earlier unreleased change absorbs every patch that follows it.

The minor is as far as this asks. Nothing here derives a major: a release
increments it because somebody was asked and said so, and a commit subject
cannot say whether a release is the one that renames the product. A release
that does increment it passes, like any version reaching further than asked.

```
Version not bumped
  packages/api is at 1.2.4, and a feat (read Cargo.toml) asks for at least
  1.3.0 after 1.2.3. Somebody has 1.2.3 installed, and a client compares
  versions to decide whether an update exists.
```

## What it compares against

The guard reads the highest semantic version in the project's tag namespace whose release commit the checkout
contains. A built-tree tag can identify that commit through its source trailer. A single project uses
`v<version>`. Multiple projects can each declare a `tag` template such as `{project}/v{version}`.

When the project has no declared namespace in a multi-project repository, or no matching release is reachable,
the guard reads its manifests at the fork point.

## Configuration

Everything but the base ref comes from `.releasetools.yaml` at the repository
root, read by every releasetools tool. A repository that keeps no such file
gets a warning on the pull request and no check: a guessed project would be
reported on as though somebody had asked for it.

```yaml
# How this repository releases, read by every releasetools tool.
#
# Conventions: https://github.com/releasetools/conventions
# Tools:       https://github.com/releasetools
projects:
  - path: [packages/api, packages/web]
    manifest: package.json
    changelog: CHANGELOG.md
  - path: crates/core
    manifest: Cargo.toml

# Files whose edits do not count as a project changing. Each is matched
# against the end of a path, so README.md matches at every depth. Setting
# this replaces the default below.
ignore-files:
  - CHANGELOG.md
  - README.md
  - LICENSE
  - ".releasetools/mind-the-diff/**"

# Match those patterns exactly rather than ignoring case.
case-sensitive: false

conventions:
  except: []
```

`path` names one directory or a list of directories. Patterns are refused,
and every named path must be a directory. A directory belongs to the first
group naming it. `manifest` takes one filename or a list.

A convention named under `conventions.except` is one no tool checks. This
guard reads `bump-from-type`: excepting it drops the table above, and the
older rule applies instead:
anything that changed beyond the files a release writes has to move the
version at all.

The action's one input is `base`, the ref to compare against, for the runs
that are not pull requests.

## Where the version comes from

`manifest` is required, and nothing is guessed from what a directory happens
to contain. Name every file that carries the version, because a project
keeping it in two places has to keep them in step:

```yaml
projects:
  - path: plugins/mutex
    manifest:
      - .claude-plugin/plugin.json
      - .codex-plugin/plugin.json
    changelog: CHANGELOG.md
```

Every one of those has to declare the same version, because whichever one a
client reads is the one that decides whether it updates. A declared manifest
that is not there is not read, so one list can cover a group whose members
differ, and a project holding none of the files it names passes without a
version check. One that exists and declares no version still fails.

| file | where the version is read from |
| --- | --- |
| `*.json` | the top-level `version` |
| `*.toml` | the `version` of its `package`, `project`, `tool.poetry` or `workspace.package` table |
| `*.yaml`, `*.yml` | a top-level `version:` |
| `*.properties` | a `version=` line |
| anything else | the whole file, which holds the version and nothing else |

A version that is not a semantic one fails naming it. `1.0` and `v1.2` are not
versions a range, a lockfile or a resolver can read.

## Untyped history

Where no change in the range carries a type, there is nothing to read, and the
older rule applies. A repository adopts `typed-change` when it is ready, and
this keeps working meanwhile.

## Turning it off for one pull request

Label it `skip-versions-guard`. The action posts a notice saying it skipped,
so a check somebody turned off is visible on the pull request that turned it
off. The changelog guard has its own label, so one can be skipped without the
other.

## License

Apache 2.0. See [LICENSE](../LICENSE).
