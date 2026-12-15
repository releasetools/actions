import { describe, expect, it } from 'vitest';
import { projectTagPrefix, projectsFrom, releaseTagBy, settingsFrom } from '../../packages/config/releasetools-config';

const paths = ['plugins/a', 'plugins/b'];
function projects(path: string[], tag?: string) {
  return projectsFrom([{ path, manifest: ['one.json', 'two.json'], ...(tag ? { tag } : {}) }], 'projects');
}

describe('project tag prefixes', () => {
  it('expands each grouped project and accepts a single version shared across namespaces', () => {
    const groups = projects(paths, '{project}/v{version}');
    expect(paths.map((p) => projectTagPrefix(groups, p) + 'v1.0.0')).toEqual(['a/v1.0.0', 'b/v1.0.0']);
    expect(projectTagPrefix(projects(['./'], 'v{version}'), '')).toBe('');
    expect(projectTagPrefix(projects(['only']), 'only')).toBe('');
  });

  it('refuses a prefix that would place tags below another project’s exact release tag', () => {
    expect(() => projectsFrom([
      { path: '.', manifest: 'version', tag: 'api/v{version}' },
      { path: 'tool', manifest: 'version', tag: 'api/v1.0.0/tools/v{version}' },
    ], 'projects')).toThrow(/overlaps/);
  });

  it('accepts a nested prefix when whitespace distinguishes it from a release tag', () => {
    const groups = projectsFrom([
      { path: '.', manifest: 'version', tag: 'api/v{version}' },
      { path: 'tool', manifest: 'version', tag: 'api/v1.0.0\u00a0/tools/v{version}' },
    ], 'projects');
    expect(projectTagPrefix(groups, 'tool')).toBe('api/v1.0.0\u00a0/tools/');
  });

  it('requires a template when selecting from legacy multi-project declarations', () => {
    const groups = projects(paths);
    expect(() => projectTagPrefix(groups, paths[0]!)).toThrow(/explicit tag/);
  });

  it.each([
    [['./'], 'prefix/v{version}'],
    [['./', 'a'], '{project}/v{version}'],
    [['./a/', 'a'], '{project}/v{version}'],
    [['x/a', 'y/a'], '{project}/v{version}'],
    [paths, 'bad..ref/{project}/v{version}'],
    [paths, '{other}/v{version}'],
    [paths, '{version}/{project}/v{version}'],
  ] as [string[], string][])('rejects invalid namespaces for %j and %s', (path, template) => {
    expect(() => projects(path, template)).toThrow(/tag/);
  });
});

describe('release_tag_by', () => {
  const release = (text: string) => settingsFrom('release:\n' + text).release;
  const toolfile = (value: unknown) => ({ releasetools: { release_tag_by: value } });

  it('is null where the toolfile, its table or the key is absent', () => {
    expect(releaseTagBy(null)).toBeNull();
    expect(releaseTagBy({ dialogue: { decisions: true } })).toBeNull();
    expect(releaseTagBy({ releasetools: {} })).toBeNull();
  });

  it('accepts each owner with the release settings it needs', () => {
    expect(releaseTagBy(toolfile('user'), release('  trigger: tag'))).toBe('user');
    expect(releaseTagBy(toolfile('user'))).toBe('user');
    expect(releaseTagBy(toolfile('github'), release('  publish: ship.yml\n  trigger: dispatch'))).toBe('github');
    expect(releaseTagBy(toolfile('ci'), release('  publish: ship.yml'))).toBe('ci');
  });

  it.each([
    [toolfile('manual'), {}, /user, github or ci/],
    [toolfile('after-merge'), {}, /user, github or ci/],
    [toolfile(true), {}, /user, github or ci/],
    [{ releasetools: 'user' }, {}, /must be a table/],
    [toolfile('user'), release('  publish: ship.yml\n  trigger: [tag, dispatch]'), /tag alone/],
    [toolfile('github'), {}, /release.publish/],
    [toolfile('ci'), release('  trigger: tag'), /release.publish/],
  ] as [Record<string, unknown>, object, RegExp][])('refuses %j with %j', (file, settings, message) => {
    expect(() => releaseTagBy(file, settings)).toThrow(message);
  });

  it.each(['manual', 'after-merge', 'workflow\n  publish: ship.yml'])('refuses release.tagging: %s', (value) => {
    expect(() => release('  tagging: ' + value)).toThrow(/release_tag_by/);
  });
});
