// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Auth: signing in and out, and who a request is from (see spec/users.md).
//
//   POST /auth/sign-in    { username, password }: start a session, set the cookie
//   POST /auth/sign-out   end the session, if any, and clear the cookie
//
// The cookie holds the session's token; the store keeps only its hash.
//

import type { HttpRoute } from "./http-route.ts";
import type { Store } from "./store/store.ts";
import type { User } from "./user.ts";

/** The cookie a session's token is sent in. */
export const SESSION_COOKIE = "astra_session";

/** How long a failed sign-in takes to answer, from when it arrived. */
const SIGN_IN_DELAY_MS = 1000;

/**
 * How long the browser keeps the cookie: 400 days, the most browsers allow.
 * When a session ends is the store's rule (14 days unused), not the cookie's;
 * this only keeps the cookie past a browser restart, as a kiosk needs.
 */
const COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;

export class Auth {
  readonly #store: Store;
  readonly #delayMs: number;

  /** Ctor; `delayMs` shortens the failed sign-in delay, for tests. */
  constructor(store: Store, opts: { delayMs?: number } = {}) {
    this.#store = store;
    this.#delayMs = opts.delayMs ?? SIGN_IN_DELAY_MS;
  }

  /** Return the /auth routes. */
  routes(): HttpRoute[] {
    return [
      { method: "POST", path: "/auth/sign-in",  access: "public", handler: (req) => this.#signIn(req) },
      { method: "POST", path: "/auth/sign-out", access: "public", handler: (req) => this.#signOut(req) },
    ];
  }

  /** Return the user `req` is signed in as, or undefined if none. */
  async currentUser(req: Request): Promise<User | undefined> {
    const token = sessionToken(req);
    if (token === undefined) {
      return undefined;
    }
    const username = await this.#store.userSessions.check(token);
    return username === undefined ? undefined : this.#store.users.get(username);
  }

  /** Sign in: check the username and password, then start a session and set its cookie. */
  async #signIn(req: Request): Promise<Response> {
    const arrived = Date.now();
    const body = await readJson(req);
    const { username, password } = (body ?? {}) as Record<string, unknown>;
    if (typeof username !== "string" || typeof password !== "string") {
      return Response.json({ error: "Expected a username and password." }, { status: 400 });
    }

    const user = await this.#store.users.authenticate(username, password);
    if (user === undefined) {
      // answer every failure at the same time after it arrived, to slow guessing
      await sleep(arrived + this.#delayMs - Date.now());
      return Response.json({ error: "Wrong username or password." }, { status: 401 });
    }

    // a session this browser already had is replaced, not left behind
    const old = sessionToken(req);
    if (old !== undefined) {
      await this.#store.userSessions.end(old);
    }
    const token = await this.#store.userSessions.start(user.username);
    return new Response(null, {
      status: 204,
      headers: { "set-cookie": sessionCookie(token, COOKIE_MAX_AGE_S) },
    });
  }

  /** Sign out: end the session, if there is one, and clear its cookie. */
  async #signOut(req: Request): Promise<Response> {
    const token = sessionToken(req);
    if (token !== undefined) {
      await this.#store.userSessions.end(token);
    }
    return new Response(null, {
      status: 204,
      headers: { "set-cookie": sessionCookie("", 0) },
    });
  }
}

/** Return the session token in `req`'s cookie, or undefined if none. */
function sessionToken(req: Request): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === SESSION_COOKIE) {
      const value = part.slice(eq + 1).trim();
      return value === "" ? undefined : value;
    }
  }
  return undefined;
}

/** Return the Set-Cookie value for the session cookie; `maxAge` 0 clears it. */
function sessionCookie(token: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

/** Return `req`'s body parsed as JSON, or undefined if it is not JSON. */
async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** Wait `ms` milliseconds; no wait if `ms` is not above 0. */
function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}
