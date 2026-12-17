// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { Page } from "@astra-obi/client/page";
import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// SamplePage
//////////////////////////////////////////////////////////////////////////

/**
 * An error page sample, samples/{name}. Each fails in load(),
 * so it never renders, and Astra shows one of its error pages
 * instead:
 *
 *     not-found      no such page: notFound(), so Not found
 *     server-error   the server fails a fetch with a 500, so
 *                    cx.fetchJson rejects with an HttpError:
 *                    Error
 *     client-error   the page throws in the browser: Error
 *
 * Any other name is not found.
 */
export default class SamplePage extends Page {

  override async load(): Promise<void> {
    switch (this.args.name) {
      case "server-error":
        await this.cx.fetchJson("/fail");
        break;
      case "client-error":
        throw new Error("hello: a sample client error");
    }
    this.notFound();
  }

  render(): HTMLElement {
    return html`<div></div>`;
  }
}
