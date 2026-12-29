// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "./app-context.ts";
import type { AppRoute } from "./app-route.ts";
import type { AppInfo } from "./app-info.ts";

//////////////////////////////////////////////////////////////////////////
// App
//////////////////////////////////////////////////////////////////////////

/**
 * Base class for the client side of an app.
 */
export class App {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /** @nodoc Framework use only. */
  constructor(info: AppInfo) {
    this.info = info;
  }

  /** This app's metadata, from its app.json. */
  readonly info: AppInfo;

//////////////////////////////////////////////////////////////////////////
// Lifecycle
//////////////////////////////////////////////////////////////////////////

  /** Called by the UI once it boots, before it shows anything from this app. */
  async onStart(): Promise<void> {}

  /**
   * Client routes for this app: the pages it shows, under a
   * tab named by its app.json `name`. None by default, so the
   * app has no tab.
   *
   * See {@link AppRoute}.
   */
  routes(): AppRoute[] {
    return [];
  }

  /**
   * Return this app's sidebar, or `null` for none.
   */
  sidebar(cx: AppContext): HTMLElement | null {
    return null;
  }
}
