// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtServer: the server side of an Ext
//
// If an ext's ext.json names a "server_js" module, that module
// default-exports a subclass of ExtServer, overriding what it needs; otherwise
// Astra uses a plain ExtServer. Astra constructs it before any of the ext's
// code runs.
//

import type { Ext } from "./ext.ts";
import type { HttpRoute } from "./http-route.ts";
import type { ServerContext } from "./server-context.ts";

/** Base class for the server side of an ext. */
export class ExtServer {

  /** Parent extension instance. */
  readonly ext: Ext;

  /** Server context. */
  readonly cx: ServerContext;

  /** Ctor. */
  constructor(ext: Ext, cx: ServerContext) {
    this.ext = ext;
    this.cx = cx;
  }

  /**
   * The ext's routes, with paths relative to the ext: a GET route is served
   * under /data/proj/{proj}/ext/{id}, a POST route under
   * /action/proj/{proj}/ext/{id}. So GET "/status" answers
   * /data/proj/{proj}/ext/{id}/status; the client's ExtClient.dataUrl
   * ("/status") builds that URL. Override to add routes.
   */
  routes(): HttpRoute[] {
    return [];
  }

  /** Called by Astra at startup, before it serves any request. */
  async onStart(): Promise<void> {}

  /** Called by Astra at shutdown, after it stops serving requests. */
  async onStop(): Promise<void> {}
}
