// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// SamplesPage: the error page samples, a link to each
//

import type { Proj } from "@astra-obi/shared/proj";
import { Page } from "@astra-obi/client/page";
import { type Child, el } from "@astra-obi/client/dom";
import type { App } from "@astra-obi/client/app";
import type HelloApp from "../hello-app.ts";
import { loadData } from "../hello-app.ts";
import { breadcrumb, fields } from "../ui.ts";

export default class SamplesPage extends Page<HelloApp> {
  /** The project, for the breadcrumb. */
  #proj!: Proj;

  override async load(): Promise<void> {
    this.#proj = (await loadData(this.cx)).proj;
  }

  title(): string {
    return "Error pages";
  }

  render(): Child[] {
    return [
      breadcrumb(this.app, this.#proj, "Error pages"),
      el("h1", {}, "Error pages"),
      el("p", { class: "none" }, "How a page that is not found, or fails, is shown."),
      fields(errorSamples(this.app).map(([label, href, what]): [string, Node] => [label, el("a", { href }, what)])),
    ];
  }
}

/**
 * Return the error page samples: each one's label, URL, and what
 * it does.
 */
export function errorSamples(app: App): [string, string, string][] {
  const url = (...path: string[]) => app.pageUrl(...path);
  return [
    ["Not found",              url("samples", "not-found"),    "a page that is not there"],
    ["Not found, from server", "/hello-sample-not-found",       "a full page load of a URL with no route"],
    ["Server error",           url("samples", "server-error"), "a fetch the server fails with a 500"],
    ["Client error",           url("samples", "client-error"), "a page that throws in the browser"],
  ];
}
