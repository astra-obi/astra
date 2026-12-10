// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra entry point
//

import { join, resolve } from "node:path";
import { NovantDx } from "@astra-obi/dx-novant/novant-dx";
import { Astrad } from "@astra-obi/server/astrad";
import { readConfig } from "@astra-obi/server/config";
import type { Env } from "@astra-obi/server/env";
import { Log } from "@astra-obi/server/log";
import { loadSecrets } from "@astra-obi/server/secrets";
import type { ServerContext } from "@astra-obi/server/server-context";
import pkg from "../package.json" with { type: "json" };

const log = new Log("astra");

try {
  // init env, astra.json, and secrets
  const env = initEnv(process.cwd());
  const config  = await readConfig(join(env.homeDir, "astra.json"));
  const secrets = await loadSecrets(env.homeDir);

  // create dx
  const dx = new NovantDx({ secrets });

  // start astrad
  const cx: ServerContext = { version: pkg.version, env, config, log, secrets, dx };
  const astrad = new Astrad(cx);
  await astrad.start();

  // stop cleanly on a signal, then exit
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      log.info(`shutting down (${signal})`);
      await astrad.stop();
      process.exit(0);
    });
  }
} catch (err) {
  // any startup failure: say why and exit
  log.err("startup failed", err);
  process.exit(1);
}

/** Initialize Astra env */
function initEnv(homeDir: string): Env {
  const home = resolve(homeDir);
  return {
    homeDir: home,
    extDir: join(home, "exts"),
    varDir: join(home, "var"),
  };
}
