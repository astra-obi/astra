// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ClientContext
//

import type { ExtInfo } from "./ext-info.ts";
import type { UserInfo } from "./user-info.ts";

export interface ClientContext {
  /** Astra version. */
  readonly version: string;

  /** The signed-in user: the server serves the app only to someone signed in. */
  readonly user: UserInfo;

  /** The exts the user can read, in astra.json order. */
  readonly exts: readonly ExtInfo[];
}

/** Read the ClientContext the server wrote into the page. */
export function readClientContext(): ClientContext {
  const script = document.getElementById("astra-client-context");
  if (script === null) {
    throw new Error("astra: no client context in the page");
  }
  return JSON.parse(script.textContent ?? "");
}
