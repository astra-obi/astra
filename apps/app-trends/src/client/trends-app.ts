// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { Tree, type TreeItem } from "@astra-obi/client/tree";
import { equipIcon } from "./equip-icon.ts";
import { Picked } from "./picked.ts";
import { type PointNode, pointTree } from "./point-tree.ts";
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
   * points, each point with a checkbox to chart it; each asset
   * and type with the icon of the type (equipIcon). A point
   * checked is picked, and the page charts it; checked points
   * follow the page too, as it clears them. Past the most points
   * picked at once, a point won't check. What is expanded is
   * kept for the browser tab's session, by project.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const proj = cx.proj();
    const item = (n: PointNode): TreeItem => ({
      id: n.id,
      label: n.label,
      group: n.kind === "type",
      checkable: n.kind === "point",
      icon: n.kind === "point" ? undefined : equipIcon(n.type),
      children: n.children.map(item),
    });
    const items = pointTree(proj, cx.typeDefs()).map(item);
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No equipment</p>`;
    }
    const picked = Picked.of(proj);
    const key = `astra.trends.expanded.${proj.meta.id}`;
    const tree = new Tree(items, {
      label: "Points",
      expanded: readIds(key),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
      checked: picked.ids,
      onCheck: (item, checked) => {
        if (checked) {
          return picked.add(item.id);
        }
        picked.remove(item.id);
      },
    });

    // check what is picked, as the page changes it
    let shown = new Set(picked.ids);
    picked.watch(tree.elem, () => {
      const now = new Set(picked.ids);
      for (const id of shown.union(now)) {
        tree.check(id, now.has(id));
      }
      shown = now;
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
