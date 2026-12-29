// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppContext } from "@astra-obi/client/app-context";
import type { AppRoute } from "@astra-obi/client/app-route";
import { PointPicker } from "./point-picker.ts";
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

  /** Return the tree that picks points, with its search. */
  override sidebar(cx: AppContext): HTMLElement {
    return new PointPicker(cx.proj()).elem;
  }
}
