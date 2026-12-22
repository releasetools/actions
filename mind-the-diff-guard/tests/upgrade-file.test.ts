import { describe, expect, it } from 'vitest';
import {
  UNRELEASED,
  UPGRADE_DIR,
  parseUpgradeFile,
  problemsIn,
  repeatedIds,
} from '../../packages/config/upgrade-file';

const ENTRY = (id: string): string =>
  `## ${id}\n\nWhat changed.\n\n### Where\n\nx\n\n### Detect\n\nx\n\n### Change\n\nx\n\n### Verify\n\nx\n`;

const NOTICE = (id: string): string =>
  `## ${id}\n\nWhat changed.\n\n### Where\n\nx\n\n### Detect\n\nx\n\n### Review\n\nx\n`;

const SOUND = [
  '# 2.0.0',
  '',
  'Convert the settings file before anything else.',
  '',
  '## settings-key-renamed',
  '',
  'The key `colour` is read as `color`. A settings file that still says',
  '`colour` is refused.',
  '',
  '### Where',
  '',
  'The settings file, which every contributor reads.',
  '',
  '### Detect',
  '',
  '```shell',
  "grep -n '^colour:' settings.yaml",
  '```',
  '',
  '### Ask first',
  '',
  'Every reader needs 2.0.0.',
  '',
  '### Change',
  '',
  '```shell',
  "sed -i.bak 's/^colour:/color:/' settings.yaml",
  '```',
  '',
  '### Verify',
  '',
  'The `grep` from Detect prints nothing.',
  '',
].join('\n');

describe('where a project keeps its upgrade files', () => {
  it('names the directory and the file for breaks with no version yet', () => {
    expect(UPGRADE_DIR).toBe('.releasetools/mind-the-diff');
    expect(UNRELEASED).toBe('unreleased.md');
  });
});

describe("an upgrade file's shape", () => {
  it('reads a sound file as sound', () => {
    expect(problemsIn('2.0.0.md', parseUpgradeFile(SOUND))).toEqual([]);
    expect(
      problemsIn(UNRELEASED, parseUpgradeFile(SOUND.replace('# 2.0.0', '# Unreleased'))),
    ).toEqual([]);
  });

  it("reads an entry's id, first paragraph and sections", () => {
    const { title, entries } = parseUpgradeFile(SOUND);

    expect(title).toBe('2.0.0');
    expect(entries.map((entry) => entry.id)).toEqual(['settings-key-renamed']);
    expect(entries[0]!.summary).toBe(
      'The key `colour` is read as `color`. A settings file that still says `colour` is refused.',
    );
    expect(entries[0]!.sections).toEqual(['Where', 'Detect', 'Ask first', 'Change', 'Verify']);
  });

  it('leaves headings inside a fenced block alone', () => {
    const text =
      '# 1.0.0\n\n## a-b\n\nWhat changed.\n\n### Where\n\nx\n\n### Detect\n\n````markdown\n### Change\n## not-an-entry\n````\n\n### Change\n\ny\n\n### Verify\n\nz\n';
    const { entries } = parseUpgradeFile(text);

    expect(entries).toHaveLength(1);
    expect(entries[0]!.sections).toEqual(['Where', 'Detect', 'Change', 'Verify']);
  });

  it('reads a heading with a long run of spaces before a lone CR in linear time', () => {
    const text = `# 1.0.0\n\n## ${' '.repeat(200_000)}\rx\n\n${ENTRY('a')}`;

    expect(parseUpgradeFile(text).entries.map((entry) => entry.id)).toContain('a');
  });

  it('takes a heading with no name for no heading', () => {
    const text = `# 1.0.0\n\n##   \n\n${ENTRY('a')}`;

    expect(parseUpgradeFile(text).entries.map((entry) => entry.id)).toEqual(['a']);
  });

  it('trims the spaces around a heading', () => {
    const { title, entries } = parseUpgradeFile('#   1.0.0  \n\n##  a-b \t\n\nx\n\n###   Where  \n');

    expect(title).toBe('1.0.0');
    expect(entries).toEqual([{ id: 'a-b', summary: 'x', sections: ['Where'] }]);
  });

  it('keeps a fence open until one at least as long closes it', () => {
    const text =
      '# 1.0.0\n\n## a\n\nx\n\n### Where\n\n````text\n```\n## inside\n```\n````\n\n### Detect\n\n### Change\n\n### Verify\n';

    expect(parseUpgradeFile(text).entries.map((entry) => entry.id)).toEqual(['a']);
  });

  it.each([
    ["a title that is not the file's version", '1.0.0.md', '# 1.0.1\n', /title/],
    ['unreleased.md titled with a version', 'unreleased.md', '# 1.0.0\n', /Unreleased/],
    ['a file with no title', '1.0.0.md', ENTRY('a'), /title/],
    ['a file named for no version', 'notes.md', `# notes\n\n${ENTRY('a')}`, /named/],
    [
      'an id that is not lowercase and hyphenated',
      '1.0.0.md',
      '# 1.0.0\n\n## Bad_Id\n\nx\n',
      /Bad_Id/,
    ],
    [
      'an entry with no first paragraph',
      '1.0.0.md',
      '# 1.0.0\n\n## a\n\n### Where\n',
      /a: .*first paragraph/,
    ],
    [
      'a missing section',
      '1.0.0.md',
      '# 1.0.0\n\n## a\n\nx\n\n### Where\n\n### Detect\n\n### Change\n',
      /a: .*Verify/,
    ],
    [
      'sections out of order',
      '1.0.0.md',
      '# 1.0.0\n\n## a\n\nx\n\n### Detect\n\n### Where\n\n### Change\n\n### Verify\n',
      /a: .*order/,
    ],
    [
      'Ask first after Change',
      '1.0.0.md',
      '# 1.0.0\n\n## a\n\nx\n\n### Where\n\n### Detect\n\n### Change\n\n### Ask first\n\n### Verify\n',
      /a: .*Ask first/,
    ],
    ['an id used twice in one file', '1.0.0.md', `# 1.0.0\n\n${ENTRY('a')}\n${ENTRY('a')}`, /a: .*twice/],
    ['a file with no entry', '1.0.0.md', '# 1.0.0\n', /no entry/],
  ])('reports %s', (_, name, text, expected) => {
    expect(problemsIn(name, parseUpgradeFile(text)).join('\n')).toMatch(expected);
  });

  it('reads a notice as sound', () => {
    const text = `# 1.0.0\n\n${NOTICE('a')}\n${ENTRY('b')}`;

    expect(problemsIn('1.0.0.md', parseUpgradeFile(text))).toEqual([]);
  });

  it.each([
    [
      'a notice that carries Change',
      `${NOTICE('a')}\n### Change\n\nx\n`,
      /a: a notice carries Where, Detect and Review.*Change/,
    ],
    [
      'a notice that carries Ask first',
      '## a\n\nx\n\n### Where\n\n### Detect\n\n### Ask first\n\n### Review\n',
      /a: a notice carries Where, Detect and Review.*Ask first/,
    ],
    ['a notice with no Detect', '## a\n\nx\n\n### Where\n\n### Review\n', /a: lacks the section Detect/],
    [
      'a notice with its sections out of order',
      '## a\n\nx\n\n### Where\n\n### Review\n\n### Detect\n',
      /a: the sections Where, Detect, Review are out of order/,
    ],
  ])('reports %s', (_, entry, expected) => {
    const problems = problemsIn('1.0.0.md', parseUpgradeFile(`# 1.0.0\n\n${entry}`));

    expect(problems.join('\n')).toMatch(expected);
  });

  it('allows a section the format does not name', () => {
    const text = `# 1.0.0\n\n${ENTRY('a')}\n### Background\n\nWhy.\n`;

    expect(problemsIn('1.0.0.md', parseUpgradeFile(text))).toEqual([]);
  });
});

describe('an id that two files share', () => {
  it('is reported once, against the later file, naming the first', () => {
    const files = [
      { file: '1.0.0.md', entries: parseUpgradeFile(`# 1.0.0\n\n${ENTRY('a')}`).entries },
      { file: '1.1.0.md', entries: parseUpgradeFile(`# 1.1.0\n\n${ENTRY('b')}\n${ENTRY('a')}`).entries },
    ];

    expect(repeatedIds(files)).toEqual([{ file: '1.1.0.md', id: 'a', first: '1.0.0.md' }]);
  });

  it('says nothing about an id repeated inside one file, which that file reports', () => {
    const files = [
      { file: '1.0.0.md', entries: parseUpgradeFile(`# 1.0.0\n\n${ENTRY('a')}\n${ENTRY('a')}`).entries },
    ];

    expect(repeatedIds(files)).toEqual([]);
  });
});
