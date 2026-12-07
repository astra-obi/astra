// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra entry point
//

import { NovantDx } from "@astra-obi/dx-novant/novant-dx";
import { serve } from "@astra-obi/server/httpd";
import { RootMod } from "@astra-obi/server/root-mod";
import { loadSecrets } from "@astra-obi/server/secrets";
import { loadConfig } from "./config.ts";

try {
  // load astra.json and secrets
  const { host, port } = await loadConfig();
  const secrets = await loadSecrets(process.cwd());

  // create dx
  const dx = new NovantDx({ secrets });

  // start httpd server
  const httpd = await serve({ host, port, mod: new RootMod({ dx }) });
  console.log(`astra listening on http://${host}:${port}`);

  // stop cleanly: finish the requests in flight, then exit
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      console.log(`astra shutting down (${signal})`);
      await httpd.close();
      process.exit(0);
    });
  }
} catch (err) {
  // any startup failure: say why and exit
  console.error(`astra: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
