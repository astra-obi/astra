// Copyright (c) The Astra-OBI Authors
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

  // TODO: this will get cached
  /** Current project for this context. */
  proj(): Promise<Proj>;
}
