// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra entry point
//

import { NovantDx } from "@astra-obi/dx-novant/novant-dx";
import { httpMod } from "@astra-obi/server/http-mod";
import { serve } from "@astra-obi/server/httpd";

const host = "127.0.0.1";
const port = 8080;

// TODO FIXIT
const API_KEY = "ak_PASTE_KEY_HERE";

// create dx
const dx = new NovantDx({ apiKey: API_KEY });

// start httpd server
const httpd = await serve({ host, port, handler: httpMod({ dx }) });
console.log(`astra listening on http://${host}:${port}`);

// stop cleanly: finish the requests in flight, then exit
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    console.log(`astra shutting down (${signal})`);
    await httpd.close();
    process.exit(0);
  });
}
