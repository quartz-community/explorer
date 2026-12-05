// Initial reveal of the mobile explorer toggle and collapsed drawer state (browser only).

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
  };
}

export interface ExplorerLike {
  classList: {
    add(token: string): void;
  };
  querySelector(selector: ".mobile-explorer"): MobileToggleLike | null;
  querySelector(selector: ".explorer-content"): ExplorerContentLike | null;
  querySelectorAll(selector: ".explorer-toggle"): ArrayLike<ToggleLike>;
}

export interface DocumentRootLike {
  classList: {
    remove(token: string): void;
  };
}

function defaultGetDisplay(el: ExplorerContentLike): string {
  if (typeof Element === "undefined" || typeof getComputedStyle !== "function") return "";
  return el instanceof Element ? getComputedStyle(el).display : "";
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
 */
export function revealMobileExplorer(
  explorer: ExplorerLike,
  docElement: DocumentRootLike,
  getDisplay: (el: ExplorerContentLike) => string = defaultGetDisplay,
): void {
  const mobileExplorer = explorer.querySelector(".mobile-explorer");
  if (!mobileExplorer) return;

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

  try {
    mobileExplorer.classList.remove("hide-until-loaded");

    if (mobileExplorer.checkVisibility && mobileExplorer.checkVisibility()) {
      explorer.classList.add("collapsed");
      setToggleExpanded(explorer, false);
      docElement.classList.remove("mobile-no-scroll");
    }
  } finally {
    if (contentStyle) {
      contentStyle.display = prevDisplay;
    }
  }
}
