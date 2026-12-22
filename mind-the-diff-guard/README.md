# `mind-the-diff-guard`

Fail a pull request that is marked breaking and adds no upgrade entry.

A project that follows the
[mind-the-diff convention](https://github.com/releasetools/conventions/blob/main/conventions/mind-the-diff.md)
keeps one upgrade file a version under `.releasetools/mind-the-diff`. Each
entry says what a release breaks, where, how to detect it and how to heal it.
An agent reads the entries after an upgrade and repairs the files of the person
it works for.

The author of a break knows those four things while writing the change.
Whoever cuts the release has only the diff, so the entry belongs to the pull
request that breaks.

## Quick start

```yaml
- uses: actions/checkout@v6
  with:
    fetch-depth: 0

- uses: releasetools/actions/mind-the-diff-guard@v0
  if: github.event_name == 'pull_request'
```

The guard reads the title, the description and the labels from the event that
started the run. Start the workflow on `edited`, `labeled` and `unlabeled` as
well as the default types, so that a changed title or a new label gets a run:

```yaml
on:
  pull_request:
    types: [opened, synchronize, reopened, edited, labeled, unlabeled]
```

## What it asks

| The pull request | The guard |
| --- | --- |
| is marked breaking and adds an entry | passes |
| is marked breaking and adds no entry | fails, and names what marked it |
| changes an upgrade file | fails each shape rule the file breaks |
| renames `unreleased.md` for a release | passes |

A pull request is marked breaking by a `!` before the colon in its title, or
by a `BREAKING CHANGE:` footer in its description. A squash merge lands those
words as the commit. On a run with no pull request, where `base` names what to
compare against, the guard reads the same marks from the commits since `base`.

The marks are read as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/),
the way [`versions-guard`](../versions-guard/) reads them. A title with no
type marks nothing, whatever the description says. Under a title with a type,
every line of the description that starts with `BREAKING CHANGE:` counts,
including one inside a fenced block.

An entry is added when the project's upgrade files hold an `## <id>` that they
did not hold where the branch forked. A rename keeps every id, so a release
that renames `unreleased.md` to `<version>.md` adds none and owes none. The
entry goes in `unreleased.md`, or in the file for the version the change
claims.

The guard skips `.releasetools/mind-the-diff/README.md`. Use it to guide users
through an upgrade failure. Put each fix in the file for its release.

## The shape of an upgrade file

The guard checks each upgrade file the pull request changes against the
[format](https://github.com/releasetools/conventions/blob/main/FORMAT.md#upgrade-files):

- The file is named `<version>.md` or `unreleased.md`, and opens with
  `# <version>` or `# Unreleased`.
- Each entry opens with `## <id>`. The id is lowercase letters and digits
  joined by hyphens, and no other upgrade file of the project uses it.
- An entry has a first paragraph, then `### Where`, `### Detect`, `### Change`
  and `### Verify` in that order. `### Ask first` is optional and sits between
  `Detect` and `Change`.
- A notice has `### Where`, `### Detect` and `### Review`, and none of
  `Change`, `Verify` and `Ask first`.

A file the pull request leaves alone is not checked, so an old flaw does not
block an unrelated change.

## Configuration

`.releasetools.yaml` at the repository root, the same file every releasetools
tool reads. The guard looks for `.releasetools/mind-the-diff` inside each
project the file declares:

```yaml
projects:
  - path: [packages/api, packages/web]
    manifest: package.json
```

The action's one input is `base`, the ref to compare against, for the runs
that are not pull requests.

This checks one convention, `mind-the-diff`. Naming it under
`conventions.except` turns the guard off wherever the file is read.

## What it cannot catch

- A break that nobody marked. The guard reads the marks and never judges the
  diff.
- A break marked only on a commit of a pull request. A stacked branch still
  carries the breaking commit that its parent landed, so on a pull request the
  title and the description decide. A repository that lands the commits of a
  branch marks the break in the title too.
- An entry in the wrong file. An entry added to the file of a released version
  satisfies the guard.
- A renamed id. An entry whose id changed counts as a new entry.
- The project a break belongs to. In a repository with several projects, one
  new entry in any project the pull request changes satisfies the guard.
- A false entry. The guard runs neither `Detect` nor `Change`.

## Turning it off for one pull request

Label it `do-not-mind-the-diff`. Re-running an earlier job replays its event, which
carries the labels the pull request had then.

## License

Apache 2.0. See [LICENSE](../LICENSE).
