// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Hello app, client side: an app that browses the project, bare
// bones
//
//   (app home)         the project, with a link to each list,
//                      and to the error page samples
//   samples            the error page samples, a link to each
//   samples/{name}     one sample, showing Astra's Not found or
//                      Error page
//   {kind}             a list: zones, spaces, assets, or sources
//   {kind}/{id}        one entity, with links to the ones it
//                      names, and its props (spaces and assets);
//                      a source's points, with values, live
//
// Each is under the app's URL, /proj/{proj}/app/hello. They are
// the routes routes() returns, matched in order, so "samples"
// comes before "{kind}"; each names its page, a Page in a file of
// its own in pages/ (see spec/routes.md). Every page extends
// Page<HelloApp>, so its `app` is a HelloApp.
//
// The pages share the data, which HelloApp reads once: see
// data().
//
// Its styles are in app-hello.css, next to this file, named in
// app.json's app_css. Astra shows each page inside
// <div class="app-hello">, and every rule in the CSS is inside
// @scope (.app-hello), so they style hello's pages and nothing
// else.
//

import { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import { App } from "@astra-obi/client/app";
import type { AppRoute } from "@astra-obi/client/app-route";
import { fetchJson } from "@astra-obi/client/fetch-json";
import { projDataUrl } from "@astra-obi/client/urls";
import EntityPage from "./pages/entity-page.ts";
import ListPage from "./pages/list-page.ts";
import ProjPage from "./pages/proj-page.ts";
import SamplePage from "./pages/sample-page.ts";
import SamplesPage from "./pages/samples-page.ts";

/**
 * What hello's pages show: the project, and the type defs to
 * read it by.
 */
export interface Data {
  /** The project. */
  readonly proj: Proj;

  /** The type defs: the names of entities' types and props. */
  readonly typeDefs: TypeDefs;
}

export default class HelloApp extends App {
  /**
   * The data, read on first use; cleared on a failure, so the
   * next page tries again.
   */
  #data: Promise<Data> | undefined;

  override routes(): AppRoute[] {
    return [
      { path: "/",               page: ProjPage    },
      { path: "/samples",        page: SamplesPage },
      { path: "/samples/{name}", page: SamplePage  },
      { path: "/{kind}",         page: ListPage    },
      { path: "/{kind}/{id}",    page: EntityPage  },
    ];
  }

  /**
   * Return the data, reading it from the server the first time,
   * for every page to share.
   */
  data(): Promise<Data> {
    if (this.#data === undefined) {
      this.#data = readData();
      this.#data.catch(() => { this.#data = undefined; });
    }
    return this.#data;
  }
}

/** Return the data, read from the server. */
async function readData(): Promise<Data> {
  const [proj, typeDefs] = await Promise.all([readProj(), fetchJson<TypeDefs>("/data/type-defs")]);
  return { proj, typeDefs };
}

/** Return the project, a Proj made from the server's JSON. */
async function readProj(): Promise<Proj> {
  return new Proj(await fetchJson(projDataUrl()));
}
