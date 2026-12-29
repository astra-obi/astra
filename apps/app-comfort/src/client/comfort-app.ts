// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { Tree, type TreeItem } from "@astra-obi/client/tree";
import { roomsOf } from "./comfort.ts";
import ComfortPage from "./pages/comfort-page.ts";
import SpacePage from "./pages/space-page.ts";
import { homeSpace, spaceIcon, type SpaceNode, spaceTree } from "./space-tree.ts";

//////////////////////////////////////////////////////////////////////////
// ComfortApp
//////////////////////////////////////////////////////////////////////////

/**
 * The Comfort app: how each room is for the people in it, now.
 * Its temperature against its setpoints, and its air, read live
 * from the equipment serving it. Each space has a page: a
 * room's shows how it is, a floor's the rooms on it. Its home is
 * the page of the space at the top of its sidebar, a tree of the
 * spaces holding rooms, if there is just one; else it shows
 * every room.
 */
export default class ComfortApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",     page: ComfortPage },
      { path: "/{id}", page: SpacePage },
    ];
  }

  /**
   * Return the tree of spaces holding rooms, each a link to its
   * page; the home space's is the home. The selected space is
   * the one whose page is shown: it follows the URL, however it
   * changes. What is expanded is
   * kept for the browser tab's session, by project; at first,
   * the top spaces are, so their floors show.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const proj = cx.proj();
    const rooms = roomsOf(proj);
    const home = homeSpace(proj, rooms);
    const item = (n: SpaceNode): TreeItem => ({
      id: n.space.id,
      label: n.space.name,
      href: n.space.id === home?.id ? cx.pageUrl() : cx.pageUrl(n.space.id),
      icon: spaceIcon(n.space),
      children: n.children.map(item),
    });
    const items = spaceTree(proj, rooms).map(item);
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No rooms</p>`;
    }
    const key = `astra.comfort.expanded.${proj.meta.id}`;
    const tree = new Tree(items, {
      label: "Spaces",
      expanded: readIds(key) ?? items.map((item) => item.id),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
    });

    // select the space for the URL, now and on each change: a
    // link, Back or Forward; until the tree leaves the screen
    const byPath = new Map<string, string>();
    const index = (list: readonly TreeItem[]) => {
      for (const item of list) {
        byPath.set(item.href!, item.id);
        index(item.children);
      }
    };
    index(items);
    if (home !== undefined) {
      byPath.set(cx.pageUrl(home.id), home.id);
    }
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
 * Return the ids kept at `key`, or `undefined` if none have
 * been kept.
 */
function readIds(key: string): string[] | undefined {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : undefined;
  } catch {
    return undefined;
  }
}
