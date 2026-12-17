// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// AppInfo: the client's view of the server's AppInfo (see spec/overview.md)
//

/** Client side app metadata. */
export interface AppInfo {

  /** App id. */
  readonly id: string;

  /** App display name. */
  readonly name: string;

  /** App version. */
  readonly version: string;

  /** URL of the app's `app` module; undefined for none. */
  readonly appJs?: string;
}
