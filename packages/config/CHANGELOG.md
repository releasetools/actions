# Changelog

Newest first. Each version here is one npm published: `0.2.0` was written and
never dispatched, so what it described shipped in `0.3.0`.

## 0.13.0 - 2026-12-29

### Added

`settingsFrom` returns `release.allow_no_changes` from `.releasetools.yaml`, which says whether a release may hold no change since the previous one. It refuses a value other than `true` or `false`. `config adopt` lists the key among the commented ones.

## 0.12.0 - 2026-12-22

### Added

`settingsFrom` returns `release.release_tag_by` (`user`, `github` or `ci`) from `.releasetools.yaml`. It refuses any other value, `user` with a `dispatch` trigger, and `github` or `ci` without `release.publish`.

### Removed

`releaseTagBy(toolfile, release)`. Move `release_tag_by` from the `[releasetools]` table of `.toolfile` to `release:` in `.releasetools.yaml`, and read it from what `settingsFrom` returns.

## 0.11.0 - 2026-12-22

### Added

`@releasetools/config/upgrade-file` reads an upgrade file, which records what one release of a project breaks under `.releasetools/mind-the-diff`. `parseUpgradeFile(text)` returns the title and each entry's id, first paragraph and sections. `problemsIn(name, file)` lists each shape rule of the format that the file breaks, and `repeatedIds(files)` lists each id that two files share. `upgrade-file.js` requires no other file, so a plugin can carry it as it carries `releasetools-config.js`.

### Changed

`IGNORED`, the default list of files whose edits do not count as a project changing, also holds `.releasetools/mind-the-diff/**`.

## 0.10.0 - 2026-12-15

### Added

`releaseTagBy(toolfile, release)` returns `release_tag_by` from the `[releasetools]` table of a repository's root `.toolfile`: `user`, `github`, `ci`, or null where it is unset. It refuses any other value, `user` with a `dispatch` trigger, and `github` or `ci` without `release.publish`. The caller parses the file; the package still has no dependencies.

### Changed

`settingsFrom` refuses a `.releasetools.yaml` that declares `release.tagging`, and its error names `release_tag_by`. `manual` and `after-merge` become `release_tag_by = "user"`; `workflow` becomes `"github"` or `"ci"`.

## 0.9.0 - 2026-11-29

### Added

Project groups accept a release tag template. Release tools can select a project’s tag prefix and read its newest release. The reader validates the repository’s tagging policy and its publication trigger.
Exact release tags can include semantic version build metadata. Build metadata has no effect on version ordering.

## 0.8.0 - 2026-11-05

### Added

`parseVersion` and `compareVersions` read and order semantic versions as the
specification says. The guards in releasetools/actions use them too.

### Changed

`newestReleaseTag` orders tags with `compareVersions` rather than git's version
sort, so `v1.0.0-rc10` precedes `v1.0.0-rc2` and `v1.0.0-rc.10` follows
`v1.0.0-rc.2`, as Semantic Versioning orders them.

## 0.7.0 - 2026-11-04

### Added

`newestReleaseTag(git, head)` returns the previous release as FORMAT's
"Judging a version" rule 1 defines it: the newest version tag whose release
commit `head` contains, with the newer tags it passed over. `releaseCommitOf`
answers for one tag, and `sourceCommitIn` reads the `Source-Commit` trailer
(or `Workflow-Commit`, on older tags) from a commit message. `git` is a
function the caller passes in, so the reader still spawns nothing itself.

## 0.6.0 - 2026-11-04

### Added

`release.trigger` is read and checked: `tag`, `dispatch`, or a list of both,
returned as a list in the order written. Any other name, a name given twice,
and `dispatch` with no `publish` workflow are refused. `adopt` writes it
commented, and its comments for `checks` and `publish` now speak of the
release commit rather than of a tag, since under `dispatch` the workflow
creates the tag.

## 0.5.0 - 2026-09-22

### Added

`adopt` writes a `release:` block, which is what cuts a release reads. Only
`branch` and `merge` are filled in, at their defaults. The three that name
something in the repository are left commented, with the workflow filenames
found there listed beside them, because guessing which one publishes is worse
than a line somebody fills in.

`adopt` writes each project's `bump` command where the manifest's ecosystem
ships one: `npm version`, `uv version`, `cargo set-version`, `dart pub
version`, `deno bump`. A project whose manifest is none of those sets its
version by hand, as before.

`release@release-tools` joins the default plugin list. It and the release
notes plugin are the two that read the file this writes.

## 0.4.0 - 2026-09-21

### Added

`release.merge` is read and checked like the keys beside it: `squash`,
`rebase` or `merge`, saying how a release's pull request lands. It was an
unknown key, so it reached nothing that reads this file.

## 0.3.0 - 2026-09-20

### Added

`npx @releasetools/config adopt` writes a starter `.releasetools.yaml` from
the repository's manifests and changelog. It preserves an existing
configuration and prints the plugin commands for the user to run. Use `--dir`
to target another checkout and repeat `--plugin` to choose the plugins to
declare. Where nothing in the repository declares a version it names `VERSION`
as a placeholder, with a comment saying to name the file that will.

`ABSENT` is the sentence a tool prints when a repository has no
`.releasetools.yaml`: there is nothing to check, and a guess would be reported
on as though somebody had asked for it.

### Changed

`manifest` is required in every `projects` entry, and nothing is inferred from
what a directory holds. A project names every file that carries its version,
and all of them have to declare the same one.

A pattern in `projects[].path` is refused here rather than only by whatever
reads the declaration, so every tool gives the same answer.

## 0.1.0 - 2026-09-19

### Added

Reading `.releasetools.yaml`: the projects a repository declares, the files
whose edits do not count as one changing, and the conventions it does not
follow. The subset of YAML the format is written in, with anything outside it
refused by name and line.
