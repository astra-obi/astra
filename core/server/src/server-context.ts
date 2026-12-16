// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Proj } from "@astra-obi/shared/proj";
import type { Log } from "./log.ts";

//////////////////////////////////////////////////////////////////////////
// ServerContext
//////////////////////////////////////////////////////////////////////////

/**
 * Server side context for an extension.
 */
export interface ServerContext {
  /** Astra version for this instance, eg: `"0.3.0"`. */
  readonly version: string;

  /** Log instance. */
  readonly log: Log;

  /**
   * Current project for this context: cached, and checked with
   * Novant every 5 minutes, then read again if it has changed.
   * Throws if it has never been read and cannot be now.
   */
  proj(): Promise<Proj>;
}
