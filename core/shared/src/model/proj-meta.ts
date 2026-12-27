// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// ProjMeta
//////////////////////////////////////////////////////////////////////////

/**
 * Project meta data.
 */
export interface ProjMeta {
  /** Unique project ID in Novant. */
  id: number;

  /** Display name of project. */
  name: string;

  /**
   * Version of the project's data: it changes whenever its
   * block model does. Opaque: compare it, never parse it.
   */
  version: string;

  /** Gross floor area, or `undefined` if unknown. */
  area?: number;

  /** Location of this project, eg: "Richmond, VA". */
  city: string;

  /**
   * IANA Time zone short name, eg: "New_York" for "America/New_York".
   */
  tz: string;

  /**
   * Currency for this project as ISO 4217 code. Every currency
   * prop will defined in the project currency as a whole number
   * in its minor units. For example using "USD" we specify in
   * cents, so `2500` is `$25.00`.
   */
  currency: string;

  /**
   * Unit temperatures are shown in where the project is: "F"
   * for °F, "C" for °C. Pages see every temperature in it; on
   * the server, each is in the unit it was published in, its
   * `Point.unit`.
   */
  localeTempUnit: "F" | "C";
}
