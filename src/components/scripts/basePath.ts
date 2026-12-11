// Base path resolution for Explorer links when `<body data-basepath>` is empty or absent
// (e.g., `quartz build --serve` behind a prefix-stripping reverse proxy or Quartz 5.0.0).

function trimSlashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) === 47) start++;
  while (end > start && value.charCodeAt(end - 1) === 47) end--;
  return value.slice(start, end);
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment.replace(/%(?![0-9a-f]{2})/gi, "%25")).normalize("NFC");
  } catch {
    return segment.normalize("NFC");
  }
}

function pathSegments(pathname: string): string[] {
  const clean = pathname.split(/[?#]/, 1)[0] ?? "";
  if (!clean.startsWith("/")) return [];
  return clean.split("/").filter(Boolean).map(decodeSegment);
}

function matchesSegments(pathSegs: string[], slugSegs: string[]): boolean {
  if (pathSegs.length !== slugSegs.length) return false;
  return slugSegs.every((seg, i) => {
    const actual = pathSegs[i];
    if (actual === seg) return true;
    return i === slugSegs.length - 1 && actual?.replace(/\.html$/i, "") === seg;
  });
}

/** Whether `pathname` serves `currentSlug` directly at the site root `/` (no subpath prefix). */
function isAtSiteRoot(pathname: string, currentSlug: string | undefined): boolean {
  const trimmedSlug = currentSlug?.trim() ?? "";
  if (!trimmedSlug) return false;
  const pathSegs = pathSegments(pathname);
  const normalized = trimSlashes(trimmedSlug);

  // Treat "/" or bare "index" as the home page, while letting trailing-slash "index/" match a
  // folder literally named `index`.
  if (trimmedSlug === "/" || (!trimmedSlug.endsWith("/") && normalized === "index")) {
    return (
      pathSegs.length === 0 ||
      (pathSegs.length === 1 && pathSegs[0]?.replace(/\.html$/i, "") === "index")
    );
  }
  if (normalized === "404") return false;

  const slugSegs = normalized.split("/").filter(Boolean).map(decodeSegment);
  if (slugSegs.length === 0) return false;

  if (trimmedSlug.endsWith("/")) {
    return matchesSegments(pathSegs, [...slugSegs, "index"]) || matchesSegments(pathSegs, slugSegs);
  }
  if (slugSegs[slugSegs.length - 1] === "index") {
    return matchesSegments(pathSegs, slugSegs) || matchesSegments(pathSegs, slugSegs.slice(0, -1));
  }
  return matchesSegments(pathSegs, slugSegs);
}

/**
 * Extract the path segment from Quartz's `cfg.baseUrl` (e.g., `"example.com/some-prefix"` or
 * `"example.com:8443/some-prefix"` → `"/some-prefix"`, `"example.com"` → `""`).
 */
export function basePathFromBaseUrl(baseUrl: string | undefined): string {
  const trimmed = baseUrl?.trim();
  if (!trimmed || trimmed.includes("\\")) return "";

  let withScheme: string;
  if (/^https?:\/\/[^/]/i.test(trimmed)) {
    withScheme = trimmed;
  } else if (trimmed.startsWith("//") && trimmed.length > 2 && trimmed[2] !== "/") {
    withScheme = `https:${trimmed}`;
  } else if (
    trimmed.startsWith("/") ||
    /^[a-zA-Z][a-zA-Z\d+\-.]*:(?!\d+(?:[/?#]|$))/.test(trimmed)
  ) {
    return "";
  } else {
    withScheme = `https://${trimmed}`;
  }

  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    const path = trimSlashes(url.pathname);
    return path ? `/${path}` : "";
  } catch {
    return "";
  }
}

export interface ResolveExplorerBasePathOptions {
  /** Base path set on `<body data-basepath>` by Quartz core. */
  bodyBasePath?: string;
  /** Path segment extracted from `cfg.baseUrl` (via `<div data-base-url-path>`). */
  configBasePath?: string;
  /** Current browser URL pathname (`window.location.pathname`). */
  pathname?: string;
  /** Current page slug (from the `nav`/`render` event or `<body data-slug>`). */
  currentSlug?: string;
}

/**
 * Resolve the base path prefix for Explorer links (`""` at root, or `"/prefix"` without a
 * trailing slash).
 *
 * Prefers an explicit `<body data-basepath>` from Quartz core. When that is empty and
 * `cfg.baseUrl` includes a subpath, returns the `baseUrl` path segment whenever the current URL
 * starts with that prefix, while returning `""` if the page is served at `/` (such as local
 * `quartz build --serve`). Never reflects arbitrary untrusted prefixes from `pathname`.
 */
export function resolveExplorerBasePath(options: ResolveExplorerBasePathOptions): string {
  const explicit = trimSlashes(options.bodyBasePath?.trim() ?? "");
  if (explicit) return `/${explicit}`;

  const configured = trimSlashes(options.configBasePath?.trim() ?? "");
  if (!configured || !options.pathname) return "";

  const pathSegs = pathSegments(options.pathname);
  const baseSegs = configured.split("/").filter(Boolean).map(decodeSegment);
  if (baseSegs.length === 0 || pathSegs.length < baseSegs.length) return "";
  if (!baseSegs.every((seg, i) => pathSegs[i] === seg)) return "";

  if (isAtSiteRoot(options.pathname, options.currentSlug)) return "";
  return `/${configured}`;
}
