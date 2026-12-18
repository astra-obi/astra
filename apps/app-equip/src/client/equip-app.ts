// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { html } from "@astra-obi/client/dom";
import EquipPage from "./pages/equip-page.ts";

//////////////////////////////////////////////////////////////////////////
// EquipApp
//////////////////////////////////////////////////////////////////////////

export default class EquipApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/", page: EquipPage },
    ];
  }

  /** Return the placeholder for the equipment tree. */
  override sidebar(cx: AppContext): HTMLElement {
    return html`
      <nav aria-label="Equipment">
        <a href="${cx.pageUrl()}">All equipment</a>
      </nav>`;
  }
}
