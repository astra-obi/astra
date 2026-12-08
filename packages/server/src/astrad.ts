// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astrad server daemon:
//
//   start()  serve the root mod over HTTP
//   stop()   close the httpd, finishing the requests in flight
//
// Process concerns (signals, exit codes) stay with the caller.
//

import type { Config } from "./config.ts";
import type { Dx } from "./dx.ts";
import type { Env } from "./env.ts";
import { type Httpd, serve } from "./httpd.ts";
import type { Log } from "./log.ts";
import { RootMod } from "./root-mod.ts";

export interface AstradOptions {
  env: Env;
  config: Config;
  log: Log;
  dx: Dx;
}

export class Astrad {
  /** Env for this daemon. */
  readonly env: Env;

  /** astra.json config for this daemon. */
  readonly config: Config;

  /** Log for this daemon. */
  readonly log: Log;

  /** Dx layouer for this daemon. */
  readonly dx: Dx;

  /** Httpd instance for this daemon. */
  #httpd: Httpd | undefined;

  constructor(opts: AstradOptions) {
    this.env = opts.env;
    this.config = opts.config;
    this.log = opts.log;
    this.dx = opts.dx;
  }

  /** Start: serve Astra over HTTP. Resolves once it is listening. */
  async start(): Promise<void> {
    if (this.#httpd !== undefined) {
      throw new Error("astrad already started");
    }
    const { host, port } = this.config;
    this.log.props("env", { homeDir: this.env.homeDir, extDir: this.env.extDir });
    this.#httpd = await serve({ host, port, mod: new RootMod(this) });
    this.log.ok(`listening on http://${host}:${port}`);
  }

  /** Stop: close the httpd, once the requests in flight finish. */
  async stop(): Promise<void> {
    const httpd = this.#httpd;
    if (httpd === undefined) {
      return;
    }
    this.#httpd = undefined;
    await httpd.close();
  }
}
