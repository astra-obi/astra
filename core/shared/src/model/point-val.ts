// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// PointVal
//////////////////////////////////////////////////////////////////////////

/** Live value of a point. */
export interface PointVal {
  /** Qualified point id for this value, eg: "s.1.2". */
  id: string;

  /**
   * Data value for this instance or `null` if unknown. If the
   * point is in fault or could not be read due to a fault the
   * value will be the string `"na"`. See  {@link Point.kind}
   * for details on how boolean and enums are handled.
   */
  val: number | "na" | null;

  /**
   * Status of point read: "ok", "fault", or "unknown".
   */
  status: "ok" | "fault" | "unknown";

  /**
   * Error code if point is in "fault".
   * See [Error Codes](https://docs.novant.io/platform/error-codes).
   */
  errCode?: string;
}
