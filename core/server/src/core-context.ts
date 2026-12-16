// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import type { Config } from "./config.ts";
import type { Dx } from "./dx.ts";
import type { Env } from "./env.ts";
import type { Secrets } from "./secrets.ts";
import type { ServerContext } from "./server-context.ts";

//////////////////////////////////////////////////////////////////////////
// CoreContext
//////////////////////////////////////////////////////////////////////////

/**
 * Internal astra context.
 */
export interface CoreContext extends ServerContext {
  /** Where Astra runs: its home, ext, and var folders. */
  readonly env: Env;

  /** Settings, from astra.json. */
  readonly config: Config;

  /** Secrets, from env vars and .env. */
  readonly secrets: Secrets;

  /** The data source: Novant. */
  readonly dx: Dx;
}
