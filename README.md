# @quartz-community/explorer

The Explorer component for Quartz - navigate your digital garden with an interactive file tree.

## Features

- 📁 Interactive folder tree with collapse/expand functionality
- 📱 Mobile-friendly slide-out navigation
- 💾 Persistent state (remembers open/closed folders)
- 🔗 Configurable folder click behavior (link or collapse)
- ⚡ Built-in search and overflow handling

## Installation

```bash
npx quartz plugin add @quartz-community/explorer
```

## Usage

This plugin is already enabled in the default `quartz.config.yaml`:

```yaml title="quartz.config.yaml"
plugins:
  - source: "@quartz-community/explorer"
    enabled: true
    options:
      folderClickBehavior: link
      folderDefaultState: collapsed
      useSavedState: true
    layout:
      position: left
      priority: 50
```

Callback options (`sortFn`, `filterFn`, `mapFn`) can't be expressed in YAML. Set them in a TypeScript override:

```ts title="quartz.ts (override)"
import * as ExternalPlugin from "./.quartz/plugins";

// Must be placed before loadQuartzConfig()
ExternalPlugin.Explorer({
  mapFn: (node) => {
    node.displayName = node.displayName.toUpperCase();
    return node;
  },
});
```

### Several explorers

List the plugin once per explorer, each entry with its own options and layout. `rootFolder` shows only one folder's contents (a folder path as in your vault, or its slug), for example the full tree plus a second explorer for a notes folder:

```yaml title="quartz.config.yaml"
plugins:
  - source: "@quartz-community/explorer"
    enabled: true
    layout:
      position: left
      priority: 50
  - source: "@quartz-community/explorer"
    enabled: true
    options:
      title: Notes
      rootFolder: Notes/Daily Notes
    layout:
      position: left
      priority: 55
      display: desktop-only # one menu button on phones
```

Quartz notes that the plugin is listed more than once and renders one explorer per entry. Opened folders are remembered per folder, so a folder shown in both explorers is open or closed in both; scroll positions are kept per explorer. Options set in a TypeScript override apply to every entry.

## Configuration Options

```typescript
interface ExplorerOptions {
  /** Title displayed above the explorer (default: the localized "Explorer") */
  title?: string;

  /** Show only this folder's contents, e.g. "Notes" or "Notes/Daily Notes" (default: everything) */
  rootFolder?: string;

  /** Default state for folders: "collapsed" or "open" (default: "collapsed") */
  folderDefaultState: "collapsed" | "open";

  /** Behavior when clicking folders: "collapse" to toggle, "link" to navigate (default: "link") */
  folderClickBehavior: "collapse" | "link";

  /** Whether to persist folder state in localStorage (default: true) */
  useSavedState: boolean;

  /** Show how many pages each folder, and the explorer as a whole, contains (default: false) */
  showFileCount: boolean;

  /** Sort rules, applied in sequence as tie-breakers (default: folders first, then by title) */
  sort?: Array<SortKey | { by: SortKey; direction?: "asc" | "desc"; firstTagOnly?: boolean }>;

  /** Custom sort function for entries (TypeScript only); replaces `sort` */
  sortFn?: (a: FileTrieNode, b: FileTrieNode) => number;

  /** Custom filter function for entries */
  filterFn?: (node: FileTrieNode) => boolean;

  /** Custom map function for transforming entries; returns the (modified) node */
  mapFn?: (node: FileTrieNode) => FileTrieNode;

  /** Order in which to apply filter, map, and sort (default: ["filter", "map", "sort"]) */
  order?: Array<"filter" | "map" | "sort">;
}
```

### Sorting

`sort` is a list of rules. Each folder's entries are sorted by the first rule; entries it considers equal are sorted by the next one, and so on. A rule is `{ by: <key>, direction: asc | desc }` (`direction` defaults to `asc`), or just the key. As in [Bases](https://help.obsidian.md/bases/syntax) views, `direction` may also be written `ASC` / `DESC`, and `by` as `property`.

| `by`     | Sorts by                                                                                                                                                                                                                                                                                                                                                                               |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `folder` | Folders before files (`desc`: files before folders)                                                                                                                                                                                                                                                                                                                                    |
| `title`  | The displayed name (the page title), in natural order: `Note 2` before `Note 10`, case-insensitive                                                                                                                                                                                                                                                                                     |
| `name`   | The file or folder name, whatever the title or `mapFn` (e.g. numbered names: `10 Research`)                                                                                                                                                                                                                                                                                            |
| `date`   | The page's date, as Quartz picks it (`defaultDateType`: created, modified or published). A folder's date is its index page's date when that page sets one in its frontmatter, else the date of its newest page. Needs a Quartz version that writes `date` to `contentIndex.json` (and `dateFromFrontmatter`, for the index-page rule; without it folders always use their newest page) |
| `tag`    | The page's tags in the order they are written (see below)                                                                                                                                                                                                                                                                                                                              |

Tags are compared like words letter by letter: first tags against each other; if those are equal, second tags; and so on. A tag list that is the start of the other (`[news]` vs `[news, tech]`) comes first. With `firstTagOnly: true` (`{ by: tag, firstTagOnly: true }`), only the first tags are compared and entries sharing a first tag are left to the next rule. Tag names compare in natural, case-insensitive order.

Entries without a date or tags come after the others, in either direction. The default is folders first, then by title:

```yaml title="quartz.config.yaml"
- source: "@quartz-community/explorer"
  enabled: true
  options:
    sort:
      - folder
      - title
```

Newest first, folders still on top (a folder counts as new as its newest page):

```yaml
sort:
  - folder
  - { by: date, direction: desc }
  - title
```

Grouped by first tag, newest first within a tag:

```yaml
sort:
  - by: tag
    firstTagOnly: true
  - by: date
    direction: desc
```

On a Quartz version without dates in the content index, the `date` rule finds no dates and the next rule decides. A `sortFn` set in TypeScript replaces `sort`. Sorting runs at the `sort` step of `order` (below), so with the default order it sees the names `mapFn` set.

### Order of filter, map and sort

`order` sets the order in which `filterFn`, `mapFn` and `sortFn` run (default `["filter", "map", "sort"]`). It can be set in YAML. Sort before mapping when `mapFn` changes the names the sort compares, for example to strip [Johnny.Decimal](https://johnnydecimal.com/) prefixes (`10 Research` → `Research`) while keeping the numbered order:

```yaml title="quartz.config.yaml"
- source: "@quartz-community/explorer"
  enabled: true
  options:
    order: [filter, sort, map]
```

```ts title="quartz.ts (override)"
ExternalPlugin.Explorer({
  mapFn: (node) => {
    node.displayName = node.displayName.replace(/^\d+\s+/, "");
    return node;
  },
});
```

## Default Behavior

By default, the Explorer:

- Shows folders in a collapsed state
- Opens folders when clicked (navigates to index page)
- Saves folder states between sessions
- Excludes the "tags" folder from the tree
- Sorts folders first, then files alphabetically (with numeric ordering): `sort: [folder, title]`

## Development

This is a first-party Quartz community plugin. It serves as both:

1. A production-ready Explorer component
2. A reference implementation for building Quartz community plugins

## Documentation

See the [plugin page](https://quartz.jzhao.xyz/plugins/Explorer) and the [Explorer feature page](https://quartz.jzhao.xyz/features/explorer) in the Quartz documentation.

## License

MIT
