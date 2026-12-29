// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { type EquipItem, equipTree } from "@astra-obi/shared/equip-tree";
import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { Tree } from "@astra-obi/client/tree";
import { equipUrl } from "./equip-url.ts";
import AssetPage from "./pages/asset-page.ts";
import EquipPage from "./pages/equip-page.ts";
import GroupPage from "./pages/group-page.ts";
import SystemPage from "./pages/system-page.ts";

//////////////////////////////////////////////////////////////////////////
// EquipApp
//////////////////////////////////////////////////////////////////////////

export default class EquipApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",            page: EquipPage },
      { path: "/{id}",        page: AssetPage },
      { path: "/system/{id}", page: SystemPage },
      { path: "/group/{id}",  page: GroupPage },
    ];
  }

  /**
   * Return the equipment tree, by system, each asset and group a
   * link to its page. The selected item is the one whose page is
   * shown: it follows the URL, however it changes. What is
   * expanded is kept for the browser tab's session, by project,
   * so it survives a switch to another app and back, or a
   * reload.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const items = equipTree(cx.proj(), (id) => equipUrl(cx, id));
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No equipment</p>`;
    }
    const key = `astra.equip.expanded.${cx.proj().meta.id}`;
    const tree = new Tree(items, {
      label: "Equipment",
      expanded: readIds(key),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
    });

    // select the item for the URL, now and on each change: a
    // link, Back or Forward; until the tree leaves the screen
    const byPath = new Map<string, string>();
    const index = (list: readonly EquipItem[]) => {
      for (const item of list) {
        // an asset in several systems is selected where it has
        // its own id
        if (item.href !== undefined && (item.asset === undefined || item.id === item.asset.id)) {
          byPath.set(item.href, item.id);
        }
        index(item.children);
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

/** Return the ids kept at `key`, or none if there are none. */
function readIds(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
