// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

/**
 * A project's metadata: Novant's record of the project itself,
 * such as its name and time zone, apart from its block model.
 */
export interface ProjMeta {
  /** Unique project ID in Novant. */
  id: number;

  /** Display name of project. */
  name: string;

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
}
