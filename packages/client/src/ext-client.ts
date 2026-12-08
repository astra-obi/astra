// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtClient: the client side of an ext
//
// If an ext's ext.json names a "client" module, that module default-exports
// a subclass of ExtClient, overriding what it needs. The UI constructs it in
// the browser, before any of the ext's code runs.
//

import type { ExtInfo } from "./client-context.ts";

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
}
