// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtClient: the client side of an ext
//
// If an ext's ext.json names a "client_js" module, that module
// default-exports a subclass of ExtClient, overriding what it needs. The UI
// constructs it in the browser, before any of the ext's code runs.
//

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
   * Return the URL of this ext's app page at `path`, in the current project:
   * appUrl("zones", "z.1") for the page App.page gets ["zones", "z.1"].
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

/** An ext's app: its pages, under /proj/{id}/app/{ext id}, and a tab in the shell. */
export interface App {
  /** The app's name, on its tab in the shell. */
  readonly label: string;

  /**
   * Return the page at `path`: the URL after /proj/{id}/app/{ext id}, split
   * on "/" ([] for the app's home page); or undefined if there is no such
   * page, and Astra shows its Not found page. May return a Promise, for a
   * page that loads data first: Astra shows "Loading..." until it settles.
   * Throw, or reject, if the page fails: Astra shows its Error page, or Not
   * found for an HttpError 404 (see fetch-json.ts).
   */
  page(path: string[]): Page | undefined | Promise<Page | undefined>;
}

/** A page of an app. */
export interface Page {
  /** The page's title, for the browser tab. */
  readonly title: string;

  /** The page's content. */
  readonly body: (Node | string)[];
}
