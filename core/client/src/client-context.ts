// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// ClientContext
//

/** Client side Ext metadata. */
export interface ExtInfo {

  /** Ext id. */
  readonly id: string;

  /** Ext display name. */
  readonly name: string;

  /** Ext version. */
  readonly version: string;

  /** URL of Ext client side module, or `null` for none. */
  readonly client?: string;
}

export interface ClientContext {
  /** Astra's version. */
  readonly version: string;

  /** The enabled exts, in astra.json order. */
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
