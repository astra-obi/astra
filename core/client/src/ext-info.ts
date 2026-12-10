// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtInfo: the client's view of the server's Ext (see spec/overview.md)
//

/** Client side Ext metadata. */
export interface ExtInfo {

  /** Ext id. */
  readonly id: string;

  /** Ext display name. */
  readonly name: string;

  /** Ext version. */
  readonly version: string;

  /** URL of the ext's client module; undefined for none. */
  readonly clientJs?: string;
}
