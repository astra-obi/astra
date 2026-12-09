// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra proj: a Novant project as Astra models it, as plain data. The server
// builds it from the dx; the browser gets it as JSON.
//

/** A Novant project, as Astra models it. */
export interface Proj {
  // from /v1/project
  id: number;
  name: string;
  area: number;
  city: string;
  tz: string;
}
