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

describe('release.tagging', () => {
  const read = (text: string) => settingsFrom('release:\n' + text).release;
  it('defaults to manual and recognizes the owner of publication', () => {
    expect(read('  branch: main').tagging ?? 'manual').toBe('manual');
    expect(read('  tagging: after-merge').tagging).toBe('after-merge');
    expect(read('  tagging: workflow\n  publish: ship.yml\n  trigger: [tag, dispatch]').tagging).toBe('workflow');
  });
  it.each(['  tagging: auto', '  tagging: workflow', '  tagging: after-merge\n  publish: ship.yml\n  trigger: [tag, dispatch]'])('refuses %s', (block) => {
    expect(() => read(block)).toThrow(/tagging/);
  });
});
