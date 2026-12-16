// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Comp: a part of the UI with a lifecycle (see spec/pages.md)
//
//   load()     reads what the comp shows
//   render()   its content, which fills its box
//   onShow()   the content is on the screen: start anything live
//   onHide()   the comp is leaving: stop it
//
// A comp adds another as a child with mount(), in render(), and
// puts the box mount() returns in its content. The child loads at
// once, showing "Loading..." in its box if slow, and then shows if
// its parent has. When a comp hides, its children hide first;
// when it renders again, the children of its last render hide.
//
// A child that fails shows an error in its box, and the rest of
// the page carries on. A comp at the root, an AppPage, has a host
// instead, the router, which shows the whole page's error.
//

import { type Child, el } from "./dom.ts";
import { HttpError } from "./fetch-json.ts";

/**
 * How long a child may load before its box shows "Loading...",
 * in ms: one quicker than this shows with no flash.
 */
const LOADING_DELAY = 200;

/** Base class for a part of the UI with a lifecycle. */
export abstract class Comp {

  /** Ctor. */
  constructor() {
    lives.set(this, {
      shown: false,
      hidden: false,
      rendered: false,
      timers: new Set(),
      children: new Set(),
    });
  }

  // lifecycle: overridden by the comp, called by Astra

  /**
   * Read what the comp shows, before render(). Throw, or reject,
   * if the comp fails.
   */
  async load(): Promise<void> {}

  /** Return the comp's content, which fills its box. */
  abstract render(): Child[];

  /**
   * Called once the content is on the screen: start anything
   * live here, such as with every().
   */
  onShow(): void {}

  /**
   * Called when the comp leaves the screen, always, whatever the
   * reason: stop anything onShow() started that every() does not
   * stop itself.
   */
  onHide(): void {}

  // for the comp to use

  /**
   * Run load() and render() again, and show the new content in
   * place of the old, which stays until the new is ready. Does
   * nothing before the comp has rendered, or once it has hidden.
   * If load() or render() fails, the comp shows its error.
   */
  async refresh(): Promise<void> {
    const life = lifeOf(this);
    if (!life.rendered || life.hidden) {
      return;
    }
    try {
      await this.load();
    } catch (err) {
      failComp(this, err);
      return;
    }
    if (!life.hidden) {
      renderComp(this);
    }
  }

  /**
   * Run `fn` every `ms` milliseconds, until the comp hides. A
   * failure is logged, and the timer goes on.
   */
  every(ms: number, fn: () => void | Promise<void>): void {
    const life = lifeOf(this);
    if (life.hidden) {
      return;
    }
    const timer = setInterval(() => {
      Promise.resolve().then(fn).catch((err) => {
        console.error("astra: comp timer failed", err);
      });
    }, ms);
    life.timers.add(timer);
  }

  /**
   * Add `child`, and return its box, for render() to put in the
   * content. The child loads now, and shows once it has, if this
   * comp has shown; it hides when this comp hides, or renders
   * again.
   */
  mount(child: Comp): HTMLElement {
    const life = lifeOf(this);
    const box = el("div", { class: "astra-comp" });
    const childLife = lifeOf(child);
    childLife.box = box;
    childLife.parent = this;
    life.children.add(child);
    if (life.hidden) {
      hideComp(child);
      return box;
    }
    void startChild(child);
    return box;
  }
}

//////////////////////////////////////////////////////////////////////////
// Astra's side: how comps are driven; not for exts
//////////////////////////////////////////////////////////////////////////

/** @nodoc Where a root comp, a page, shows: the router. */
export interface CompHost {
  /** Called after `comp` renders, before its content is shown. */
  rendered(comp: Comp): void;

  /** Show the error for `err`, which `comp` failed with. */
  fail(comp: Comp, err: unknown): void;
}

/** A comp's state in its lifecycle. */
interface Life {
  /** Whether onShow() has been called. */
  shown: boolean;

  /** Whether the comp has hidden: it never shows again. */
  hidden: boolean;

  /** Whether it has rendered into its box at least once. */
  rendered: boolean;

  /** The timers every() started, for hideComp to stop. */
  timers: Set<ReturnType<typeof setInterval>>;

  /** The children its last render mounted, and any since. */
  children: Set<Comp>;

  /** Its box, which render() fills: from mount, or the root's. */
  box?: HTMLElement;

  /** The comp that mounted it; undefined for a root. */
  parent?: Comp;

  /** A root's host. */
  host?: CompHost;
}

/**
 * Each comp's state, kept off the comp, so no subclass can reach
 * it.
 */
const lives = new WeakMap<Comp, Life>();

/** Return `comp`'s state. */
function lifeOf(comp: Comp): Life {
  const life = lives.get(comp);
  if (life === undefined) {
    throw new Error("astra: not a Comp");
  }
  return life;
}

/**
 * @nodoc
 * Make `comp` a root: it renders into `box`, which the host puts
 * on the screen, and `host` shows its failures.
 */
export function setRoot(comp: Comp, box: HTMLElement, host: CompHost): void {
  const life = lifeOf(comp);
  life.box = box;
  life.host = host;
}

/**
 * @nodoc
 * Render `comp` into its box, mounting its new children, and
 * hide the children of its last render; return whether it
 * rendered. If render() throws, the comp fails, and this returns
 * false.
 */
export function renderComp(comp: Comp): boolean {
  const life = lifeOf(comp);
  const old = life.children;
  life.children = new Set();
  let content: Child[];
  try {
    content = comp.render();
    life.host?.rendered(comp);
  } catch (err) {
    for (const child of life.children) {
      hideComp(child);
    }
    life.children = old;
    failComp(comp, err);
    return false;
  }
  for (const child of old) {
    hideComp(child);
  }
  life.box?.replaceChildren(...content.filter((c): c is Node | string => c !== undefined && c !== false));
  life.rendered = true;
  return true;
}

/**
 * @nodoc
 * Show `comp`, whose content is on the screen: call its
 * onShow(), then show each child that has rendered. If onShow()
 * throws, the comp fails.
 */
export function showComp(comp: Comp): void {
  const life = lifeOf(comp);
  if (life.hidden || life.shown) {
    return;
  }
  life.shown = true;
  try {
    comp.onShow();
  } catch (err) {
    failComp(comp, err);
    return;
  }
  for (const child of life.children) {
    if (lifeOf(child).rendered) {
      showComp(child);
    }
  }
}

/**
 * @nodoc
 * Hide `comp`: hide its children, stop its timers, and call its
 * onHide() if it was shown. A comp hides once; it may not have
 * shown. onHide() failing is logged: the comp hides anyway.
 */
export function hideComp(comp: Comp): void {
  const life = lifeOf(comp);
  if (life.hidden) {
    return;
  }
  life.hidden = true;
  for (const child of life.children) {
    hideComp(child);
  }
  for (const timer of life.timers) {
    clearInterval(timer);
  }
  life.timers.clear();
  if (life.shown) {
    try {
      comp.onHide();
    } catch (err) {
      console.error("astra: comp onHide failed", err);
    }
  }
}

/**
 * Load and render child `comp`, which mount() just added, then
 * show it if its parent has shown; if it fails, show its error
 * in its box.
 */
async function startChild(comp: Comp): Promise<void> {
  const life = lifeOf(comp);
  const timer = setTimeout(() => {
    if (!life.rendered && !life.hidden) {
      life.box?.replaceChildren(el("p", { class: "astra-loading" }, "Loading..."));
    }
  }, LOADING_DELAY);
  try {
    await comp.load();
  } catch (err) {
    if (!life.hidden) {
      failComp(comp, err);
    }
    return;
  } finally {
    clearTimeout(timer);
  }
  if (life.hidden || !renderComp(comp)) {
    return;
  }
  const parent = life.parent === undefined ? undefined : lifeOf(life.parent);
  if (parent?.shown) {
    showComp(comp);
  }
}

/**
 * Fail `comp` with `err`: hide it, and show the error: a root's
 * by its host; a child's in its box, so the page carries on.
 */
function failComp(comp: Comp, err: unknown): void {
  const life = lifeOf(comp);
  if (life.host !== undefined) {
    life.host.fail(comp, err);
    return;
  }
  if (!(err instanceof HttpError && err.status === 404)) {
    console.error("astra: comp failed", err);
  }
  hideComp(comp);
  life.box?.replaceChildren(el("div", { class: "astra-comp-error" },
    el("p", {}, "This part of the page could not load. Try reloading."),
    el("details", {},
      el("summary", {}, "Details"),
      el("pre", {}, err instanceof Error ? err.message : String(err)),
    ),
  ));
}
