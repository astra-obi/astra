// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { html, type HtmlValue } from "@astra-obi/client/dom";
import type { AppContext } from "@astra-obi/client/app-context";
import { breadcrumb, fields } from "../ui.ts";

//////////////////////////////////////////////////////////////////////////
// SamplesPage
//////////////////////////////////////////////////////////////////////////

/** The error page samples, a link to each. */
export default class SamplesPage extends Page {

  override async load(): Promise<void> {
    this.setTitle("Error pages");
  }

  render(): HTMLElement {
    const samples = errorSamples(this.cx).map(([label, href, what]): [string, HtmlValue] =>
      [label, html`<a href="${href}">${what}</a>`]);

    return html`
      <div>
        ${breadcrumb(this.cx, this.cx.proj(), "Error pages")}
        <h1>Error pages</h1>
        <p class="none">How a page that is not found, or fails, is shown.</p>
        ${fields(samples)}
      </div>`;
  }
}

/**
 * Return the error page samples: each one's label, URL, and what
 * it does.
 */
export function errorSamples(cx: AppContext): [string, string, string][] {
  const url = (...path: string[]) => cx.pageUrl(...path);
  return [
    ["Not found",              url("samples", "not-found"),    "a page that is not there"],
    ["Not found, from server", "/hello-sample-not-found",       "a full page load of a URL with no route"],
    ["Server error",           url("samples", "server-error"), "a fetch the server fails with a 500"],
    ["Client error",           url("samples", "client-error"), "a page that throws in the browser"],
  ];
}
