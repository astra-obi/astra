// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra root mod:
//
//   static   GET /static/{path}   Static assets
//   pages    GET /{page}          HTML pages
//   data     GET /data/{name}     JSON data
//   actions  POST /action/{name}  User actions
//

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Dx } from "./dx.ts";
import { HttpMod } from "./http-mod.ts";
import { staticRouteHandler } from "./static-handler.ts";

export interface RootModOptions {
  dx: Dx;
}

// look up static resource dirs
const clientJsDir    = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/astra-ui")));
const clientCssDir   = join(clientJsDir, "..", "css");
const clientBrandDir = join(clientJsDir, "..", "brand");

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(opts: RootModOptions) {
    const { dx } = opts;
    super([
      // static resources
      { method: "GET", path: "/static/brand/*", handler: staticRouteHandler(clientBrandDir) },
      { method: "GET", path: "/static/css/*",   handler: staticRouteHandler(clientCssDir)   },
      { method: "GET", path: "/static/js/*",    handler: staticRouteHandler(clientJsDir)    },

      // pages
      { method: "GET", path: "/", handler: indexPage },

      // data
      { method: "GET", path: "/data/proj", handler: async () => Response.json(await dx.proj()) },

      // actions
      // TODO FIXIT
    ]);
  }
}

// pages

/** The page that loads the client. */
const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Astra</title>
  <link rel="icon" type="image/png" href="/static/brand/astra-icon.png">
  <script>
    // apply the saved color scheme before the first paint, so it never flashes
    try {
      const s = localStorage.getItem("astra.color-scheme");
      if (s === "light" || s === "dark") document.documentElement.dataset.colorScheme = s;
    } catch {}
  </script>
  <link rel="stylesheet" href="/static/css/tokens.css">
  <link rel="stylesheet" href="/static/css/shell.css">
  <script type="module" src="/static/js/astra-ui.ts"></script>
</head>
<body></body>
</html>
`;

function indexPage(): Response {
  return new Response(indexHtml, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
