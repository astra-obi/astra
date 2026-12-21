// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { Tree, type TreeItem } from "@astra-obi/client/tree";
import { type MeterNode, meterIcon, meterTree } from "./energy.ts";
import EnergyPage from "./pages/energy-page.ts";
import MeterPage from "./pages/meter-page.ts";

//////////////////////////////////////////////////////////////////////////
// EnergyApp
//////////////////////////////////////////////////////////////////////////

/**
 * The Energy app: the project's meters, and what they use. Its
 * home shows every meter, each submeter under the meter feeding
 * it; each meter has a page. Its sidebar is the same tree of
 * meters.
 */
export default class EnergyApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",     page: EnergyPage },
      { path: "/{id}", page: MeterPage },
    ];
  }

  /**
   * Return the tree of meters, each a link to its page. The
   * selected meter is the one whose page is shown: it follows
   * the URL, however it changes. What is expanded is kept for
   * the browser tab's session, by project; at first, the main
   * meters are, so their submeters show.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const nodes = meterTree(cx.proj());
    const item = (n: MeterNode): TreeItem => ({
      id: n.asset.id,
      label: n.asset.name,
      href: cx.pageUrl(n.asset.id),
      icon: meterIcon(n.asset.type),
      children: n.children.map(item),
    });
    const items = nodes.map(item);
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No meters</p>`;
    }
    const key = `astra.energy.expanded.${cx.proj().meta.id}`;
    const tree = new Tree(items, {
      label: "Meters",
      expanded: readIds(key) ?? items.map((i) => i.id),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
    });

    // select the meter for the URL, now and on each change: a
    // link, Back or Forward; until the tree leaves the screen
    const byPath = new Map<string, string>();
    const index = (list: readonly TreeItem[]) => {
      for (const i of list) {
        if (i.href !== undefined) {
          byPath.set(i.href, i.id);
        }
        index(i.children);
      }
    };
    index(items);
    const sync = () => {
      if (tree.elem.isConnected) {
        tree.select(byPath.get(location.pathname));
      } else {
        navigation.removeEventListener("currententrychange", sync);
      }
    };
    tree.select(byPath.get(location.pathname));
    navigation.addEventListener("currententrychange", sync);
    return tree.elem;
  }
}

/**
 * Return the ids kept at `key`; `undefined` if none are kept, or
 * they can't be read.
 */
function readIds(key: string): string[] | undefined {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : undefined;
  } catch {
    return undefined;
  }
}
