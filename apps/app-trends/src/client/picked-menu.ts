// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import type { Picked } from "./picked.ts";
import { type AssetPoint, byAsset } from "./point-tree.ts";

//////////////////////////////////////////////////////////////////////////
// PickedMenu
//////////////////////////////////////////////////////////////////////////

/**
 * A button with the number of points picked, which opens a list
 * of them. Each point in the list has a button to remove it, and
 * below them is one to clear them all. The list stays open as
 * points are removed, until none are left.
 */
export class PickedMenu {

  /** Make the menu for `picked`, showing no points yet. */
  constructor(picked: Picked) {
    this.#picked = picked;
    placeUnder(this.#popup, this.#button, "right");
    this.#list.addEventListener("click", (e) => {
      const id = (e.target as Element).closest<HTMLElement>("[data-id]")?.dataset.id;
      if (id !== undefined) picked.remove(id);
    });
    this.#popup.querySelector(".picked-clear")!.addEventListener("click", () => picked.clear());
    this.elem = html`<div class="picked">${this.#button}${this.#popup}</div>`;
  }

  /** The menu's element: its button, and its popup. */
  readonly elem: HTMLElement;

  /** Show `points`, the points picked, given in any order. */
  show(points: readonly AssetPoint[]): void {
    const full = this.#picked.isFull;
    this.#count.textContent = `${points.length} ${points.length === 1 ? "point" : "points"}`;
    this.#button.classList.toggle("is-full", full);
    this.#button.title = full ? "Remove a point to add another" : "";
    if (points.length === 0 && this.#popup.matches(":popover-open")) {
      this.#popup.hidePopover();
    }

    // the button just clicked goes with its row, so focus moves
    // to the row that takes its place
    const at = [...this.#list.querySelectorAll("button")].findIndex((b) => b === document.activeElement);
    this.#list.replaceChildren(...points.toSorted(byAsset).map(({ point, asset }) => {
      const name = `${asset.name} · ${point.name}`;
      return html`
        <li>
          <span class="picked-name" title="${name}">${name}</span>
          <button type="button" data-id="${point.id}" title="Remove" aria-label="Remove ${name}">${icon("x")}</button>
        </li>`;
    }));
    if (at >= 0) {
      const buttons = this.#list.querySelectorAll("button");
      buttons[Math.min(at, buttons.length - 1)]?.focus();
    }
  }

  /** The points picked. */
  readonly #picked: Picked;

  /** The number of points, in the button. */
  readonly #count = html`<span></span>`;

  /** The button that opens the list. */
  readonly #button = html`
    <button type="button" class="picked-button" popovertarget="trends-picked">
      ${this.#count}${icon("chevron-down")}
    </button>`;

  /** The list of points. */
  readonly #list = html`<ul class="picked-list"></ul>`;

  /** The popup with the list. */
  readonly #popup = html`
    <div id="trends-picked" class="picked-popup" popover aria-label="Points charted">
      ${this.#list}
      <div class="picked-foot"><button type="button" class="picked-clear">Clear All</button></div>
    </div>`;
}
