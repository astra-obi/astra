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

  /** The ext's app, if it has one. Override to add one. */
  app(): App | undefined {
    return undefined;
  }
}

/** An ext's app: its pages, under /app/{id}, and a tab in the shell. */
export interface App {
  /** The app's name, on its tab in the shell. */
  readonly label: string;

  /**
   * The page at `path`: the URL after /app/{id}, split on "/" ([] for the
   * app's home page). Undefined if the app has no such page.
   */
  page(path: string[]): Page | undefined;
}

/** A page of an app. */
export interface Page {
  /** The page's title, for the browser tab. */
  readonly title: string;

  /** The page's content. */
  readonly body: (Node | string)[];
}
