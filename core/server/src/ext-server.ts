// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Ext } from "./ext.ts";
import type { ExtServerRoute } from "./ext-server-route.ts";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// ExtServer
//////////////////////////////////////////////////////////////////////////

/**
 * Base class for the server side of an ext.
 */
export class ExtServer {

//////////////////////////////////////////////////////////////////////////
// Construction
//////////////////////////////////////////////////////////////////////////

  /** Construct a new ExtServer instance. */
  constructor(ext: Ext, log: Log) {
    this.ext = ext;
    this.log = log;
  }

  /** Parent extension instance. */
  readonly ext: Ext;

  /** Log instance for this extension. */
  readonly log: Log;

  /**
   * Server routes for this extension.
   * See {@link ExtServerRoute}.
   */
  routes(): ExtServerRoute[] {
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
