// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod
//

import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import type { Dx } from "./dx.ts";
import type { Handler } from "./httpd.ts";

export interface HttpModOptions {
  dx: Dx;
}

/** The client's entry point, served to the browser as JS. */
const astraUiFile = fileURLToPath(import.meta.resolve("@astra-obi/client/astra-ui"));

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

/** Root mod */
export function httpMod(opts: HttpModOptions): Handler {
  return async (req) => {
    const { pathname } = new URL(req.url);
    if (pathname === "/") {
      return new Response(indexHtml, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (pathname === "/static/client/astra-ui.js") {
      const js = stripTypeScriptTypes(await readFile(astraUiFile, "utf8"));
      return new Response(js, {
        headers: { "content-type": "text/javascript; charset=utf-8" },
      });
    }
    if (pathname === "/data/proj") {
      return Response.json(await opts.dx.proj());
    }
    return new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  };
}
