/** Where a project keeps its upgrade files, relative to its own directory. */
export const UPGRADE_DIR: string;

/** The upgrade file for breaks merged before their release has a version. */
export const UNRELEASED: string;

/** One breaking change, as its `## <id>` section declares it. */
export interface UpgradeEntry {
  id: string;
  /** The first paragraph under the id, on one line. Empty when there is none. */
  summary: string;
  /** The `###` headings under the id, in the order the file gives them. */
  sections: string[];
}

export interface UpgradeFile {
  /** The `#` heading the file opens with, or null when it has none. */
  title: string | null;
  entries: UpgradeEntry[];
}

/** Reads an upgrade file's title and entries, leaving fenced blocks alone. */
export function parseUpgradeFile(text: string): UpgradeFile;

/** Each rule of the format that a parsed upgrade file breaks, one sentence a rule. */
export function problemsIn(name: string, file: UpgradeFile): string[];

/** Each id that a later file repeats from an earlier one, in the order given. */
export function repeatedIds(
  files: ReadonlyArray<{ file: string; entries: ReadonlyArray<{ id: string }> }>,
): Array<{ file: string; id: string; first: string }>;
