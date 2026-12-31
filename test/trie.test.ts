import { describe, expect, it } from "vitest";
import { findRootFolder } from "../src/components/scripts/root";
import {
  FileTrieNode,
  entryPositionSlug,
  foldersContainingSlug,
  sameSlug,
  type TrieEntry,
} from "../src/components/scripts/trie";

/** A content index entry: `filePath` is relative to the content folder. */
const page = (filePath: string, extra: Partial<TrieEntry> = {}): [string, TrieEntry] => {
  const slug =
    extra.slug ??
    filePath
      .replace(/\.md$/, "")
      .split("/")
      .map((s) => s.toLowerCase().replace(/ /g, "-"))
      .join("/");
  return [
    slug,
    { slug, filePath, title: filePath.split("/").pop()!.replace(/\.md$/, ""), ...extra },
  ];
};

/** The tree as nested `displayName`s (folders as `[name, children]`). */
const shape = (node: FileTrieNode): unknown[] =>
  node.children.map((c) => (c.isFolder ? [c.displayName, shape(c)] : c.displayName));

describe("the explorer's file tree", () => {
  it("nests pages in their folders, named as in the vault", () => {
    const trie = FileTrieNode.fromEntries([
      page("Notes/Daily Notes/2026-11-26.md"),
      page("Notes/todo.md"),
      page("readme.md"),
    ]);
    expect(shape(trie)).toEqual([["Notes", [["Daily Notes", ["2026-11-26"]], "todo"]], "readme"]);
    const daily = trie.children[0]!.children[0]!;
    expect(daily.slug).toBe("notes/daily-notes/index");
    expect(daily.slugSegment).toBe("daily-notes");
    expect(trie.fileCount).toBe(3);
    expect(trie.children[0]!.fileCount).toBe(2);
    expect(daily.fileCount).toBe(1);
    expect(daily.children[0]!.slug).toBe("notes/daily-notes/2026-11-26");
  });

  it("gives a folder its index page's title, not the title `index`", () => {
    const trie = FileTrieNode.fromEntries([
      page("Projects/index.md", { title: "All projects" }),
      page("Projects/x.md"),
      page("Archive/index.md", { title: "index" }),
      page("Archive/y.md"),
    ]);
    expect(shape(trie)).toEqual([
      ["All projects", ["x"]],
      ["Archive", ["y"]],
    ]);
    // the index page is the folder's data, not a child of its own
    expect(trie.children[0]!.data?.slug).toBe("projects/index");
  });

  it("keeps the first index page of a folder", () => {
    const trie = FileTrieNode.fromEntries([
      page("a/index.md", { title: "First" }),
      page("a/index.md", { title: "Second", slug: "a/index" }),
      page("a/x.md"),
    ]);
    expect(trie.children[0]!.displayName).toBe("First");
  });

  it("places a page with a permalink in its folder, keeping its slug", () => {
    const trie = FileTrieNode.fromEntries([
      page("Notes/moved.md", { slug: "elsewhere/moved" }),
      page("Notes/other.md"),
    ]);
    expect(shape(trie)).toEqual([["Notes", ["moved", "other"]]]);
    expect(trie.children[0]!.children[0]!.data?.slug).toBe("elsewhere/moved");
  });

  it("places an entry without a file path by its slug", () => {
    const trie = FileTrieNode.fromEntries([["tags/x", { slug: "tags/x", title: "x" }]]);
    expect(shape(trie)).toEqual([["tags", ["x"]]]);
  });

  it("falls back to the slug segment for a page without a title", () => {
    const trie = FileTrieNode.fromEntries([page("a/b.md", { title: "" })]);
    expect(trie.children[0]!.children[0]!.displayName).toBe("b");
    trie.children[0]!.displayName = "Renamed";
    expect(trie.children[0]!.displayName).toBe("Renamed");
  });

  it("filters, maps and sorts every level", () => {
    const trie = FileTrieNode.fromEntries([
      page("b/z.md"),
      page("b/a.md"),
      page("b/tags/u.md"),
      page("tags/t.md"),
      page("c.md"),
    ]);
    trie.filter((n) => n.slugSegment !== "tags");
    trie.map((n) => {
      if (!n.isFolder && n.data) n.displayName = n.displayName.toUpperCase();
    });
    trie.sort((x, y) => x.displayName.localeCompare(y.displayName));
    expect(shape(trie)).toEqual([["b", ["A", "Z"]], "C"]);
  });

  it("shows a page beside a folder of the same name, whatever the order", () => {
    const after = FileTrieNode.fromEntries([page("notes/x.md"), page("notes.md")]);
    expect(shape(after)).toEqual([["notes", ["x"]], "notes"]);
    const before = FileTrieNode.fromEntries([page("notes.md"), page("notes/x.md")]);
    expect(shape(before)).toEqual(["notes", ["notes", ["x"]]]);
    const [notesPage, notesFolder] = before.children;
    expect(notesPage!.slug).toBe("notes");
    expect(notesFolder!.slug).toBe("notes/index");
    expect(notesFolder!.data).toBeNull();
  });

  it("still gives a folder its index page beside a page of the same name", () => {
    const trie = FileTrieNode.fromEntries([
      page("notes.md"),
      page("notes/index.md", { title: "All notes" }),
      page("notes/x.md"),
    ]);
    expect(shape(trie)).toEqual(["notes", ["All notes", ["x"]]]);
  });
});

describe("foldersContainingSlug", () => {
  const openSlugs = (trie: FileTrieNode, currentSlug: string, fallbackSlug?: string) =>
    [...foldersContainingSlug(trie, currentSlug, fallbackSlug)].map((n) => n.slug).sort();

  it("opens a folder holding a page whose permalink drops the folder prefix (#52)", () => {
    const trie = FileTrieNode.fromEntries([
      page("View/Groups.md", { slug: "groups" }),
      page("Other/Note.md"),
    ]);
    expect(openSlugs(trie, "groups")).toEqual(["view/index"]);
    expect(openSlugs(trie, "/groups")).toEqual(["view/index"]);
  });

  it("opens every ancestor folder for a deeply nested permalink page", () => {
    const trie = FileTrieNode.fromEntries([
      page("Docs/View/Sub/Groups.md", { slug: "groups" }),
      page("Docs/Sibling/Other.md"),
    ]);
    expect(openSlugs(trie, "groups")).toEqual([
      "docs/index",
      "docs/view/index",
      "docs/view/sub/index",
    ]);
  });

  it("opens the real folder and not a folder matching the permalink's path prefix or index slug", () => {
    const trie = FileTrieNode.fromEntries([
      page("Archive/secret.md", { slug: "notes/secret" }),
      page("Archive/overview.md", { slug: "notes/index" }),
      page("Notes/other.md"),
    ]);
    expect(openSlugs(trie, "notes/secret")).toEqual(["archive/index"]);
    expect(openSlugs(trie, "notes/index")).toEqual(["archive/index"]);
    expect(openSlugs(trie, "notes/")).toEqual(["archive/index"]);
  });

  it("opens folders for a normal nested page, a plain index page, a permalinked index page, or a generated folder page", () => {
    const trie = FileTrieNode.fromEntries([
      page("Notes/Daily Notes/2026-11-26.md"),
      page("Docs/index.md", { title: "Docs" }),
      page("Docs/View/index.md", { slug: "overview" }),
      page("Docs/View/item.md"),
      page("Plain/Sub/child.md"),
    ]);
    expect(openSlugs(trie, "notes/daily-notes/2026-11-26")).toEqual([
      "notes/daily-notes/index",
      "notes/index",
    ]);
    // Plain folder index page without permalink
    expect(openSlugs(trie, "docs/index")).toEqual(["docs/index"]);
    expect(openSlugs(trie, "docs/")).toEqual(["docs/index"]);
    // Folder index page with permalink
    expect(openSlugs(trie, "overview")).toEqual(["docs/index", "docs/view/index"]);
    // Generated folder pages (no index.md on Plain or Plain/Sub)
    expect(openSlugs(trie, "plain/index")).toEqual(["plain/index"]);
    expect(openSlugs(trie, "/plain/")).toEqual(["plain/index"]);
    expect(openSlugs(trie, "plain/sub/index")).toEqual(["plain/index", "plain/sub/index"]);
  });

  it("keeps a folder closed when viewing a sibling page of the same name", () => {
    const trie = FileTrieNode.fromEntries([page("notes.md"), page("notes/x.md")]);
    expect(openSlugs(trie, "notes")).toEqual([]);
    expect(openSlugs(trie, "notes/index")).toEqual(["notes/index"]);
  });

  it("works on a rootFolder subtree without falsely opening folders on excluded permalinks", () => {
    const entries = [
      page("Notes/View/Groups.md", { slug: "groups" }),
      page("Notes/Sub/a.md"),
      page("Archive/secret.md", { slug: "notes/sub/secret" }),
      page("Other/x.md"),
    ];
    const sub = findRootFolder(FileTrieNode.fromEntries(entries), "Notes")!;
    expect(openSlugs(sub, "groups", entryPositionSlug(entries, "groups"))).toEqual([
      "notes/index",
      "notes/view/index",
    ]);
    expect(openSlugs(sub, "other/x", entryPositionSlug(entries, "other/x"))).toEqual([]);
    expect(
      openSlugs(sub, "notes/sub/secret", entryPositionSlug(entries, "notes/sub/secret")),
    ).toEqual([]);
  });

  it("falls back cleanly for filtered-out pages (including nested and permalinked ones) without boundary leaks", () => {
    const entries = [
      page("Notes/visible.md"),
      page("Notes/Sub/hidden.md"),
      page("Notes/secret.md", { slug: "secret-alias" }),
      page("notes.md"),
      page("notes-extra.md"),
      page("Other/a.md"),
    ];
    const trie = FileTrieNode.fromEntries(entries);
    trie.filter(
      (n) =>
        n.isFolder ||
        (n.slugSegment !== "hidden" &&
          n.slugSegment !== "secret" &&
          n.slugSegment !== "notes" &&
          n.slugSegment !== "notes-extra"),
    );

    expect(
      openSlugs(trie, "notes/sub/hidden", entryPositionSlug(entries, "notes/sub/hidden")),
    ).toEqual(["notes/index", "notes/sub/index"]);
    expect(openSlugs(trie, "secret-alias", entryPositionSlug(entries, "secret-alias"))).toEqual([
      "notes/index",
    ]);
    // Filtered-out sibling `notes.md` and prefix-similar `notes-extra.md` must not open `notes/`
    expect(openSlugs(trie, "notes", entryPositionSlug(entries, "notes"))).toEqual([]);
    expect(openSlugs(trie, "notes-extra", entryPositionSlug(entries, "notes-extra"))).toEqual([]);
  });

  it("opens nothing for an empty slug or the root home page (with or without index.md)", () => {
    const withIndex = FileTrieNode.fromEntries([
      page("index.md", { slug: "index" }),
      page("Notes/a.md"),
    ]);
    expect(openSlugs(withIndex, "")).toEqual([]);
    expect(openSlugs(withIndex, "index")).toEqual([]);
    expect(openSlugs(withIndex, "/")).toEqual([]);

    const withoutIndex = FileTrieNode.fromEntries([page("Notes/a.md")]);
    expect(openSlugs(withoutIndex, "index")).toEqual([]);
    expect(openSlugs(withoutIndex, "/")).toEqual([]);
  });

  it("sameSlug normalizes leading slashes and trailing /index", () => {
    expect(sameSlug("groups", "groups")).toBe(true);
    expect(sameSlug("groups/index", "groups/")).toBe(true);
    expect(sameSlug("groups", "/groups")).toBe(true);
    expect(sameSlug("notes", "notes/index")).toBe(false);
    expect(sameSlug(undefined, "groups")).toBe(false);
  });
});
