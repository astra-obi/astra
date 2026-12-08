// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra entry point
//

import { join, resolve } from "node:path";
import { NovantDx } from "@astra-obi/dx-novant/novant-dx";
import { serve } from "@astra-obi/server/httpd";
import type { Env } from "@astra-obi/server/env";
import { RootMod } from "@astra-obi/server/root-mod";
import { loadSecrets } from "@astra-obi/server/secrets";
import { readConfig } from "./config.ts";

try {
  // init env, astra.json, and secrets
  const env = initEnv(process.cwd());
  const { host, port } = await readConfig(join(env.homeDir, "astra.json"));
  const secrets = await loadSecrets(env.homeDir);
  console.log("astra env:");
  console.log(`  homeDir  ${env.homeDir}`);
  console.log(`  extDir   ${env.extDir}`);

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

/** Initialize Astra env */
function initEnv(homeDir: string): Env {
  const home = resolve(homeDir);
  return {
    homeDir: home,
    extDir: join(home, "packages-exts"),
  };
}
