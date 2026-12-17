// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// AppServerContext
//////////////////////////////////////////////////////////////////////////

/**
 * Server side session context for apps.
 */
export interface AppServerContext {
  /** Log for this context. */
  readonly log: Log;

  /** Current project for this context. */
  proj(): Promise<Proj>;
}
