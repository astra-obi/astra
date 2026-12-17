// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppInfo } from "./app-info.ts";
import type { AppServerRoute } from "./app-server-route.ts";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// AppServer
//////////////////////////////////////////////////////////////////////////

/**
 * Base class for the server side of an app.
 */
export class AppServer {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /** Construct a new AppServer instance. */
  constructor(app: AppInfo, log: Log) {
    this.app = app;
    this.log = log;
  }

  /** This app's metadata, from its app.json. */
  readonly app: AppInfo;

  /** Log instance for this app. */
  readonly log: Log;

  /**
   * Server routes for this app.
   * See {@link AppServerRoute}.
   */
  routes(): AppServerRoute[] {
    return [];
  }

//////////////////////////////////////////////////////////////////////////
// Lifecycle
//////////////////////////////////////////////////////////////////////////

  /** Called by Astra at startup, before it serves any request. */
  async onStart(): Promise<void> {}

  /** Called by Astra at shutdown, after it stops serving requests. */
  async onStop(): Promise<void> {}
}
