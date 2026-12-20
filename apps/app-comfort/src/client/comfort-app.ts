// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import ComfortPage from "./pages/comfort-page.ts";
import SpacePage from "./pages/space-page.ts";

//////////////////////////////////////////////////////////////////////////
// ComfortApp
//////////////////////////////////////////////////////////////////////////

/**
 * The Comfort app: how each room is for the people in it, now.
 * Its temperature against its setpoints, and its air, read live
 * from the equipment serving it. Its home shows every room; each
 * space has a page: a room's shows how it is, a floor's the
 * rooms on it.
 */
export default class ComfortApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",     page: ComfortPage },
      { path: "/{id}", page: SpacePage },
    ];
  }
}
