import { describe, expect, it, vi } from "vitest";
import {
  revealMobileExplorer,
  setToggleExpanded,
  type DocumentRootLike,
  type ExplorerContentLike,
  type ExplorerLike,
  type MobileToggleLike,
  type ToggleLike,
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

  it("accepts real DOM Element and HTMLElement types", () => {
    // Compile-time check verified by `tsc --noEmit` (never executed in Node).
    const _acceptsDom = (el: Element, root: HTMLElement) => {
      revealMobileExplorer(el, root);
      setToggleExpanded(el, false);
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
