import * as fs from 'node:fs';
import * as path from 'node:path';
import { changesIn, readSubject } from '../../lib/src/changes';
import type { ProjectGroup } from '../../lib/src/config';
import { type Git, lines, spawnGit } from '../../lib/src/git';
import { UsageError, readInside, rootOf, scan, within } from '../../lib/src/scan';
import type { GuardOptions } from '../../lib/src/settings';
import {
  UNRELEASED,
  UPGRADE_DIR,
  type UpgradeFile,
  parseUpgradeFile,
  problemsIn,
  repeatedIds,
} from '../../packages/config/upgrade-file';

export { UsageError };
export type { Git, ProjectGroup };

export interface Failure {
  project: string;
  message: string;
}

export interface Result {
  /** One line per changed upgrade file that is sound, then the entries a breaking change added. */
  recorded: string[];
  failures: Failure[];
}

const FORMAT = 'https://github.com/releasetools/conventions/blob/main/FORMAT.md#upgrade-files';

/**
 * A breaking change ships the entry that heals it, and every upgrade file a
 * change touches has the shape the format asks for.
 *
 * An entry is the only thing a person on the old version gets: their agent
 * reads it to find what the release breaks for them and to make the change.
 * Written later, from the diff, it loses what only the author knew, so the
 * entry belongs to the change that breaks.
 *
 * On a pull request the title and the description say whether the change is
 * breaking, because a squash merge lands those words. A branch can still carry
 * a breaking commit that its parent already landed, so its commits are read
 * only on a run with no pull request. "Adds an entry" means an id the
 * project's upgrade files did not hold at the fork point, so a release that
 * renames unreleased.md adds none and breaks nothing.
 */
export function guardUpgrades(
  options: GuardOptions,
  described?: { title: string; body: string },
): Result {
  // A repository that excepts the convention is not asked about it.
  if ((options.except ?? []).includes('mind-the-diff')) {
    return { recorded: [], failures: [] };
  }

  const git: Git = options.git ?? spawnGit;
  const root = rootOf(options.root);
  const { against, found, failures: scanned } = scan({ ...options, git });

  const recorded: string[] = [];
  const failures: Failure[] = scanned.map((failure) => ({ ...failure }));
  const added: string[] = [];

  for (const { project, changed } of found) {
    const dir = within(project, UPGRADE_DIR);
    const now = upgradeFilesIn(root, dir);
    const touched = new Set(
      changed
        .filter((file) => path.posix.dirname(file) === UPGRADE_DIR)
        .map((file) => within(project, file)),
    );

    const flawed = new Set<string>();
    const fail = (file: string, problem: string): void => {
      flawed.add(file);
      failures.push({ project: project.label, message: `${file}: ${problem}` });
    };
    for (const file of now.filter((one) => touched.has(one.file))) {
      for (const problem of problemsIn(file.file, file)) {
        fail(file.file, problem);
      }
    }
    // An id is unique among the project's files, so the whole directory is read.
    for (const { file, id, first } of repeatedIds(now)) {
      if (touched.has(file) || touched.has(first)) {
        fail(file, `${id}: is already used in ${first}`);
      }
    }
    for (const { file } of now) {
      if (touched.has(file) && !flawed.has(file)) {
        recorded.push(`${file} is sound`);
      }
    }

    const before = idsAt(git, root, against, dir);
    for (const { entries } of now) {
      added.push(...entries.map((entry) => entry.id).filter((id) => !before.has(id)));
    }
  }

  const marked = found.length === 0 ? null : breakingMark(git, root, against, described);
  if (marked !== null && added.length === 0) {
    const places = found.map(({ project }) => `${within(project, UPGRADE_DIR)}/${UNRELEASED}`);
    failures.push({
      project: found[0]!.project.label,
      message:
        `${marked} is marked breaking, and this change adds no upgrade entry. Add one to ` +
        `${places.join(' or ')}, or to the file for the version the change claims: what ` +
        `breaks, where, how to detect it and how to heal it. ${FORMAT}`,
    });
  } else if (marked !== null) {
    recorded.push(`breaking change recorded as ${added.join(', ')}`);
  }

  return { recorded, failures };
}

/** What marks the change as breaking, in words for the complaint, or null when nothing does. */
function breakingMark(
  git: Git,
  root: string,
  against: string,
  described: { title: string; body: string } | undefined,
): string | null {
  if (described !== undefined) {
    return readSubject('', described.title, described.body).breaking
      ? "The pull request's title or description"
      : null;
  }
  const change = changesIn(git, root, `${against}..HEAD`, '.').find((one) => one.breaking);
  return change === undefined ? null : `Commit ${change.sha.slice(0, 7)} (${change.subject})`;
}

const isUpgradeFile = (name: string): boolean => name.endsWith('.md') && name !== 'README.md';

/** The upgrade files a project holds now, repository-relative, in name order. */
function upgradeFilesIn(root: string, dir: string): Array<UpgradeFile & { file: string }> {
  let names: string[];
  try {
    names = fs
      .readdirSync(path.join(root, dir), { withFileTypes: true })
      .filter((one) => !one.isDirectory())
      .map((one) => one.name);
  } catch {
    return [];
  }
  const files: Array<UpgradeFile & { file: string }> = [];
  for (const name of names.filter(isUpgradeFile).sort()) {
    const text = readInside(root, `${dir}/${name}`);
    if (text !== null) {
      files.push({ file: `${dir}/${name}`, ...parseUpgradeFile(text) });
    }
  }
  return files;
}

/** Every entry id the project's upgrade files held at a commit. None where it had no such directory. */
function idsAt(git: Git, root: string, ref: string, dir: string): Set<string> {
  const ids = new Set<string>();
  const listed = git(root, ['ls-tree', '--name-only', `${ref}:${dir}`]);
  if (listed.status !== 0) {
    return ids;
  }
  for (const name of lines(listed.stdout).filter(isUpgradeFile)) {
    const shown = git(root, ['show', `${ref}:${dir}/${name}`]);
    if (shown.status === 0) {
      for (const { id } of parseUpgradeFile(shown.stdout).entries) {
        ids.add(id);
      }
    }
  }
  return ids;
}
