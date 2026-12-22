import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { guardUpgrades } from '../src/upgrades';

const ENTRY = (id: string): string =>
  `## ${id}\n\nWhat changed.\n\n### Where\n\nx\n\n### Detect\n\nx\n\n### Change\n\nx\n\n### Verify\n\nx\n`;

const NOTICE = (id: string): string =>
  `## ${id}\n\nWhat changed.\n\n### Where\n\nx\n\n### Detect\n\nx\n\n### Review\n\nx\n`;

const DIR = '.releasetools/mind-the-diff';

/**
 * A real repository, so the fork point, the commit subjects and the files at
 * the base are the ones a pull request gets.
 */
describe('the upgrade file guard, against a real repository', () => {
  let root: string;
  let base: string;

  function git(...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  }

  function write(relative: string, contents: string): void {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  }

  function commit(message: string, body = ''): string {
    git('add', '-A');
    git('commit', '-m', message, ...(body === '' ? [] : ['-m', body]));
    return git('rev-parse', 'HEAD').trim();
  }

  const groups = [{ path: ['./'], manifest: ['package.json'] }];

  function guard(options: Record<string, unknown> = {}, described?: { title: string; body: string }) {
    return guardUpgrades({ root, base, projects: groups, ...options }, described);
  }

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'upgrades-')));
    git('init', '-b', 'main');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'user.name', 'Test');
    git('config', 'commit.gpgsign', 'false');
    write('package.json', '{"name":"tool","version":"1.0.0"}\n');
    write('src/main.js', 'run();\n');
    write(`${DIR}/1.0.0.md`, `# 1.0.0\n\n${ENTRY('settings-key-renamed')}`);
    base = commit('feat: the project as it stands');
    git('switch', '--quiet', '--create', 'change');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('passes a repository where nothing changed', () => {
    expect(guard()).toEqual({ recorded: [], failures: [] });
  });

  it('passes a change that is not breaking and touches no upgrade file', () => {
    write('src/main.js', 'run(1);\n');
    commit('fix: pass the argument');

    expect(guard()).toEqual({ recorded: [], failures: [] });
  });

  it('ignores README examples on both sides of the change', () => {
    write(`${DIR}/README.md`, '# Upgrade guide\n\n## run-renamed\n');
    commit('docs: explain how to fix an upgrade failure');
    expect(guard()).toEqual({ recorded: [], failures: [] });
    expect(guard({}, { title: 'feat!: rename run', body: '' }).failures[0]!.message)
      .toContain('adds no upgrade entry');

    base = git('rev-parse', 'HEAD').trim();
    write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('run-renamed')}`);
    commit('feat!: rename run');
    expect(guard().failures).toEqual([]);
  });

  describe('a breaking change with no entry', () => {
    it('fails on a ! in a commit subject, and names the commit and the directory', () => {
      write('src/main.js', 'start();\n');
      const sha = commit('feat!: rename run to start');

      const { failures } = guard();

      expect(failures).toHaveLength(1);
      expect(failures[0]!.message).toContain(`Commit ${sha.slice(0, 7)} (rename run to start)`);
      expect(failures[0]!.message).toContain('is marked breaking');
      expect(failures[0]!.message).toContain(`${DIR}/unreleased.md`);
    });

    it('fails on a BREAKING CHANGE footer', () => {
      write('src/main.js', 'start();\n');
      commit('feat: rename run to start', 'BREAKING CHANGE: run is gone, call start.');

      expect(guard().failures).toHaveLength(1);
    });

    it('fails on a ! in the pull request title over plain commits', () => {
      write('src/main.js', 'start();\n');
      commit('wip');

      const { failures } = guard({}, { title: 'feat!: rename run to start', body: '' });

      expect(failures).toHaveLength(1);
      expect(failures[0]!.message).toContain("The pull request's title or description");
    });

    it('fails on a BREAKING CHANGE footer in the pull request description', () => {
      write('src/main.js', 'start();\n');
      commit('wip');

      const described = { title: 'feat: rename run to start', body: 'Why.\n\nBREAKING CHANGE: call start.' };

      expect(guard({}, described).failures).toHaveLength(1);
    });

    it('fails when the change only edits an entry that was already there', () => {
      write('src/main.js', 'start();\n');
      write(`${DIR}/1.0.0.md`, `# 1.0.0\n\n${ENTRY('settings-key-renamed').replace('What changed.', 'Reworded.')}`);
      commit('feat!: rename run to start');

      expect(guard().failures.map((failure) => failure.message).join('\n')).toContain('is marked breaking');
    });

    it('fails when the change only renames the unreleased file, as a release does', () => {
      git('switch', '--quiet', 'main');
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('flag-removed')}`);
      base = commit('feat!: remove the flag');
      git('switch', '--quiet', '--create', 'release');
      fs.renameSync(path.join(root, DIR, 'unreleased.md'), path.join(root, DIR, '1.1.0.md'));
      write(`${DIR}/1.1.0.md`, `# 1.1.0\n\n${ENTRY('flag-removed')}`);
      write('src/main.js', 'start();\n');
      commit('feat!: rename run to start');

      expect(guard().failures).toHaveLength(1);
    });

    it('says nothing where no declared project changed', () => {
      git('switch', '--quiet', 'main');
      write('plugins/docket/plugin.json', '{"name":"docket","version":"0.1.0"}\n');
      base = commit('feat(docket): the plugin as it stands');
      git('switch', '--quiet', '--create', 'notes');
      write('docs/notes.md', 'x\n');
      commit('docs!: move the notes');

      const elsewhere = [{ path: ['plugins/docket'], manifest: ['plugin.json'] }];

      expect(guard({ projects: elsewhere })).toEqual({ recorded: [], failures: [] });
    });
  });

  describe('a breaking change with its entry', () => {
    it('passes on a new entry in unreleased.md, and names it', () => {
      write('src/main.js', 'start();\n');
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('run-renamed')}`);
      commit('feat!: rename run to start');

      expect(guard()).toEqual({
        recorded: [`${DIR}/unreleased.md is sound`, 'breaking change recorded as run-renamed'],
        failures: [],
      });
    });

    it('passes on a notice', () => {
      write('src/main.js', 'start();\n');
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${NOTICE('run-prints-json')}`);
      commit('feat!: print JSON');

      expect(guard().failures).toEqual([]);
    });

    it('passes on an entry added to the file for the version the change claims', () => {
      write('package.json', '{"name":"tool","version":"2.0.0"}\n');
      write(`${DIR}/2.0.0.md`, `# 2.0.0\n\n${ENTRY('run-renamed')}`);
      commit('feat!: rename run to start');

      expect(guard().failures).toEqual([]);
    });

    it('reads the upgrade directory of the project that changed', () => {
      write('plugins/docket/plugin.json', '{"name":"docket","version":"0.1.0"}\n');
      write(`plugins/docket/${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('docket-flag-removed')}`);
      commit('feat(docket)!: remove the flag');

      const several = [{ path: ['plugins/docket'], manifest: ['plugin.json'] }];

      expect(guard({ projects: several })).toEqual({
        recorded: [
          `plugins/docket/${DIR}/unreleased.md is sound`,
          'breaking change recorded as docket-flag-removed',
        ],
        failures: [],
      });
    });
  });

  describe('the shape of a changed upgrade file', () => {
    it('fails each rule a changed file breaks, on a change that is not breaking', () => {
      write(`${DIR}/1.0.0.md`, '# 1.0.1\n\n## settings-key-renamed\n\nWhat changed.\n\n### Where\n\nx\n');
      commit('docs: correct the entry');

      expect(guard().failures.map((failure) => failure.message)).toEqual([
        `${DIR}/1.0.0.md: the title is '# 1.0.1', and must be '# 1.0.0'`,
        `${DIR}/1.0.0.md: settings-key-renamed: lacks the section Detect, Change, Verify`,
      ]);
    });

    it('fails an id that a changed file repeats from another file', () => {
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('settings-key-renamed')}`);
      commit('docs: note the break');

      expect(guard().failures.map((failure) => failure.message)).toEqual([
        `${DIR}/unreleased.md: settings-key-renamed: is already used in ${DIR}/1.0.0.md`,
      ]);
    });

    it('leaves alone a malformed file the change does not touch', () => {
      git('switch', '--quiet', 'main');
      write(`${DIR}/0.9.0.md`, '# wrong\n');
      base = commit('docs: an old file nobody fixed');
      git('switch', '--quiet', '--create', 'unrelated');
      write('src/main.js', 'run(1);\n');
      commit('fix: pass the argument');

      expect(guard()).toEqual({ recorded: [], failures: [] });
    });

    it('says nothing about an upgrade file the change deletes', () => {
      fs.rmSync(path.join(root, DIR, '1.0.0.md'));
      commit('chore: drop the file');

      expect(guard()).toEqual({ recorded: [], failures: [] });
    });

    it('reads past a directory named like an upgrade file', () => {
      write(`${DIR}/2.0.0.md/notes.txt`, 'x\n');
      commit('docs: keep notes');

      expect(guard()).toEqual({ recorded: [], failures: [] });
    });

    it('passes a release that renames unreleased.md and sets its title', () => {
      git('switch', '--quiet', 'main');
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('flag-removed')}`);
      base = commit('feat!: remove the flag');
      git('switch', '--quiet', '--create', 'release');
      fs.rmSync(path.join(root, DIR, 'unreleased.md'));
      write(`${DIR}/1.1.0.md`, `# 1.1.0\n\n${ENTRY('flag-removed')}`);
      write('package.json', '{"name":"tool","version":"1.1.0"}\n');
      commit('chore(release): 1.1.0');

      expect(guard()).toEqual({ recorded: [`${DIR}/1.1.0.md is sound`], failures: [] });
    });
  });

  describe('on a pull request', () => {
    it('reads the title, and leaves a mark on a commit of the branch alone', () => {
      write('src/main.js', 'start();\n');
      commit('feat!: rename run to start');

      expect(guard({}, { title: 'feat: rename run to start', body: '' })).toEqual({
        recorded: [],
        failures: [],
      });
    });

    it('passes a stacked branch that still carries the breaking commit its parent landed', () => {
      git('switch', '--quiet', '--create', 'parent');
      write('src/main.js', 'start();\n');
      write(`${DIR}/unreleased.md`, `# Unreleased\n\n${ENTRY('run-renamed')}`);
      commit('feat!: rename run to start');
      git('switch', '--quiet', '--create', 'child');
      write('src/extra.js', 'more();\n');
      commit('fix: follow the rename');
      git('switch', '--quiet', 'main');
      git('merge', '--quiet', '--squash', 'parent');
      base = commit('feat!: rename run to start (#1)');
      git('switch', '--quiet', 'child');
      git('merge', '--quiet', '--no-edit', 'main');

      expect(guard({}, { title: 'fix: follow the rename', body: '' })).toEqual({
        recorded: [],
        failures: [],
      });
    });
  });

  it('asks nothing of a repository that excepts the convention', () => {
    write('src/main.js', 'start();\n');
    write(`${DIR}/unreleased.md`, '# wrong\n');
    commit('feat!: rename run to start');

    expect(guard({ except: ['mind-the-diff'] })).toEqual({ recorded: [], failures: [] });
  });
});
