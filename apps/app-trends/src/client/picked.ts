// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import { assetPoints } from "./point-tree.ts";

//////////////////////////////////////////////////////////////////////////
// Picked
//////////////////////////////////////////////////////////////////////////

/**
 * The points picked to chart, in the order they were picked:
 * the sidebar picks them, and the page charts them. At most
 * `MAX_POINTS` are picked at once.
 */
export class Picked {

  /**
   * Return the points picked in `proj`, the same each time for
   * the same project. They are kept for the browser tab's
   * session, by project; any that are no longer a point of an
   * asset in the project are dropped.
   */
  static of(proj: Proj): Picked {
    const key = `astra.trends.points.${proj.meta.id}`;
    if (shared?.key !== key) {
      const points = new Set(
        [...proj.assets()].flatMap((a) => assetPoints(proj, a).map((p) => p.id)));
      const ids = readIds(key).filter((id) => points.has(id));
      shared = {
        key,
        picked: new Picked(ids, (ids) => sessionStorage.setItem(key, JSON.stringify(ids))),
      };
    }
    return shared.picked;
  }

  /**
   * Make the list of points `ids`, the first `MAX_POINTS` of
   * them, calling `save` with them each time they change.
   */
  constructor(ids: readonly string[], save: (ids: readonly string[]) => void = () => {}) {
    this.#ids = [...new Set(ids)].slice(0, MAX_POINTS);
    this.#save = save;
  }

  /** Ids of the points picked, in the order they were picked. */
  get ids(): readonly string[] {
    return this.#ids;
  }

  /** Whether `MAX_POINTS` are picked, so no more can be. */
  get isFull(): boolean {
    return this.#ids.length >= MAX_POINTS;
  }

  /** Return true if point `id` is picked. */
  has(id: string): boolean {
    return this.#ids.includes(id);
  }

  /**
   * Pick point `id`, after the rest. Return false, picking
   * nothing, if it is already full; true otherwise.
   */
  add(id: string): boolean {
    if (this.has(id)) {
      return true;
    }
    if (this.isFull) {
      return false;
    }
    this.#set([...this.#ids, id]);
    return true;
  }

  /** Unpick point `id`, if it is picked. */
  remove(id: string): void {
    if (this.has(id)) {
      this.#set(this.#ids.filter((x) => x !== id));
    }
  }

  /** Unpick every point. */
  clear(): void {
    if (this.#ids.length > 0) {
      this.#set([]);
    }
  }

  /**
   * Call `fn` each time the points picked change, while `elem`
   * is on the screen: once it has left, `fn` is dropped.
   */
  watch(elem: { readonly isConnected: boolean }, fn: () => void): void {
    this.#watchers.push({ elem, fn });
  }

  /** Pick points `ids`, save them, and tell the watchers. */
  #set(ids: string[]): void {
    this.#ids = ids;
    this.#save(ids);
    this.#watchers = this.#watchers.filter((w) => w.elem.isConnected);
    for (const w of this.#watchers) w.fn();
  }

  /** Ids of the points picked, in order. */
  #ids: string[];

  /** Called with the ids each time they change. */
  readonly #save: (ids: readonly string[]) => void;

  /** Who to tell of each change, while their element shows. */
  #watchers: { elem: { readonly isConnected: boolean }; fn: () => void }[] = [];
}

/** Most points picked at once. */
export const MAX_POINTS = 50;

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** The points picked in the project last asked for, by key. */
let shared: { key: string; picked: Picked } | undefined;

/** Return the ids kept at `key`, or none if there are none. */
function readIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
