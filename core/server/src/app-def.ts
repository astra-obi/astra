// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppServer } from "./app-server.ts";

//////////////////////////////////////////////////////////////////////////
// AppDef
//////////////////////////////////////////////////////////////////////////

/**
 * Represents an app loaded by the framework, including its
 * metadata, client resources, and server-side functionality.
 */
export class AppDef {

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
    appJs: string,
    appCss: readonly string[],
    makeServer: (app: AppDef) => AppServer,
  ) {
    this.id = id;
    this.name = name;
    this.version = version;
    this.dir = dir;
    this.appJs = appJs;
    this.appCss = appCss;
    this.server = makeServer(this);
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** Unique app identifier. May contain letters, digits, and dashes. */
  readonly id: string;

  /** App display name. */
  readonly name: string;

  /** App version. */
  readonly version: string;

  /** App directory containing `app.json`. */
  readonly dir: string;

  /**
   * Path of its app.json `app` module, relative to `dir`.
   */
  readonly appJs: string;

  /**
   * Paths of its app.json `app_css` stylesheets, relative to
   * `dir`, in load order.
   */
  readonly appCss: readonly string[];

  /**
   * Server-side app instance.
   * See {@link AppServer}.
   * */
  readonly server: AppServer;
}
