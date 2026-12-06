// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod
//

import type { Dx } from "./dx.ts";
import type { Handler } from "./httpd.ts";

export interface HttpModOptions {
  dx: Dx;
}

/** Root mod */
export function httpMod(opts: HttpModOptions): Handler {
  return async (req) => {
    const { pathname } = new URL(req.url);
    if (pathname === "/data/proj") {
      return Response.json(await opts.dx.projMeta());
    }
    return new Response("Hello, World", {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  };
}
