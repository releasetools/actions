import { describe, expect, it } from 'vitest';
import { projectTagPrefix, projectsFrom, settingsFrom } from '../../packages/config/releasetools-config';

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

describe('allow_no_changes', () => {
  const release = (text: string) => settingsFrom('release:\n' + text).release;

  it('is absent where the file says nothing', () => {
    expect(release('  branch: main')).not.toHaveProperty('allow_no_changes');
  });

  it.each([true, false])('reads %s', (value) => {
    expect(release(`  allow_no_changes: ${value}`).allow_no_changes).toBe(value);
  });

  it.each(['never', '"false"', '0'])('refuses %s', (value) => {
    expect(() => release(`  allow_no_changes: ${value}`)).toThrow(/release allow_no_changes must be true or false/);
  });
});

describe('release_tag_by', () => {
  const release = (text: string) => settingsFrom('release:\n' + text).release;

  it('is absent where the file says nothing', () => {
    expect(release('  trigger: tag')).not.toHaveProperty('release_tag_by');
  });

  it('accepts each owner with the release settings it needs', () => {
    expect(release('  release_tag_by: user\n  trigger: tag').release_tag_by).toBe('user');
    expect(release('  release_tag_by: user').release_tag_by).toBe('user');
    expect(release('  release_tag_by: github\n  publish: ship.yml\n  trigger: dispatch').release_tag_by).toBe('github');
    expect(release('  release_tag_by: ci\n  publish: ship.yml').release_tag_by).toBe('ci');
  });

  it.each([
    ['manual', /user, github or ci/],
    ['after-merge', /user, github or ci/],
    ['true', /user, github or ci/],
    ['[user]', /user, github or ci/],
    ['user\n  publish: ship.yml\n  trigger: [tag, dispatch]', /tag alone/],
    ['github', /release publish/],
    ['ci\n  trigger: tag', /release publish/],
  ] as [string, RegExp][])('refuses %j', (value, message) => {
    expect(() => release('  release_tag_by: ' + value)).toThrow(message);
  });

  it.each(['manual', 'after-merge', 'workflow\n  publish: ship.yml'])('refuses release.tagging: %s', (value) => {
    expect(() => release('  tagging: ' + value)).toThrow(/release_tag_by/);
  });
});
