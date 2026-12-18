// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import { equipTree } from "./equip-tree.ts";
import EquipPage from "./pages/equip-page.ts";
import { TreeView } from "./tree-view.ts";

//////////////////////////////////////////////////////////////////////////
// EquipApp
//////////////////////////////////////////////////////////////////////////

export default class EquipApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/", page: EquipPage },
    ];
  }

  /**
   * Return the equipment tree, by system. What is expanded is
   * kept for the browser tab's session, by project, so it
   * survives a switch to another app and back, or a reload.
   */
  override sidebar(cx: AppContext): HTMLElement {
    const items = equipTree(cx.proj(), cx.typeDefs());
    if (items.length === 0) {
      return html`<p class="sidebar-empty">No equipment</p>`;
    }
    const key = `astra.equip.expanded.${cx.proj().meta.id}`;
    const tree = new TreeView(items, {
      label: "Equipment",
      expanded: readIds(key),
      onExpand: (ids) => sessionStorage.setItem(key, JSON.stringify([...ids])),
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
