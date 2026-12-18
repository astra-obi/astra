// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Config } from "./config.ts";
import type { Env } from "./env.ts";
import type { Log } from "./log.ts";
import type { ProjService } from "./proj-service.ts";
import type { Secrets } from "./secrets.ts";

//////////////////////////////////////////////////////////////////////////
// CoreContext
//////////////////////////////////////////////////////////////////////////

/**
 * Internal astra context: the daemon's, not tied to a project.
 * An app's route handlers get an AppServerContext instead.
 */
export interface CoreContext {
  /** Astra's version, from its package.json: "0.3.0". */
  readonly version: string;

  /** Where Astra runs: its home, app, and var folders. */
  readonly env: Env;

  /** Settings, from astra.json. */
  readonly config: Config;

  /** The log. */
  readonly log: Log;

  /** Secrets, from env vars and .env. */
  readonly secrets: Secrets;

  /** Projects for this server instance. */
  readonly projs: ProjService;
}
