// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { ExtServer } from "./ext-server.ts";

//////////////////////////////////////////////////////////////////////////
// Ext
//////////////////////////////////////////////////////////////////////////

/**
 * Represents an extension loaded by the framework, including its
 * metadata, client resources, and server-side functionality.
 */
export class Ext {

//////////////////////////////////////////////////////////////////////////
// Constructor
//////////////////////////////////////////////////////////////////////////

  /**
   * @nodoc Framework use only.
   */
  constructor(
    id: string,
    name: string,
    version: string,
    dir: string,
    clientJs: string | undefined,
    clientCss: readonly string[],
    makeServer: (ext: Ext) => ExtServer,
  ) {
    this.id = id;
    this.name = name;
    this.version = version;
    this.dir = dir;
    this.clientJs = clientJs;
    this.clientCss = clientCss;
    this.server = makeServer(this);
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** Unique extension identifier. May contain letters, digits, and dashes. */
  readonly id: string;

  /** Extension display name. */
  readonly name: string;

  /** Extension version. */
  readonly version: string;

  /** Extension directory containing `ext.json`. */
  readonly dir: string;

  /** Client module path relative to `dir`, or `undefined` if none. */
  readonly clientJs: string | undefined;

  /** Client stylesheet paths relative to `dir`, in load order. */
  readonly clientCss: readonly string[];

  /**
   * Server-side extension instance.
   * See {@link ExtServer}.
   * */
  readonly server: ExtServer;
}
