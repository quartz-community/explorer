import { describe, expect, it } from "vitest";
import { createListenerScope } from "../src/components/scripts/listeners";

describe("createListenerScope", () => {
  it("replaces prior listeners on repeated renders without prenav (#61)", () => {
    const scope = createListenerScope();
    const explorer = {};
    const toggle = new EventTarget();
    const spaCleanups: Array<() => void> = [];
    const addCleanup = (fn: () => void) => spaCleanups.push(fn);

    let collapsed = false;
    const bind = () => {
      const signal = scope.reset(explorer, addCleanup);
      toggle.addEventListener(
        "click",
        () => {
          collapsed = !collapsed;
        },
        { signal },
      );
    };

    // Initial "nav" followed by an in-place "render" (e.g. encrypted-pages decryption)
    bind();
    bind();
    expect(spaCleanups).toHaveLength(1);

    // Clicking toggles once instead of running stacked listeners that cancel out
    toggle.dispatchEvent(new Event("click"));
    expect(collapsed).toBe(true);
    toggle.dispatchEvent(new Event("click"));
    expect(collapsed).toBe(false);
  });

  it("tracks multiple explorers independently", () => {
    const scope = createListenerScope();
    const explorerA = {};
    const explorerB = {};
    const toggleA = new EventTarget();
    const toggleB = new EventTarget();

    let clicksA = 0;
    let clicksB = 0;
    toggleA.addEventListener("click", () => clicksA++, { signal: scope.reset(explorerA) });
    toggleB.addEventListener("click", () => clicksB++, { signal: scope.reset(explorerB) });

    // Rebinding explorerA leaves explorerB's listener intact
    toggleA.addEventListener("click", () => clicksA++, { signal: scope.reset(explorerA) });

    toggleA.dispatchEvent(new Event("click"));
    toggleB.dispatchEvent(new Event("click"));
    expect(clicksA).toBe(1);
    expect(clicksB).toBe(1);
  });

  it("aborts all explorers on cleanupAll and re-registers addCleanup on the next nav", () => {
    const scope = createListenerScope();
    const explorerA = {};
    const explorerB = {};
    const toggleA = new EventTarget();
    const toggleB = new EventTarget();
    const spaCleanups: Array<() => void> = [];
    const addCleanup = (fn: () => void) => spaCleanups.push(fn);

    let clicks = 0;
    toggleA.addEventListener("click", () => clicks++, {
      signal: scope.reset(explorerA, addCleanup),
    });
    toggleB.addEventListener("click", () => clicks++, {
      signal: scope.reset(explorerB, addCleanup),
    });
    expect(spaCleanups).toHaveLength(1);

    // SPA "prenav" runs the registered cleanup
    spaCleanups.pop()!();
    toggleA.dispatchEvent(new Event("click"));
    toggleB.dispatchEvent(new Event("click"));
    expect(clicks).toBe(0);

    // Next page "nav" re-registers with window.addCleanup
    toggleA.addEventListener("click", () => clicks++, {
      signal: scope.reset(explorerA, addCleanup),
    });
    expect(spaCleanups).toHaveLength(1);
    toggleA.dispatchEvent(new Event("click"));
    expect(clicks).toBe(1);
  });
});
