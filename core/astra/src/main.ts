// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra entry point: the `astra` command
//
//   astra start            run the server
//   astra user {action}    manage users (see user-cmd.ts)
//   astra help             show usage (also: astra alone)
//

import { join, resolve } from "node:path";
import { NovantDx } from "@astra-obi/dx-novant/novant-dx";
import { Astrad } from "@astra-obi/server/internal/astrad";
import { readConfig } from "@astra-obi/server/internal/config";
import type { Env } from "@astra-obi/server/internal/env";
import { Log } from "@astra-obi/server/log";
import { loadSecrets } from "@astra-obi/server/internal/secrets";
import type { CoreContext } from "@astra-obi/server/internal/core-context";
import { ProjCache } from "@astra-obi/server/internal/proj-cache";
import pkg from "../../../package.json" with { type: "json" };
import { userCmd } from "./user-cmd.ts";

const log = new Log("astra");

const usage = `usage:
  astra start            run the server
  astra user {action}    manage users: add, delete, password, list
  astra help             show this`;

const [cmd, ...args] = process.argv.slice(2);
const env = initEnv(process.cwd());
switch (cmd) {
  case undefined:
    console.log(usage);
    process.exitCode = 2;
    break;
  case "start":
    if (args.length > 0) {
      log.err("start: takes no arguments");
      process.exitCode = 2;
      break;
    }
    await start(env);
    break;
  case "user":
    process.exitCode = await userCmd(args, env, log);
    break;
  case "help":
  case "--help":
  case "-h":
    console.log(usage);
    break;
  default:
    log.err(`unknown command: ${cmd}`);
    console.error(usage);
    process.exitCode = 2;
}

/** Run the server until a signal stops it; exit 1 if it will not start. */
async function start(env: Env): Promise<void> {
  try {
    // read astra.json and secrets
    const config  = await readConfig(join(env.homeDir, "astra.json"));
    const secrets = await loadSecrets(env.homeDir);

    // create dx
    const dx = new NovantDx({ secrets });

    // start astrad
    const cx: CoreContext = { version: pkg.version, env, config, log, secrets, dx, projs: new ProjCache(dx, log) };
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
}

/** Initialize Astra env */
function initEnv(homeDir: string): Env {
  const home = resolve(homeDir);
  return {
    homeDir: home,
    appDir: join(home, "apps"),
    varDir: join(home, "var"),
  };
}
