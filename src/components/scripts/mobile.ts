// Responsive mobile/desktop explorer toggle reveal and viewport transition handling (browser only).

/** Matches the mobile breakpoint in `explorer.scss` (`@media all and (max-width: 800px)`). */
export const MOBILE_MEDIA_QUERY = "(max-width: 800px)";

export interface ToggleLike {
  setAttribute(name: string, value: string): void;
}

export interface MobileToggleLike {
  classList: {
    remove(token: string): void;
  };
  checkVisibility?: () => boolean;
}

export interface ExplorerContentLike {
  style?: {
    display: string;
    transition?: string;
  };
}

export interface ExplorerLike {
  classList: {
    add(token: string): void;
    remove?(token: string): void;
    contains?(token: string): boolean;
  };
  querySelector(selector: ".mobile-explorer"): MobileToggleLike | null;
  querySelector(selector: ".explorer-content"): ExplorerContentLike | null;
  querySelectorAll(selector: ".explorer-toggle"): ArrayLike<ToggleLike>;
}

export interface ResponsiveExplorerLike extends ExplorerLike {
  classList: {
    add(token: string): void;
    remove(token: string): void;
    contains(token: string): boolean;
  };
}

export interface DocumentRootLike {
  classList: {
    remove(token: string): void;
  };
}

export interface MediaQueryChangeEventLike {
  matches?: boolean;
}

export interface MediaQueryListLike {
  readonly matches: boolean;
  addEventListener?(type: "change", listener: (event: MediaQueryChangeEventLike) => void): void;
  removeEventListener?(type: "change", listener: (event: MediaQueryChangeEventLike) => void): void;
  addListener?(listener: (event: MediaQueryChangeEventLike) => void): void;
  removeListener?(listener: (event: MediaQueryChangeEventLike) => void): void;
}

export interface ViewportLike {
  matchMedia?(query: string): MediaQueryListLike;
}

export interface MobileExplorerOptions {
  getDisplay?: (el: ExplorerContentLike) => string;
  flushStyle?: (el: ExplorerContentLike) => void;
}

function defaultGetDisplay(el: ExplorerContentLike): string {
  if (typeof Element === "undefined" || typeof getComputedStyle !== "function") return "";
  return el instanceof Element ? getComputedStyle(el).display : "";
}

function defaultFlushStyle(el: ExplorerContentLike): void {
  if (typeof Element === "undefined" || typeof getComputedStyle !== "function") return;
  if (el instanceof Element) {
    void getComputedStyle(el).transform;
  }
}

/**
 * `aria-expanded` belongs on the buttons that open and close the explorer (it
 * isn't allowed on the explorer's plain div).
 */
export function setToggleExpanded(
  explorer: Pick<ExplorerLike, "querySelectorAll">,
  expanded: boolean,
): void {
  for (const toggle of Array.from(explorer.querySelectorAll(".explorer-toggle"))) {
    toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
  }
}

/**
 * Reveal the mobile toggle button and, on mobile layouts where it becomes visible,
 * collapse the explorer before `.explorer-content` is unhidden.
 *
 * Removing `hide-until-loaded` also stops `.hide-until-loaded ~ .explorer-content { display: none }`
 * from matching. Calling `checkVisibility()` immediately after forces a synchronous style
 * calculation while `.explorer` still lacks `.collapsed`, resolving `.explorer-content` as open
 * (`translateX(0)`) and triggering its 200ms slide-out transition when `.collapsed` is added.
 * Holding `.explorer-content` at `display: none` across that check avoids the flash and animation
 * without disturbing desktop layouts (where `.explorer-content` is already visible).
 *
 * Returns `true` when the explorer was collapsed for a visible mobile toggle.
 */
export function revealMobileExplorer(
  explorer: ExplorerLike,
  docElement: DocumentRootLike,
  getDisplay: (el: ExplorerContentLike) => string = defaultGetDisplay,
  fallbackMobile = false,
): boolean {
  const mobileExplorer = explorer.querySelector(".mobile-explorer");
  if (!mobileExplorer) return false;

  const explorerContent = explorer.querySelector(".explorer-content");
  const contentStyle =
    explorerContent?.style &&
    explorerContent.style.display !== "none" &&
    getDisplay(explorerContent) === "none"
      ? explorerContent.style
      : null;
  const prevDisplay = contentStyle ? contentStyle.display : "";

  if (contentStyle) {
    contentStyle.display = "none";
  }

  let isMobile = false;

  try {
    mobileExplorer.classList.remove("hide-until-loaded");

    const visible = mobileExplorer.checkVisibility
      ? mobileExplorer.checkVisibility()
      : fallbackMobile;
    if (visible) {
      isMobile = true;
      explorer.classList.add("collapsed");
      setToggleExpanded(explorer, false);
      docElement.classList.remove("mobile-no-scroll");
    }
  } finally {
    if (contentStyle) {
      contentStyle.display = prevDisplay;
    }
  }

  return isMobile;
}

/**
 * Collapse the mobile drawer without triggering its 200ms slide-out transition
 * when crossing from desktop width into mobile width.
 */
function collapseWithoutTransition(
  explorer: ResponsiveExplorerLike,
  docElement: DocumentRootLike,
  flushStyle: (el: ExplorerContentLike) => void,
): void {
  const explorerContent = explorer.querySelector(".explorer-content");
  const contentStyle =
    explorerContent?.style && explorerContent.style.transition !== "none"
      ? explorerContent.style
      : null;
  const prevTransition = contentStyle ? (contentStyle.transition ?? "") : "";

  if (contentStyle) {
    contentStyle.transition = "none";
  }

  try {
    explorer.classList.add("collapsed");
    setToggleExpanded(explorer, false);
    docElement.classList.remove("mobile-no-scroll");
    if (explorerContent && contentStyle) {
      flushStyle(explorerContent);
    }
  } finally {
    if (contentStyle) {
      contentStyle.transition = prevTransition;
    }
  }
}

interface TrackedExplorer {
  explorer: ResponsiveExplorerLike;
  isMobile: boolean;
  desktopCollapsed: boolean;
}

/**
 * Reveal all explorers for the current viewport and keep their `.collapsed`,
 * `aria-expanded`, and `mobile-no-scroll` state in sync when the viewport crosses
 * the mobile breakpoint.
 *
 * Returns a cleanup function that removes the media-query listener.
 */
export function setupMobileExplorers(
  explorers: ArrayLike<ResponsiveExplorerLike>,
  docElement: DocumentRootLike,
  viewport?: ViewportLike,
  options: MobileExplorerOptions = {},
): () => void {
  const getDisplay = options.getDisplay ?? defaultGetDisplay;
  const flushStyle = options.flushStyle ?? defaultFlushStyle;
  const mql = viewport?.matchMedia?.(MOBILE_MEDIA_QUERY) ?? null;

  const tracked: TrackedExplorer[] = [];

  for (const explorer of Array.from(explorers)) {
    const isMobile = revealMobileExplorer(explorer, docElement, getDisplay, mql?.matches ?? false);
    const mobileToggle = explorer.querySelector(".mobile-explorer");
    if (!mobileToggle) continue;

    const desktopCollapsed = isMobile ? false : explorer.classList.contains("collapsed");

    tracked.push({ explorer, isMobile, desktopCollapsed });
  }

  if (!mql || tracked.length === 0) {
    return () => {};
  }

  const onMediaChange = (event?: MediaQueryChangeEventLike) => {
    const mediaMatches = typeof event?.matches === "boolean" ? event.matches : mql.matches;

    for (const entry of tracked) {
      const mobileToggle = entry.explorer.querySelector(".mobile-explorer");
      if (!mobileToggle) continue;

      const nowMobile = mobileToggle.checkVisibility
        ? mobileToggle.checkVisibility()
        : mediaMatches;
      if (nowMobile === entry.isMobile) continue;

      if (nowMobile) {
        entry.desktopCollapsed = entry.explorer.classList.contains("collapsed");
        entry.isMobile = true;
        collapseWithoutTransition(entry.explorer, docElement, flushStyle);
      } else {
        entry.isMobile = false;
        if (entry.desktopCollapsed) {
          entry.explorer.classList.add("collapsed");
        } else {
          entry.explorer.classList.remove("collapsed");
        }
        setToggleExpanded(entry.explorer, !entry.desktopCollapsed);
        docElement.classList.remove("mobile-no-scroll");
      }
    }
  };

  let stopped = false;

  if (typeof mql.addEventListener === "function") {
    mql.addEventListener("change", onMediaChange);
    return () => {
      if (stopped) return;
      stopped = true;
      mql.removeEventListener?.("change", onMediaChange);
    };
  }

  if (typeof mql.addListener === "function") {
    mql.addListener(onMediaChange);
    return () => {
      if (stopped) return;
      stopped = true;
      mql.removeListener?.(onMediaChange);
    };
  }

  return () => {};
}
