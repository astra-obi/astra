// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// ExtServerContext
//////////////////////////////////////////////////////////////////////////

/**
 * Server side session context for extensions.
 */
export interface ExtServerContext {
  /** Log for this context. */
  readonly log: Log;

  /** Current project fort his context. */
  proj(): Promise<Proj>;
}
