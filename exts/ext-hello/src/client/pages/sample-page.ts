// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// SamplePage: an error page sample, samples/{name}; each fails
// in load(), so it never renders, and Astra shows one of its
// error pages instead
//
//   not-found      no such page: notFound(), so Not found
//   server-error   the server fails a fetch with a 500, so
//                  fetchJson rejects with an HttpError: Error
//   client-error   the page throws in the browser: Error
//
// Any other name is not found.
//

import { AppPage } from "@astra-obi/client/app-page";
import type { Child } from "@astra-obi/client/dom";
import { fetchJson } from "@astra-obi/client/fetch-json";
import type HelloClient from "../hello-client.ts";

export default class SamplePage extends AppPage<HelloClient> {
  override async load(): Promise<void> {
    switch (this.args.name) {
      case "server-error":
        await fetchJson(this.client.dataUrl("/fail"));
        break;
      case "client-error":
        throw new Error("hello: a sample client error");
    }
    this.notFound();
  }

  title(): string {
    return "Error sample";
  }

  render(): Child[] {
    return [];
  }
}
