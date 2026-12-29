// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { Tree } from "@astra-obi/client/tree";
import { Picked } from "./picked.ts";
import { searchPoints } from "./point-search.ts";
import { itemPoints, type PointItem, pointTree } from "./point-tree.ts";

//////////////////////////////////////////////////////////////////////////
// PointPicker
//////////////////////////////////////////////////////////////////////////

/**
 * The app's sidebar, which picks the points to chart: a tree of
 * the project's equipment and points, with a search above it.
 *
 * Checking a point picks it, and the page charts it. The checks
 * also follow the page, as it removes points. A point that is in
 * the tree twice is checked in both places. Once as many points
 * are picked as can be, no more will check.
 *
 * While there is a search, a tree of what matches takes the
 * place of the whole tree, which comes back as it was when the
 * search is cleared. What is expanded in the whole tree is kept
 * for the browser tab's session, by project.
 */
export class PointPicker {

  /** Make the picker for the points of `proj`. */
  constructor(proj: Proj) {
    this.#picked = Picked.of(proj);
    this.#items = pointTree(proj);
    if (this.#items.length === 0) {
      this.elem = html`<p class="sidebar-empty">No equipment</p>`;
      return;
    }

    const key = `astra.trends.expanded.${proj.meta.id}`;
    this.#all = this.#tree(this.#items, readIds(key),
      (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])));
    this.#shown = this.#all;
    this.#trees.append(this.#all.tree.elem);
    this.#input.addEventListener("input", () => this.#search());
    this.#input.addEventListener("keydown", (e) => this.#onKeyDown(e));
    this.elem = html`
      <div class="picker">
        <div class="picker-search">${icon("search")}${this.#input}</div>
        ${this.#note}
        ${this.#trees}
      </div>`;

    // check what is picked, as the page or another item for the
    // same point changes it
    this.#picked.watch(this.elem, () => this.#sync());
  }

  /** The picker's element. */
  readonly elem: HTMLElement;

  /** Show what matches the search, or all if it is empty. */
  #search(): void {
    const query = this.#input.value.trim();
    if (query === "") {
      this.#shown = this.#all;
      this.#note.textContent = "";
    } else {
      const { items, expanded, more } = searchPoints(this.#items, query, MAX_MATCHES);
      this.#shown = items.length === 0 ? undefined : this.#tree(items, expanded);
      this.#note.textContent = items.length === 0 ? "No matches"
        : more ? `First ${MAX_MATCHES} matches. Type more to narrow them.` : "";
    }
    this.#sync();
    this.#trees.replaceChildren(...this.#shown === undefined ? [] : [this.#shown.tree.elem]);
  }

  /** Clear the search on Escape; move to the tree on Down. */
  #onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Escape" && this.#input.value !== "") {
      this.#input.value = "";
      this.#search();
      e.preventDefault();
    } else if (e.key === "ArrowDown") {
      this.#shown?.tree.elem.querySelector<HTMLElement>("[tabindex='0']")?.focus();
      e.preventDefault();
    }
  }

  /** Return a tree of `items`, with `expanded` open. */
  #tree(items: readonly PointItem[], expanded: readonly string[],
    onExpand?: (ids: ReadonlySet<string>) => void): PickerTree {
    const points = itemPoints(items);
    const tree = new Tree(items, {
      label: "Points",
      expanded,
      onExpand,
      checked: [...points].filter(([, point]) => this.#picked.has(point)).map(([id]) => id),
      onCheck: (item, checked) => {
        const point = points.get(item.id)!;
        if (checked) {
          return this.#picked.add(point);
        }
        this.#picked.remove(point);
      },
    });
    return { tree, points };
  }

  /** Check just the points picked, in the tree shown. */
  #sync(): void {
    if (this.#shown === undefined) {
      return;
    }
    const { tree, points } = this.#shown;
    for (const [id, point] of points) {
      if (tree.isChecked(id) !== this.#picked.has(point)) tree.check(id, this.#picked.has(point));
    }
  }

  /** The points picked. */
  readonly #picked: Picked;

  /** Every item of the project's tree. */
  readonly #items: PointItem[];

  /** The whole tree; undefined if there is no equipment. */
  readonly #all: PickerTree | undefined;

  /** The tree shown; undefined if nothing matches the search. */
  #shown: PickerTree | undefined;

  /** The search field. */
  readonly #input = html`
    <input type="search" placeholder="Search points" aria-label="Search points and equipment"
      autocomplete="off" spellcheck="false">` as HTMLInputElement;

  /** Says when nothing matches, or too much does. */
  readonly #note = html`<p class="picker-note" role="status"></p>`;

  /** Holds the tree shown. */
  readonly #trees = html`<div></div>`;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** A tree, with the points it has. */
interface PickerTree {
  /** The tree. */
  tree: Tree;

  /** Id of the point of each item for one, by the item's id. */
  points: Map<string, string>;
}

/** Most matches a search shows. */
const MAX_MATCHES = 200;

/** Return the ids kept at `key`, or none if there are none. */
function readIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
