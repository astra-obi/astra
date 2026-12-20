// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import FindingPage from "./pages/finding-page.ts";
import FindingsPage from "./pages/findings-page.ts";

//////////////////////////////////////////////////////////////////////////
// FindingsApp
//////////////////////////////////////////////////////////////////////////

/**
 * The Findings app: what inspectors found worth fixing, month
 * by month, and what it cost. Novant keeps the findings; the
 * app only shows them. It has no sidebar: its home lists them,
 * costliest first, and each has a page.
 */
export default class FindingsApp extends App {
  override routes(): AppRoute[] {
    return [
      { path: "/",     page: FindingsPage },
      { path: "/{id}", page: FindingPage },
    ];
  }
}
