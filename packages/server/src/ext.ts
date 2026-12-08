// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Ext: Astra extension
//

export class Ext {
  /** The unique extension id: lowercase letters, digits, and dashes; its folder is ext-{id}. */
  readonly id: string;

  /** The extension display name. */
  readonly name: string;

  /** Ctor. */
  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }
}
