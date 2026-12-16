// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ServerContext
//

import type { Proj } from "@astra-obi/shared/proj";
import type { Config } from "./config.ts";
import type { Dx } from "./dx.ts";
import type { Env } from "./env.ts";
import type { Log } from "./log.ts";
import type { Secrets } from "./secrets.ts";

export interface ServerContext {
  /** Astra's version, from its package.json. */
  readonly version: string;

  /** Env for this context. */
  readonly env: Env;

  /** Config for this context. */
  readonly config: Config;

  /** Log instance for this context. */
  readonly log: Log;

  /** Secrets for this context. */
  readonly secrets: Secrets;

  /** Data layer for this context. */
  readonly dx: Dx;

  /**
   * Return the project, read from the data layer. Each call
   * reads it again.
   */
  proj(): Promise<Proj>;
}
