import { describe, expect, it, vi } from "vitest";
import {
  MOBILE_MEDIA_QUERY,
  revealMobileExplorer,
  setToggleExpanded,
  setupMobileExplorers,
  type DocumentRootLike,
  type ExplorerContentLike,
  type ExplorerLike,
  type MediaQueryChangeEventLike,
  type MediaQueryListLike,
  type MobileToggleLike,
  type ResponsiveExplorerLike,
  type ToggleLike,
  type ViewportLike,
} from "../src/components/scripts/mobile";

function makeFixture(opts: {
  mobileVisible: boolean;
  initialContentCssDisplay: string;
  initialHideUntilLoaded?: boolean;
  initialContentInlineDisplay?: string;
  hasMobileToggle?: boolean;
  hasContent?: boolean;
  hasCheckVisibility?: boolean;
  checkVisibilityThrows?: boolean;
}) {
  const explorerClasses = new Set<string>();
  const mobileClasses = new Set<string>(
    opts.initialHideUntilLoaded === false ? [] : ["hide-until-loaded"],
  );
  const docClasses = new Set<string>(["mobile-no-scroll"]);
  const toggleAttrs: Array<Record<string, string>> = [{}, {}];
  const events: string[] = [];

  let inlineDisplay = opts.initialContentInlineDisplay ?? "";
  const content: ExplorerContentLike | null =
    opts.hasContent === false
      ? null
      : {
          style: {
            get display() {
              return inlineDisplay;
            },
            set display(value: string) {
              events.push(`content.display=${value}`);
              inlineDisplay = value;
            },
          },
        };

  const currentContentDisplay = () => {
    if (!content) return "";
    if (inlineDisplay) return inlineDisplay;
    // Mirrors `.hide-until-loaded ~ .explorer-content { display: none }` on mobile
    if (mobileClasses.has("hide-until-loaded")) {
      return opts.initialContentCssDisplay;
    }
    return "block";
  };

  let contentDisplayDuringVisibilityCheck: string | null = null;

  const mobileToggle: MobileToggleLike | null =
    opts.hasMobileToggle === false
      ? null
      : {
          classList: {
            remove(token: string) {
              events.push(`mobile.remove(${token})`);
              mobileClasses.delete(token);
            },
          },
          ...(opts.hasCheckVisibility === false
            ? {}
            : {
                checkVisibility() {
                  contentDisplayDuringVisibilityCheck = currentContentDisplay();
                  events.push(`checkVisibility(content=${contentDisplayDuringVisibilityCheck})`);
                  if (opts.checkVisibilityThrows) {
                    throw new Error("boom");
                  }
                  return opts.mobileVisible && !mobileClasses.has("hide-until-loaded");
                },
              }),
        };

  const toggles: ToggleLike[] = toggleAttrs.map((attrs) => ({
    setAttribute(name: string, value: string) {
      attrs[name] = value;
    },
  }));

  function querySelector(selector: ".mobile-explorer"): MobileToggleLike | null;
  function querySelector(selector: ".explorer-content"): ExplorerContentLike | null;
  function querySelector(
    selector: ".mobile-explorer" | ".explorer-content",
  ): MobileToggleLike | ExplorerContentLike | null {
    return selector === ".mobile-explorer" ? mobileToggle : content;
  }

  const explorer: ExplorerLike = {
    classList: {
      add(token: string) {
        events.push(`explorer.add(${token})`);
        explorerClasses.add(token);
      },
    },
    querySelector,
    querySelectorAll() {
      return toggles;
    },
  };

  const docElement: DocumentRootLike = {
    classList: {
      remove(token: string) {
        events.push(`doc.remove(${token})`);
        docClasses.delete(token);
      },
    },
  };

  return {
    explorer,
    docElement,
    content,
    explorerClasses,
    mobileClasses,
    docClasses,
    toggleAttrs,
    events,
    getDisplay: () => currentContentDisplay(),
    getContentDisplayDuringVisibilityCheck: () => contentDisplayDuringVisibilityCheck,
  };
}

describe("revealMobileExplorer", () => {
  it("keeps .explorer-content hidden across checkVisibility and collapses before restoring display", () => {
    const fx = makeFixture({ mobileVisible: true, initialContentCssDisplay: "none" });

    revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay);

    expect(fx.events).toEqual([
      "content.display=none",
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=none)",
      "explorer.add(collapsed)",
      "doc.remove(mobile-no-scroll)",
      "content.display=",
    ]);
    expect(fx.mobileClasses.has("hide-until-loaded")).toBe(false);
    expect(fx.getContentDisplayDuringVisibilityCheck()).toBe("none");
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.content!.style!.display).toBe("");
    expect(fx.docClasses.has("mobile-no-scroll")).toBe(false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
  });

  it("does not touch .explorer-content display on desktop (preserves layout and scroll position)", () => {
    const fx = makeFixture({ mobileVisible: false, initialContentCssDisplay: "block" });

    revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay);

    expect(fx.events).toEqual([
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=block)",
    ]);
    expect(fx.mobileClasses.has("hide-until-loaded")).toBe(false);
    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.content!.style!.display).toBe("");
    expect(fx.docClasses.has("mobile-no-scroll")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{}, {}]);
  });

  it("restores display without collapsing when a hidden ancestor (e.g. desktop-only) hides the toggle on mobile", () => {
    const fx = makeFixture({ mobileVisible: false, initialContentCssDisplay: "none" });

    revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay);

    expect(fx.events).toEqual([
      "content.display=none",
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=none)",
      "content.display=",
    ]);
    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.content!.style!.display).toBe("");
    expect(fx.docClasses.has("mobile-no-scroll")).toBe(true);
  });

  it("collapses without mutating inline display on subsequent mobile render events", () => {
    const fx = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "block",
      initialHideUntilLoaded: false,
    });

    revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay);

    expect(fx.events).toEqual([
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=block)",
      "explorer.add(collapsed)",
      "doc.remove(mobile-no-scroll)",
    ]);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
  });

  it("does not mutate inline display when display: none is already set inline", () => {
    const fx = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      initialContentInlineDisplay: "none",
    });

    revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay);

    expect(fx.events).toEqual([
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=none)",
      "explorer.add(collapsed)",
      "doc.remove(mobile-no-scroll)",
    ]);
    expect(fx.content!.style!.display).toBe("none");
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
  });

  it("restores .explorer-content display even if checkVisibility throws", () => {
    const fx = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      checkVisibilityThrows: true,
    });

    expect(() => revealMobileExplorer(fx.explorer, fx.docElement, fx.getDisplay)).toThrow("boom");
    expect(fx.events).toEqual([
      "content.display=none",
      "mobile.remove(hide-until-loaded)",
      "checkVisibility(content=none)",
      "content.display=",
    ]);
    expect(fx.content!.style!.display).toBe("");
  });

  it("handles missing .mobile-explorer, missing .explorer-content, and missing checkVisibility", () => {
    const noMobile = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      hasMobileToggle: false,
    });
    revealMobileExplorer(noMobile.explorer, noMobile.docElement, noMobile.getDisplay);
    expect(noMobile.explorerClasses.size).toBe(0);

    const noContent = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      hasContent: false,
    });
    revealMobileExplorer(noContent.explorer, noContent.docElement, noContent.getDisplay);
    expect(noContent.explorerClasses.has("collapsed")).toBe(true);

    const noCheck = makeFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      hasCheckVisibility: false,
    });
    revealMobileExplorer(noCheck.explorer, noCheck.docElement, noCheck.getDisplay);
    expect(noCheck.mobileClasses.has("hide-until-loaded")).toBe(false);
    expect(noCheck.explorerClasses.has("collapsed")).toBe(false);
    expect(noCheck.content!.style!.display).toBe("");
  });

  it("works with the default display reader in Node and when Element/getComputedStyle are present", () => {
    const fxNode = makeFixture({ mobileVisible: true, initialContentCssDisplay: "none" });
    revealMobileExplorer(fxNode.explorer, fxNode.docElement);
    expect(fxNode.explorerClasses.has("collapsed")).toBe(true);

    class FakeElement {}
    try {
      vi.stubGlobal("Element", FakeElement);
      vi.stubGlobal("getComputedStyle", () => ({ display: "none" }));

      const fxDom = makeFixture({ mobileVisible: true, initialContentCssDisplay: "none" });
      Object.setPrototypeOf(fxDom.content, FakeElement.prototype);

      revealMobileExplorer(fxDom.explorer, fxDom.docElement);
      expect(fxDom.events).toEqual([
        "content.display=none",
        "mobile.remove(hide-until-loaded)",
        "checkVisibility(content=none)",
        "explorer.add(collapsed)",
        "doc.remove(mobile-no-scroll)",
        "content.display=",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("accepts real DOM Element, HTMLElement, and Window types", () => {
    // Compile-time check verified by `tsc --noEmit` (never executed in Node).
    const _acceptsDom = (
      el: Element,
      els: HTMLCollectionOf<Element>,
      root: HTMLElement,
      win: Window,
    ) => {
      revealMobileExplorer(el, root);
      setToggleExpanded(el, false);
      const stop = setupMobileExplorers(els, root, win);
      stop();
    };
    expect(typeof _acceptsDom).toBe("function");
  });
});

describe("setToggleExpanded", () => {
  it("sets aria-expanded on every toggle button", () => {
    const fx = makeFixture({ mobileVisible: false, initialContentCssDisplay: "block" });
    setToggleExpanded(fx.explorer, true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "true" }, { "aria-expanded": "true" }]);
    setToggleExpanded(fx.explorer, false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
  });
});

function makeResponsiveFixture(opts: {
  mobileVisible: boolean;
  initialContentCssDisplay: string;
  initialCollapsed?: boolean;
  initialHideUntilLoaded?: boolean;
  initialContentInlineTransition?: string;
  hasMobileToggle?: boolean;
  hasContent?: boolean;
  hasCheckVisibility?: boolean;
  flushThrows?: boolean;
}) {
  const explorerClasses = new Set<string>(opts.initialCollapsed ? ["collapsed"] : []);
  const mobileClasses = new Set<string>(
    opts.initialHideUntilLoaded === false ? [] : ["hide-until-loaded"],
  );
  const toggleAttrs: Array<Record<string, string>> = [{}, {}];
  const events: string[] = [];

  let mobileVisible = opts.mobileVisible;
  let inlineDisplay = "";
  let inlineTransition = opts.initialContentInlineTransition ?? "";

  const content: ExplorerContentLike | null =
    opts.hasContent === false
      ? null
      : {
          style: {
            get display() {
              return inlineDisplay;
            },
            set display(value: string) {
              events.push(`content.display=${value}`);
              inlineDisplay = value;
            },
            get transition() {
              return inlineTransition;
            },
            set transition(value: string) {
              events.push(`content.transition=${value}`);
              inlineTransition = value;
            },
          },
        };

  const currentContentDisplay = () => {
    if (!content) return "";
    if (inlineDisplay) return inlineDisplay;
    if (mobileClasses.has("hide-until-loaded")) {
      return opts.initialContentCssDisplay;
    }
    return "block";
  };

  const mobileToggle: MobileToggleLike | null =
    opts.hasMobileToggle === false
      ? null
      : {
          classList: {
            remove(token: string) {
              events.push(`mobile.remove(${token})`);
              mobileClasses.delete(token);
            },
          },
          ...(opts.hasCheckVisibility === false
            ? {}
            : {
                checkVisibility() {
                  return mobileVisible && !mobileClasses.has("hide-until-loaded");
                },
              }),
        };

  const toggles: ToggleLike[] = toggleAttrs.map((attrs) => ({
    setAttribute(name: string, value: string) {
      attrs[name] = value;
    },
  }));

  function querySelector(selector: ".mobile-explorer"): MobileToggleLike | null;
  function querySelector(selector: ".explorer-content"): ExplorerContentLike | null;
  function querySelector(
    selector: ".mobile-explorer" | ".explorer-content",
  ): MobileToggleLike | ExplorerContentLike | null {
    return selector === ".mobile-explorer" ? mobileToggle : content;
  }

  const explorer: ResponsiveExplorerLike = {
    classList: {
      add(token: string) {
        events.push(`explorer.add(${token})`);
        explorerClasses.add(token);
      },
      remove(token: string) {
        events.push(`explorer.remove(${token})`);
        explorerClasses.delete(token);
      },
      contains(token: string) {
        return explorerClasses.has(token);
      },
    },
    querySelector,
    querySelectorAll() {
      return toggles;
    },
  };

  const flushStyle = () => {
    events.push(
      `flushStyle(transition=${inlineTransition},collapsed=${explorerClasses.has("collapsed")})`,
    );
    if (opts.flushThrows) {
      throw new Error("flush failed");
    }
  };

  return {
    explorer,
    content,
    explorerClasses,
    mobileClasses,
    toggleAttrs,
    events,
    getDisplay: () => currentContentDisplay(),
    flushStyle,
    setMobileVisible(next: boolean) {
      mobileVisible = next;
    },
  };
}

function makeDocRoot(initialClasses: string[] = ["mobile-no-scroll"]) {
  const classes = new Set<string>(initialClasses);
  const events: string[] = [];
  const docElement: DocumentRootLike = {
    classList: {
      remove(token: string) {
        events.push(`doc.remove(${token})`);
        classes.delete(token);
      },
    },
  };
  return { docElement, classes, events };
}

function makeViewport(initialMatches: boolean, mode: "modern" | "legacy" = "modern") {
  let matches = initialMatches;
  let requestedQuery: string | null = null;
  const listeners = new Set<(event: MediaQueryChangeEventLike) => void>();
  let addCount = 0;
  let removeCount = 0;

  const mql: MediaQueryListLike =
    mode === "modern"
      ? {
          get matches() {
            return matches;
          },
          addEventListener(_type, listener) {
            addCount++;
            listeners.add(listener);
          },
          removeEventListener(_type, listener) {
            removeCount++;
            listeners.delete(listener);
          },
        }
      : {
          get matches() {
            return matches;
          },
          addListener(listener) {
            addCount++;
            listeners.add(listener);
          },
          removeListener(listener) {
            removeCount++;
            listeners.delete(listener);
          },
        };

  const viewport: ViewportLike = {
    matchMedia(query: string) {
      requestedQuery = query;
      return mql;
    },
  };

  return {
    viewport,
    getRequestedQuery: () => requestedQuery,
    getListenerCount: () => listeners.size,
    getAddCount: () => addCount,
    getRemoveCount: () => removeCount,
    fireChange(nextMatches: boolean, omitEventMatches = false) {
      matches = nextMatches;
      const event: MediaQueryChangeEventLike = omitEventMatches ? {} : { matches: nextMatches };
      for (const listener of Array.from(listeners)) {
        listener(event);
      }
    },
  };
}

describe("setupMobileExplorers", () => {
  it("expands the desktop sidebar when loaded at mobile width and then widened (#51)", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
    });
    const doc = makeDocRoot();
    const vp = makeViewport(true);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    expect(vp.getRequestedQuery()).toBe(MOBILE_MEDIA_QUERY);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
    expect(doc.classes.has("mobile-no-scroll")).toBe(false);

    fx.events.length = 0;
    doc.events.length = 0;

    // Widen past 800px
    fx.setMobileVisible(false);
    vp.fireChange(false);

    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "true" }, { "aria-expanded": "true" }]);
    expect(doc.events).toEqual(["doc.remove(mobile-no-scroll)"]);
    // Expanding into desktop sidebar should not mutate inline transition or display
    expect(fx.events).toEqual(["explorer.remove(collapsed)"]);

    stop();
    expect(vp.getListenerCount()).toBe(0);
  });

  it("collapses into a closed mobile menu without transition flash when loaded at desktop width and narrowed (#51)", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
    });
    const doc = makeDocRoot(["mobile-no-scroll"]);
    const vp = makeViewport(false);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    fx.events.length = 0;

    // Narrow to <= 800px
    fx.setMobileVisible(true);
    vp.fireChange(true);

    expect(fx.events).toEqual([
      "content.transition=none",
      "explorer.add(collapsed)",
      "flushStyle(transition=none,collapsed=true)",
      "content.transition=",
    ]);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
    expect(doc.classes.has("mobile-no-scroll")).toBe(false);

    // Widen back past 800px -> desktop sidebar opens again
    fx.setMobileVisible(false);
    vp.fireChange(false);

    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "true" }, { "aria-expanded": "true" }]);

    stop();
  });

  it("clears mobile-no-scroll when widening while the mobile drawer is open", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
    });
    const doc = makeDocRoot([]);
    const vp = makeViewport(true);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    // Simulate user opening the mobile menu
    fx.explorerClasses.delete("collapsed");
    doc.classes.add("mobile-no-scroll");

    // Widen past 800px
    fx.setMobileVisible(false);
    vp.fireChange(false);

    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "true" }, { "aria-expanded": "true" }]);
    expect(doc.classes.has("mobile-no-scroll")).toBe(false);

    stop();
  });

  it("preserves a manually collapsed desktop sidebar across desktop -> mobile -> desktop", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
    });
    const doc = makeDocRoot([]);
    const vp = makeViewport(false);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    // User collapses the sidebar on desktop
    fx.explorerClasses.add("collapsed");

    // Narrow to mobile
    fx.setMobileVisible(true);
    vp.fireChange(true);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);

    // User opens the mobile drawer on mobile
    fx.explorerClasses.delete("collapsed");
    doc.classes.add("mobile-no-scroll");

    // Widen back to desktop -> restores the user's collapsed desktop state and clears scroll lock
    fx.setMobileVisible(false);
    vp.fireChange(false);

    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
    expect(doc.classes.has("mobile-no-scroll")).toBe(false);

    stop();
  });

  it("leaves a desktop-only explorer untouched across mobile crossings", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
      initialCollapsed: true,
    });
    const doc = makeDocRoot([]);
    const vp = makeViewport(false);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    fx.events.length = 0;

    // On mobile, .desktop-only hides the whole explorer, so checkVisibility stays false
    vp.fireChange(true);
    vp.fireChange(false);

    expect(fx.events).toEqual([]);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);

    stop();
  });

  it("collapses a mobile-only explorer when narrowing from desktop to mobile", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
    });
    const doc = makeDocRoot([]);
    const vp = makeViewport(false);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    expect(fx.explorerClasses.has("collapsed")).toBe(false);

    // Narrowing reveals .mobile-only and its .mobile-explorer toggle
    fx.setMobileVisible(true);
    vp.fireChange(true);

    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);

    stop();
  });

  it("tracks multiple explorers independently with one shared media listener", () => {
    const first = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
      initialCollapsed: true,
    });
    const second = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
    });
    const doc = makeDocRoot([]);
    const vp = makeViewport(false);

    const stop = setupMobileExplorers(
      [first.explorer, second.explorer],
      doc.docElement,
      vp.viewport,
      {
        getDisplay: (el) => (el === first.content ? first.getDisplay() : second.getDisplay()),
        flushStyle: (el) => (el === first.content ? first.flushStyle() : second.flushStyle()),
      },
    );

    expect(vp.getAddCount()).toBe(1);

    // Narrow to mobile -> both collapsed
    first.setMobileVisible(true);
    second.setMobileVisible(true);
    vp.fireChange(true);

    expect(first.explorerClasses.has("collapsed")).toBe(true);
    expect(second.explorerClasses.has("collapsed")).toBe(true);

    // Widen back to desktop -> first stays collapsed, second opens
    first.setMobileVisible(false);
    second.setMobileVisible(false);
    vp.fireChange(false);

    expect(first.explorerClasses.has("collapsed")).toBe(true);
    expect(second.explorerClasses.has("collapsed")).toBe(false);

    stop();
  });

  it("stops responding after cleanup and makes repeated cleanup calls idempotent", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
    });
    const doc = makeDocRoot();
    const vp = makeViewport(true);

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    stop();
    stop();

    expect(vp.getRemoveCount()).toBe(1);
    expect(vp.getListenerCount()).toBe(0);

    fx.setMobileVisible(false);
    vp.fireChange(false);

    // State does not change after listener cleanup
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
  });

  it("supports legacy MediaQueryList addListener/removeListener and mql.matches fallback", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
      hasCheckVisibility: false,
    });
    const doc = makeDocRoot();
    const vp = makeViewport(false, "legacy");

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    expect(vp.getAddCount()).toBe(1);

    // Narrow with event lacking `.matches` -> falls back to mql.matches
    vp.fireChange(true, true);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);

    // Widen -> expands desktop sidebar
    vp.fireChange(false, true);
    expect(fx.explorerClasses.has("collapsed")).toBe(false);

    stop();
    stop();
    expect(vp.getRemoveCount()).toBe(1);
    expect(vp.getListenerCount()).toBe(0);
  });

  it("collapses on initial mobile load and expands on widen when checkVisibility is absent", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      hasCheckVisibility: false,
    });
    const doc = makeDocRoot();
    const vp = makeViewport(true, "legacy");

    const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport, {
      getDisplay: fx.getDisplay,
      flushStyle: fx.flushStyle,
    });

    // Collapsed on initial mobile load while keeping .explorer-content hidden across reveal
    expect(fx.events).toEqual([
      "content.display=none",
      "mobile.remove(hide-until-loaded)",
      "explorer.add(collapsed)",
      "content.display=",
    ]);
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "false" }, { "aria-expanded": "false" }]);
    expect(doc.classes.has("mobile-no-scroll")).toBe(false);

    // Widen -> expands desktop sidebar
    vp.fireChange(false, true);
    expect(fx.explorerClasses.has("collapsed")).toBe(false);
    expect(fx.toggleAttrs).toEqual([{ "aria-expanded": "true" }, { "aria-expanded": "true" }]);

    stop();
    expect(vp.getListenerCount()).toBe(0);
  });

  it("restores inline transition even if flushStyle throws and leaves transition: none alone", () => {
    const throwing = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
      initialContentInlineTransition: "opacity 150ms",
      flushThrows: true,
    });
    const doc = makeDocRoot();
    const vp = makeViewport(false);

    const stop1 = setupMobileExplorers([throwing.explorer], doc.docElement, vp.viewport, {
      getDisplay: throwing.getDisplay,
      flushStyle: throwing.flushStyle,
    });

    throwing.setMobileVisible(true);
    expect(() => vp.fireChange(true)).toThrow("flush failed");
    expect(throwing.content!.style!.transition).toBe("opacity 150ms");
    stop1();

    const preNone = makeResponsiveFixture({
      mobileVisible: false,
      initialContentCssDisplay: "block",
      initialContentInlineTransition: "none",
    });
    const vp2 = makeViewport(false);
    const stop2 = setupMobileExplorers([preNone.explorer], doc.docElement, vp2.viewport, {
      getDisplay: preNone.getDisplay,
      flushStyle: preNone.flushStyle,
    });

    preNone.events.length = 0;
    preNone.setMobileVisible(true);
    vp2.fireChange(true);

    expect(preNone.events).toEqual(["explorer.add(collapsed)"]);
    expect(preNone.content!.style!.transition).toBe("none");
    stop2();
  });

  it("does not register a listener when viewport lacks matchMedia or no explorers have a mobile toggle", () => {
    const fx = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
    });
    const doc = makeDocRoot();

    const stopNoVp = setupMobileExplorers([fx.explorer], doc.docElement, undefined, {
      getDisplay: fx.getDisplay,
    });
    expect(fx.explorerClasses.has("collapsed")).toBe(true);
    stopNoVp();

    const noToggle = makeResponsiveFixture({
      mobileVisible: true,
      initialContentCssDisplay: "none",
      hasMobileToggle: false,
    });
    const vp = makeViewport(true);
    const stopNoToggle = setupMobileExplorers([noToggle.explorer], doc.docElement, vp.viewport, {
      getDisplay: noToggle.getDisplay,
    });
    expect(vp.getAddCount()).toBe(0);
    stopNoToggle();
  });

  it("flushes style via getComputedStyle when Element/getComputedStyle are available", () => {
    class FakeElement {}
    const readTransform = vi.fn(() => "matrix(1, 0, 0, 1, -390, 0)");
    try {
      vi.stubGlobal("Element", FakeElement);
      vi.stubGlobal("getComputedStyle", () => ({
        display: "block",
        get transform() {
          return readTransform();
        },
      }));

      const fx = makeResponsiveFixture({
        mobileVisible: false,
        initialContentCssDisplay: "block",
      });
      Object.setPrototypeOf(fx.content, FakeElement.prototype);
      const doc = makeDocRoot();
      const vp = makeViewport(false);

      const stop = setupMobileExplorers([fx.explorer], doc.docElement, vp.viewport);

      fx.setMobileVisible(true);
      vp.fireChange(true);

      expect(readTransform).toHaveBeenCalledTimes(1);
      expect(fx.explorerClasses.has("collapsed")).toBe(true);
      expect(fx.content!.style!.transition).toBe("");
      stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
