// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// App: an ext's app: a tab in the shell, and its pages, under
// /proj/{proj}/app/{ext id} (see spec/routes.md)
//
// An ext's client returns its App from ExtClient.app().
//

import type { AppRoute } from "./app-route.ts";

/** What an App is made from. */
export interface AppOptions {
  /** The app's name, on its tab in the shell. */
  readonly label: string;

  /** The app's routes, in the order the router tries them. */
  readonly routes: readonly AppRoute[];
}˝

/**
 * An ext's app: a tab in the shell, and its pages, under
 * /proj/{proj}/app/{ext id}.
 */
export class App {

  /** The app's name, on its tab in the shell. */
  readonly label: string;

  /**
   * The app's routes. The router matches the URL after
   * /proj/{proj}/app/{ext id} against each one's path, in order,
   * and shows the page of the first that matches; if none does,
   * Astra shows its Not found page.
   */
  readonly routes: readonly AppRoute[];

  /** Ctor. */
  constructor(opts: AppOptions) {
    this.label = opts.label;
    this.routes = opts.routes;
  }
}
