// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtClient: the client side of an ext
//
// If an ext's ext.json names a "client" module, that module default-exports
// a subclass of ExtClient, overriding what it needs. The UI constructs it in
// the browser, before any of the ext's code runs.
//

/** An ext as the client knows it: its id and name, from the server. */
export interface ExtInfo {
  /** The ext's id, from ext.json. */
  readonly id: string;

  /** The ext's display name, from ext.json. */
  readonly name: string;
}

/** Base class for the client side of an ext. */
export class ExtClient {
  /** The ext this is the client side of. */
  readonly ext: ExtInfo;

  /** Ctor. */
  constructor(ext: ExtInfo) {
    this.ext = ext;
  }

  /** Called by the UI once it boots, before it shows anything from this ext. */
  async onStart(): Promise<void> {}
}
