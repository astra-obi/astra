// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtClient: the client side of an ext
//
// If an ext's ext.json names a "client_js" module, that module
// default-exports a subclass of ExtClient, overriding what it needs. The UI
// constructs it in the browser, before any of the ext's code runs.
//

import type { AppRoute } from "./app-route.ts";
import type { ExtInfo } from "./ext-info.ts";
import { appUrl, projActionUrl, projDataUrl } from "./urls.ts";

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
   * Return the URL of this ext's GET route at `path`, in the current
   * project: dataUrl("/status") for the ExtServer route "/status".
   */
  dataUrl(path: string): string {
    return projDataUrl("ext", this.ext.id) + path;
  }

  /**
   * Return the URL of this ext's POST route at `path`, in the current
   * project: actionUrl("/ack") for the ExtServer route "/ack".
   */
  actionUrl(path: string): string {
    return projActionUrl("ext", this.ext.id) + path;
  }
}

/**
 * An ext's app: a tab in the shell, and its pages, under
 * /proj/{proj}/app/{ext id}.
 */
export interface App {
  /** The app's name, on its tab in the shell. */
  readonly label: string;

  /**
   * The app's routes. The router matches the URL after
   * /proj/{proj}/app/{ext id} against each one's path, in order,
   * and shows the page of the first that matches; if none does,
   * Astra shows its Not found page.
   */
  readonly routes: readonly AppRoute[];
}

/** A page: its title and content. */
export interface Page {
  /** The page's title, for the browser tab. */
  readonly title: string;

  /** The page's content. */
  readonly body: (Node | string)[];
}
