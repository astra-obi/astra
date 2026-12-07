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

import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Dx } from "./dx.ts";
import { HttpMod } from "./http-mod.ts";
import { staticRouteHandler } from "./static-handler.ts";

export interface RootModOptions {
  dx: Dx;
}

/** The client's source dir, served under /static. */
const clientJsDir = dirname(fileURLToPath(import.meta.resolve("@astra-obi/client/astra-ui")));

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(opts: RootModOptions) {
    const { dx } = opts;
    super([
      // static resources
      { method: "GET", path: "/static/js/*", handler: staticRouteHandler(clientJsDir) },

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
  <title>Astra</title>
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
