// Per-explorer AbortController tracking (browser only).

export type AddCleanupFn = (fn: () => void) => void;

export interface ListenerScope {
  /** Abort any prior listeners for `explorer` and return a fresh signal for the new bind. */
  reset(explorer: object, addCleanup?: AddCleanupFn): AbortSignal;
  /** Abort and clear all tracked explorers (e.g. on SPA `prenav`). */
  cleanupAll(): void;
}

/**
 * Tracks one AbortController per explorer so in-place `"render"` events
 * (dispatched without `"prenav"`, e.g. `@quartz-community/encrypted-pages`) and
 * overlapping async renders replace previous listeners instead of stacking (#61).
 */
export function createListenerScope(): ListenerScope {
  const controllers = new Map<object, AbortController>();
  let cleanupRegistered = false;

  const cleanupAll = (): void => {
    cleanupRegistered = false;
    const list = Array.from(controllers.values());
    controllers.clear();
    for (const controller of list) {
      controller.abort();
    }
  };

  const reset = (explorer: object, addCleanup?: AddCleanupFn): AbortSignal => {
    controllers.get(explorer)?.abort();
    const controller = new AbortController();
    controllers.set(explorer, controller);
    if (!cleanupRegistered && typeof addCleanup === "function") {
      cleanupRegistered = true;
      addCleanup(cleanupAll);
    }
    return controller.signal;
  };

  return { reset, cleanupAll };
}
