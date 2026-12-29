// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { Tree } from "@astra-obi/client/tree";
import { Picked } from "./picked.ts";
import { itemPoints, pointTree } from "./point-tree.ts";
import TrendsPage from "./pages/trends-page.ts";

//////////////////////////////////////////////////////////////////////////
// TrendsApp
//////////////////////////////////////////////////////////////////////////

/**
 * The Trends app: charts of the trends of any points in the
 * project. Its sidebar picks the points, under their equipment;
 * its one page charts them.
 */
export default class TrendsApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/", page: TrendsPage },
    ];
  }

  /**
   * Return the tree of equipment, by system, each asset with its
   * points, each point with a checkbox to chart it, as
   * `pointTree` has it. A point checked is picked, and the page
   * charts it; checked points follow the page too, as it clears
   * them. A point that is in the tree twice is checked in both.
   * Past the most points picked at once, a point won't check.
   * What is expanded is kept for the browser tab's session, by
   * project.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const proj = cx.proj();
    const items = pointTree(proj);
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No equipment</p>`;
    }
    const points = itemPoints(items);
    const picked = Picked.of(proj);
    const key = `astra.trends.expanded.${proj.meta.id}`;
    const tree = new Tree(items, {
      label: "Points",
      expanded: readIds(key),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
      checked: [...points].filter(([, point]) => picked.has(point)).map(([id]) => id),
      onCheck: (item, checked) => {
        const point = points.get(item.id)!;
        if (checked) {
          return picked.add(point);
        }
        picked.remove(point);
      },
    });

    // check what is picked, as the page or another item for the
    // same point changes it
    picked.watch(tree.elem, () => {
      for (const [id, point] of points) {
        if (tree.isChecked(id) !== picked.has(point)) tree.check(id, picked.has(point));
      }
    });
    return tree.elem;
  }
}

/** Return the ids kept at `key`, or none if there are none. */
function readIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
