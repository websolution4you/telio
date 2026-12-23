"use client";

import { useEffect, useRef } from "react";

export type ModalHistoryLayer = {
  id: number;
  close: () => void;
};

export interface HistoryLikeWindow {
  history: {
    readonly state: unknown;
    pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
    go: (delta?: number) => void;
  };
  location: {
    readonly pathname: string;
    readonly search: string;
  };
  addEventListener: (
    type: string,
    listener: (event: any) => void,
    options?: boolean | AddEventListenerOptions
  ) => void;
  removeEventListener: (
    type: string,
    listener: (event: any) => void,
    options?: boolean | EventListenerOptions
  ) => void;
  setTimeout: (handler: () => void, timeout?: number) => any;
  clearTimeout: (handle: any) => void;
}

export interface ModalHistoryController {
  register: (onClose: () => void) => () => void;
  getActiveDepth: () => number;
  getPushedDepth: () => number;
  dispose: () => void;
}

/**
 * Vytvorí centrálny správcu histórie pre otvorené modálne okná.
 * Pri otvorení modálu pridá syntetický záznam do `window.history`,
 * takže tlačidlo Späť (v desktop/mobilnom prehliadači, PWA alebo Android WebView)
 * zavrie iba najvrchnejší otvorený modál namiesto opustenia stránky / zatvorenia aplikácie.
 */
export function createModalHistoryController(win: HistoryLikeWindow): ModalHistoryController {
  const sessionId = `telio_modal_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  let nextLayerId = 1;
  const activeStack: ModalHistoryLayer[] = [];
  let pushedDepth = 0;
  let originRoute = "";
  let syncTimer: any = null;
  let pendingProgrammaticPopCount = 0;
  let pendingPopSafetyTimer: any = null;
  let isPageUnloading = false;
  let listenersAttached = false;

  const getCurrentRoute = () => `${win.location.pathname}${win.location.search}`;

  const readStateDepth = (state: unknown): number => {
    if (typeof state !== "object" || state === null) return 0;
    const rec = state as Record<string, unknown>;
    if (rec.__telioModalSession !== sessionId) return 0;
    const depth = Number(rec.__telioModalDepth);
    return Number.isInteger(depth) && depth > 0 ? depth : 0;
  };

  const scheduleSync = () => {
    if (isPageUnloading) return;
    if (syncTimer !== null) return;
    syncTimer = win.setTimeout(() => {
      syncTimer = null;
      syncHistory();
    }, 0);
  };

  const armProgrammaticPopSafetyTimer = () => {
    if (pendingPopSafetyTimer !== null) {
      win.clearTimeout(pendingPopSafetyTimer);
    }
    pendingPopSafetyTimer = win.setTimeout(() => {
      pendingPopSafetyTimer = null;
      pendingProgrammaticPopCount = 0;
      scheduleSync();
    }, 150);
  };

  const syncHistory = () => {
    if (isPageUnloading || pendingProgrammaticPopCount > 0) return;

    const desiredDepth = activeStack.length;

    if (desiredDepth > pushedDepth) {
      if (pushedDepth === 0) {
        originRoute = getCurrentRoute();
      }
      while (pushedDepth < desiredDepth) {
        pushedDepth += 1;
        const rawPrev =
          typeof win.history.state === "object" && win.history.state !== null
            ? (win.history.state as Record<string, unknown>)
            : {};
        const nextData: Record<string, unknown> = {};
        for (const key of Object.keys(rawPrev)) {
          // Necháme Next.js App Router skopírovať vlastné __NA a __PRIVATE_NEXTJS_INTERNALS_TREE
          // cez jeho patchnutý window.history.pushState bez vyvolania ACTION_RESTORE (url vynechané).
          if (
            key !== "__NA" &&
            key !== "_N" &&
            key !== "__telioModalSession" &&
            key !== "__telioModalDepth"
          ) {
            nextData[key] = rawPrev[key];
          }
        }
        nextData.__telioModalSession = sessionId;
        nextData.__telioModalDepth = pushedDepth;
        win.history.pushState(nextData, "");
      }
      return;
    }

    if (desiredDepth < pushedDepth) {
      const currentRoute = getCurrentRoute();
      const topDepth = readStateDepth(win.history.state);

      // Voláme history.go(-delta) iba vtedy, ak je na vrchu histórie stále náš syntetický záznam
      // na rovnakej URL (aby sme nikdy nezrušili navigáciu na inú stránku alebo platobnú bránu).
      if (topDepth > desiredDepth && (!originRoute || currentRoute === originRoute)) {
        const delta = topDepth - desiredDepth;
        pushedDepth = desiredDepth;
        if (pushedDepth === 0) {
          originRoute = "";
        }
        pendingProgrammaticPopCount += 1;
        armProgrammaticPopSafetyTimer();
        win.history.go(-delta);
      } else {
        pushedDepth = desiredDepth;
        if (pushedDepth === 0) {
          originRoute = "";
        }
      }
    }
  };

  const onPopState = (event: any) => {
    if (pendingProgrammaticPopCount > 0) {
      pendingProgrammaticPopCount -= 1;
      if (pendingProgrammaticPopCount === 0 && pendingPopSafetyTimer !== null) {
        win.clearTimeout(pendingPopSafetyTimer);
        pendingPopSafetyTimer = null;
      }
      if (typeof event?.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      scheduleSync();
      return;
    }

    const currentRoute = getCurrentRoute();
    const stateDepth = readStateDepth(event !== undefined && "state" in (event || {}) ? event.state : win.history.state);

    // Ak používateľ skočil cez históriu rovno na inú URL trasu, neblokujeme router a iba vyčistíme lokálny stack.
    if (originRoute && currentRoute !== originRoute && stateDepth === 0) {
      pushedDepth = 0;
      originRoute = "";
      const toClose = activeStack.splice(0).reverse();
      for (const layer of toClose) {
        try {
          layer.close();
        } catch (err) {
          console.error("[useModalBackDismiss] close error:", err);
        }
      }
      return;
    }

    // Používateľ stlačil Späť (šípka v prehliadači / gesto späť v mobile / Android tlačidlo späť), kým je otvorený modál
    if (activeStack.length > 0 && stateDepth < activeStack.length) {
      if (typeof event?.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      pushedDepth = stateDepth;
      if (pushedDepth === 0) {
        originRoute = "";
      }
      const toClose = activeStack.splice(stateDepth).reverse();
      for (const layer of toClose) {
        try {
          layer.close();
        } catch (err) {
          console.error("[useModalBackDismiss] close error:", err);
        }
      }
      return;
    }

    // Ak používateľ po zatvorení modálu tlačidlom Späť klikol Dopredu na už neaktívny syntetický záznam,
    // vrátime kurzor histórie späť na reálny stav.
    if (stateDepth > activeStack.length) {
      if (typeof event?.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      const excess = stateDepth - activeStack.length;
      pushedDepth = activeStack.length;
      if (pushedDepth === 0) {
        originRoute = "";
      }
      pendingProgrammaticPopCount += 1;
      armProgrammaticPopSafetyTimer();
      win.history.go(-excess);
    }
  };

  const onBeforeUnload = () => {
    isPageUnloading = true;
    if (syncTimer !== null) {
      win.clearTimeout(syncTimer);
      syncTimer = null;
    }
  };

  const onPageShow = () => {
    isPageUnloading = false;
  };

  const ensureListeners = () => {
    if (listenersAttached) return;
    listenersAttached = true;
    win.addEventListener("popstate", onPopState, true);
    win.addEventListener("beforeunload", onBeforeUnload);
    win.addEventListener("pageshow", onPageShow);
  };

  const detachListeners = () => {
    if (!listenersAttached) return;
    listenersAttached = false;
    win.removeEventListener("popstate", onPopState, true);
    win.removeEventListener("beforeunload", onBeforeUnload);
    win.removeEventListener("pageshow", onPageShow);
  };

  const register = (onClose: () => void): (() => void) => {
    ensureListeners();
    const layer: ModalHistoryLayer = {
      id: nextLayerId++,
      close: onClose,
    };
    activeStack.push(layer);
    scheduleSync();

    let unregistered = false;
    return () => {
      if (unregistered) return;
      unregistered = true;
      const idx = activeStack.findIndex((item) => item.id === layer.id);
      if (idx !== -1) {
        activeStack.splice(idx, 1);
        scheduleSync();
      }
    };
  };

  const dispose = () => {
    if (syncTimer !== null) {
      win.clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (pendingPopSafetyTimer !== null) {
      win.clearTimeout(pendingPopSafetyTimer);
      pendingPopSafetyTimer = null;
    }
    activeStack.length = 0;
    pushedDepth = 0;
    originRoute = "";
    detachListeners();
  };

  return {
    register,
    getActiveDepth: () => activeStack.length,
    getPushedDepth: () => pushedDepth,
    dispose,
  };
}

let singletonController: ModalHistoryController | null = null;

function getBrowserModalHistoryController(): ModalHistoryController | null {
  if (typeof window === "undefined") return null;
  if (!singletonController) {
    singletonController = createModalHistoryController(window);
    (window as unknown as Record<string, unknown>).__telioHasOpenModal = () =>
      singletonController ? singletonController.getActiveDepth() > 0 : false;
  }
  return singletonController;
}

/**
 * Zachytí prehliadačový / mobilný krok Späť počas otvoreného modálu a zavrie iba daný modál.
 */
export function useModalBackDismiss(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const controller = getBrowserModalHistoryController();
    if (!controller) return;

    return controller.register(() => {
      onCloseRef.current();
    });
  }, [isOpen]);
}
