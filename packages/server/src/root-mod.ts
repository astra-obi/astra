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

import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import type { Dx } from "./dx.ts";
import { HttpMod } from "./http-mod.ts";

export interface RootModOptions {
  dx: Dx;
}

/** The root mod httpd serves: Astra's routes. */
export class RootMod extends HttpMod {
  constructor(opts: RootModOptions) {
    const { dx } = opts;
    super([
      // static
      { method: "GET", path: "/static/client/astra-ui.js", handler: () => clientJs("astra-ui") },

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
  <script type="module" src="/static/client/astra-ui.js"></script>
</head>
<body></body>
</html>
`;

function indexPage(): Response {
  return new Response(indexHtml, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// static

/** A client module, read from its .ts source with the types stripped. */
async function clientJs(name: string): Promise<Response> {
  const file = fileURLToPath(import.meta.resolve(`@astra-obi/client/${name}`));
  const js = stripTypeScriptTypes(await readFile(file, "utf8"));
  return new Response(js, {
    headers: { "content-type": "text/javascript; charset=utf-8" },
  });
}
