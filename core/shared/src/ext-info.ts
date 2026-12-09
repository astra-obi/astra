// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ExtInfo
//

export interface ExtInfo {
  /** Ext id from ext.json. */
  readonly id: string;

  /** Ext display name from ext.json. */
  readonly name: string;

  /** URL of the Ext client side module, or `null` for none. */
  readonly client?: string;
}
