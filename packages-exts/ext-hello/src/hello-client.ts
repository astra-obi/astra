// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Hello ext, client side: an app with two pages, linked to each other
//

import { el } from "@astra-obi/client/dom";
import { type App, ExtClient } from "@astra-obi/client/ext-client";

export default class HelloClient extends ExtClient {
  app(): App {
    return {
      label: "Hello",

      page(path) {
        // /app/hello
        if (path.length === 0) {
          return {
            title: "Hello",
            body: [
              el("p", {}, "Hello from ext-hello."),
              el("p", {}, el("a", { href: "/app/hello/about" }, "About this ext")),
            ],
          };
        }

        // /app/hello/about
        if (path.length === 1 && path[0] === "about") {
          return {
            title: "About",
            body: [
              el("p", {}, "An example ext: an app with two pages, linked to each other."),
              el("p", {}, el("a", { href: "/app/hello" }, "Back to Hello")),
            ],
          };
        }

        return undefined;
      },
    };
  }
}
