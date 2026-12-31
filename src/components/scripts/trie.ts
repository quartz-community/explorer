import {
  simplifySlug,
  slugifyFilePath,
  type FilePath,
  type FullSlug,
} from "@quartz-community/utils/path";

/** The parts of a content index entry the explorer's tree uses. */
export interface TrieEntry {
  slug: string;
  filePath?: string;
  title?: string;
  [key: string]: unknown;
}

/**
 * The explorer's tree of folders and pages, built in the browser from the content index (the
 * nodes `sortFn`, `filterFn` and `mapFn` receive).
 */
export class FileTrieNode {
  children: FileTrieNode[];
  slugSegments: string[];
  data: TrieEntry | null;
  isFolder: boolean;
  /** The folder's name as in the vault (`Daily Notes` for `daily-notes`). */
  fileSegmentHint: string | null | undefined;
  displayNameOverride: string | undefined;

  constructor(segments: string[], data?: TrieEntry) {
    this.children = [];
    this.slugSegments = segments;
    this.data = data || null;
    this.isFolder = false;
    this.fileSegmentHint = null;
    this.displayNameOverride = undefined;
  }

  get displayName(): string {
    if (this.displayNameOverride !== undefined) return this.displayNameOverride;
    const nonIndexTitle = this.data?.title === "index" ? undefined : this.data?.title;
    return nonIndexTitle || this.fileSegmentHint || this.slugSegment || "";
  }

  /** Pages under this node. A folder counts its descendants; a page counts as 1. */
  get fileCount(): number {
    return this.children.reduce(
      (count, child) => count + child.fileCount,
      this.isFolder ? 0 : 1,
    );
  }

  set displayName(name: string) {
    this.displayNameOverride = name;
  }

  get slug(): string {
    const path = this.slugSegments.join("/");
    return this.isFolder ? path + "/index" : path;
  }

  get slugSegment(): string {
    return this.slugSegments[this.slugSegments.length - 1] || "";
  }

  makeChild(path: string[], file: TrieEntry | undefined): FileTrieNode {
    const fullPath = [...this.slugSegments, path[0]!];
    const child = new FileTrieNode(fullPath, file);
    this.children.push(child);
    return child;
  }

  insert(path: string[], file: TrieEntry): void {
    if (path.length === 0) return;
    this.isFolder = true;
    const segment = path[0];
    if (path.length === 1) {
      if (segment === "index") {
        if (!this.data) this.data = file;
      } else {
        this.makeChild(path, file);
      }
    } else {
      // A folder, not a page of the same name: `notes.md` and `notes/` are separate entries, as
      // in Obsidian, whichever the content index lists first.
      let child = this.children.find((c) => c.isFolder && c.slugSegment === segment);
      if (!child) {
        child = this.makeChild(path, undefined);
      }
      const fileParts = (file.filePath || file.slug || "").split("/");
      child.fileSegmentHint = fileParts[fileParts.length - path.length];
      child.insert(path.slice(1), file);
    }
  }

  add(file: TrieEntry): void {
    // Place a page by its file path, link to it by its slug: a note with a permalink (published
    // somewhere else) stays in its folder, as in Obsidian Publish.
    const position = file.filePath ? slugifyFilePath(file.filePath as FilePath) : file.slug;
    this.insert(position.split("/"), file);
  }

  sort(sortFn: (a: FileTrieNode, b: FileTrieNode) => number): void {
    this.children.sort(sortFn);
    this.children.forEach((c) => c.sort(sortFn));
  }

  filter(filterFn: (node: FileTrieNode) => boolean): void {
    this.children = this.children.filter(filterFn);
    this.children.forEach((c) => c.filter(filterFn));
  }

  map(mapFn: (node: FileTrieNode) => unknown): void {
    mapFn(this);
    this.children.forEach((c) => c.map(mapFn));
  }

  static fromEntries(entries: Array<[string, TrieEntry]>): FileTrieNode {
    const trie = new FileTrieNode([], undefined);
    entries.forEach(([, entry]) => trie.add(entry));
    return trie;
  }
}

function matchesSlug(
  candidate: string | undefined,
  currentSlug: string,
  simplifiedCurrent: string,
): boolean {
  if (!candidate) return false;
  if (candidate === currentSlug) return true;
  return simplifySlug(candidate as FullSlug) === simplifiedCurrent;
}

/** Whether two slugs refer to the same page (exact match or equal after `simplifySlug`). */
export function sameSlug(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return simplifySlug(a as FullSlug) === simplifySlug(b as FullSlug);
}

/**
 * The file-path position slug for `currentSlug` from the raw content index entries, or
 * `currentSlug` itself when no entry matches (e.g. a generated folder page). Used as the
 * prefix-fallback path when a page is excluded from a `rootFolder` or filtered trie.
 */
export function entryPositionSlug(
  entries: Array<[string, TrieEntry]>,
  currentSlug: string,
): string {
  if (!currentSlug) return currentSlug;
  const simplifiedCurrent = simplifySlug(currentSlug as FullSlug);
  for (const [, entry] of entries) {
    if (matchesSlug(entry.slug, currentSlug, simplifiedCurrent)) {
      return entry.filePath ? slugifyFilePath(entry.filePath as FilePath) : entry.slug;
    }
  }
  return currentSlug;
}

/**
 * Folders in `trie` that hold `currentSlug` (directly or in a nested folder), so the explorer
 * opens them even when folders start collapsed or the page has a `permalink` whose slug does not
 * share its folder's path prefix (#52).
 *
 * Falls back to folder-path prefix matching on `fallbackSlug` only when `currentSlug` is absent
 * from the tree (for example, a generated folder page or a page removed by `filterFn`).
 */
export function foldersContainingSlug(
  trie: FileTrieNode,
  currentSlug: string,
  fallbackSlug: string = currentSlug,
): Set<FileTrieNode> {
  const open = new Set<FileTrieNode>();
  if (!currentSlug) return open;

  const simplifiedCurrent = simplifySlug(currentSlug as FullSlug);

  const visit = (node: FileTrieNode): boolean => {
    let contains = matchesSlug(node.data?.slug, currentSlug, simplifiedCurrent);
    if (!node.isFolder) return contains;
    for (const child of node.children) {
      if (visit(child)) contains = true;
    }
    if (contains && node.slugSegments.length > 0) {
      open.add(node);
    }
    return contains;
  };

  if (visit(trie)) return open;
  if (!fallbackSlug) return open;

  const simplifiedFallback = simplifySlug(fallbackSlug as FullSlug);
  const markByPrefix = (node: FileTrieNode): void => {
    if (!node.isFolder) return;
    if (node.slugSegments.length > 0) {
      const folderPath = simplifySlug(node.slug as FullSlug);
      if (folderPath && folderPath !== "/" && simplifiedFallback.startsWith(folderPath)) {
        open.add(node);
      }
    }
    for (const child of node.children) {
      markByPrefix(child);
    }
  };
  markByPrefix(trie);
  return open;
}
