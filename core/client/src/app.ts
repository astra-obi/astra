// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppRoute } from "./app-route.ts";
import type { AppInfo } from "./app-info.ts";
import { pageUrl, serverUrl } from "./urls.ts";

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

  /** Constructor. */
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

//////////////////////////////////////////////////////////////////////////
// URL
//////////////////////////////////////////////////////////////////////////

  /**
   * Return the URL of this app's page at `path`, in the
   * current project: pageUrl("zones", "z.1") for the page of the
   * route "/zones/{id}", with id "z.1". Each segment is encoded.
   */
  pageUrl(...path: string[]): string {
    return pageUrl(this.info.id, ...path);
  }

  /**
   * Return the URL of this app's server route at `path`, in the
   * current project: serverUrl("/status") for the route "/status".
   */
  serverUrl(path: string): string {
    return serverUrl(this.info.id) + path;
  }
}
