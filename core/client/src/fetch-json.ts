// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// fetchJson: read JSON from Astra's server
//

import { gotoSignin } from "./auth.ts";

/** An HTTP response that was not ok, as an error: its status says what went wrong. */
export class HttpError extends Error {
  /** The response's HTTP status: 404, 500, ... */
  readonly status: number;

  /**
   * What went wrong, if the server said, in its JSON body's
   * "error": "proj-unavailable".
   */
  readonly code: string | undefined;

  /** Ctor. */
  constructor(status: number, statusText: string, code?: string) {
    super(`${status} ${statusText}`);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

/**
 * @nodoc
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
    throw new HttpError(res.status, res.statusText, await errorCode(res));
  }
  return res.json();
}

/** Return the "error" of `res`'s JSON body, if it has one. */
async function errorCode(res: Response): Promise<string | undefined> {
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) {
    return undefined;
  }
  const body: unknown = await res.json().catch(() => undefined);
  const code = typeof body === "object" && body !== null ? (body as { error?: unknown }).error : undefined;
  return typeof code === "string" ? code : undefined;
}
