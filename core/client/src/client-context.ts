// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// ClientContext
//

import type { AppInfo } from "./app-info.ts";
import type { UserInfo } from "./user-info.ts";

export interface ClientContext {
  /** Astra version. */
  readonly version: string;

  /** The signed-in user: the server serves the app only to someone signed in. */
  readonly user: UserInfo;

  /** The apps the user can read, in astra.json order. */
  readonly apps: readonly AppInfo[];
}

/** Read the ClientContext the server wrote into the page. */
export function readClientContext(): ClientContext {
  const script = document.getElementById("astra-client-context");
  if (script === null) {
    throw new Error("astra: no client context in the page");
  }
  return JSON.parse(script.textContent ?? "");
}
