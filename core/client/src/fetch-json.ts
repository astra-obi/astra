// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// fetchJson: read JSON from Astra's server
//

import { gotoSignin } from "./auth.ts";

/** An HTTP response that was not ok, as an error: its status says what went wrong. */
export class HttpError extends Error {
  /** The response's HTTP status: 404, 500, ... */
  readonly status: number;

  /** Ctor. */
  constructor(status: number, statusText: string) {
    super(`${status} ${statusText}`);
    this.name = "HttpError";
    this.status = status;
  }
}

/**
 * Fetch `url` and return its body as JSON; throw an HttpError if the
 * response is not ok. A 401 means the session has ended: go to sign in, and
 * come back after.
 */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    gotoSignin();
    throw new Error("astra: signed out");
  }
  if (!res.ok) {
    throw new HttpError(res.status, res.statusText);
  }
  return res.json();
}
