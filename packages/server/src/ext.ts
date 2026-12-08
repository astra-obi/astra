// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Ext: Astra extension
//

import type { ExtServer } from "./ext-server.ts";

export class Ext {
  /** The unique extension id: lowercase letters, digits, and dashes; its folder is ext-{id}. */
  readonly id: string;

  /** The extension display name. */
  readonly name: string;

  /** The ext's version, from ext.json. */
  readonly version: string;

  /** The ext's folder: where its ext.json is. */
  readonly dir: string;

  /** The ext's client module, relative to `dir`, or `null` for none. */
  readonly client: string | undefined;

  /** The ext's server side: its ExtServer subclass, or a plain ExtServer. */
  readonly server: ExtServer;

  /** Ctor; `makeServer` builds the server side, given this ext. */
  constructor(
    id: string,
    name: string,
    version: string,
    dir: string,
    client: string | undefined,
    makeServer: (ext: Ext) => ExtServer,
  ) {
    this.id = id;
    this.name = name;
    this.version = version;
    this.dir = dir;
    this.client = client;
    this.server = makeServer(this);
  }
}
