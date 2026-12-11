// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// PointVal
//

/** A point's current value, as last read from its source. */
export interface PointVal {
  /** The point's id: "s.1.2". */
  id: string;

  /**
   * The value: a number ("bool" is 0 or 1, "enum" a state's
   * val); "na" if the source gave a value that is not a number;
   * null if none is known.
   */
  val: number | "na" | null;

  /**
   * How the last read went: "ok", "fault" (it failed), or
   * "unknown".
   */
  status: "ok" | "fault" | "unknown";

  /**
   * Error code from the source, set only when status is "fault".
   */
  errCode?: string;
}
