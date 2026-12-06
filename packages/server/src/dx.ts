// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Data infrastructure layer
//

/** A project's metadata. */
export interface ProjMeta {
  id: number;
  name: string;
  area: number;
  city: string;
  tz: string;
}

export interface Dx {
  /** The project's metadata. */
  projMeta(): Promise<ProjMeta>;
}
