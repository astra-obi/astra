// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// ExtClient: the client side of an ext
//
// If an ext's ext.json names a "client_js" module, that module
// default-exports a subclass of ExtClient, overriding what it needs. The UI
// constructs it in the browser, before any of the ext's code runs.
//

import type { App } from "./app.ts";
import type { ExtInfo } from "./ext-info.ts";
import { appUrl, extUrl } from "./urls.ts";

/** Base class for the client side of an ext. */
export class ExtClient {

  /** Parent extension metadata. */
  readonly ext: ExtInfo;

  /** Ctor. */
  constructor(ext: ExtInfo) {
    this.ext = ext;
  }

  /** Called by the UI once it boots, before it shows anything from this ext. */
  async onStart(): Promise<void> {}

  /** The ext's app, if it has one. Override to add one. */
  app(): App | undefined {
    return undefined;
  }

  /**
   * Return the URL of this ext's app page at `path`, in the
   * current project: appUrl("zones", "z.1") for the page of the
   * route "/zones/{id}", with id "z.1". Each segment is encoded.
   */
  appUrl(...path: string[]): string {
    return appUrl(this.ext.id, ...path);
  }

  /**
   * Return the URL of this ext's server route at `path`, in the
   * current project: extUrl("/status") for the route "/status".
   */
  extUrl(path: string): string {
    return extUrl(this.ext.id) + path;
  }
}
