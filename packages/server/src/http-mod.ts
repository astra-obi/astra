// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra HTTP mod
//

import type { Handler } from "./httpd.ts";

/** Root mod */
export function httpMod(): Handler {
  return () =>
    new Response("Hello, World", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
