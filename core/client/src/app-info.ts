// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// AppInfo
//////////////////////////////////////////////////////////////////////////

/**
 * Client side app metadata.
 */
export interface AppInfo {

  /** App id. */
  readonly id: string;

  /** App display name. */
  readonly name: string;

  /** Name of the app's icon, such as "building". */
  readonly icon: string;

  /** App version. */
  readonly version: string;

  /** URL of the app's `app` module. */
  readonly appJs: string;
}
