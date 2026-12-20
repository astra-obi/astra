// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Auth: signing in and out, and who a request is from (see spec/users.md).
//
//   GET  /auth/signin    the sign-in page (auth-signin.ts); signed in, go on to `next`
//   POST /auth/signin    the page's form: start a session, set the cookie, go on to `next`
//   POST /auth/signout   end the session, if any, and clear the cookie
//
// The cookie holds the session's token; the store keeps only its hash.
//

import type { HttpRoute } from "./http-route.ts";
import { signinPage } from "./auth-signin.ts";
import { Brand } from "./brand.ts";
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
  /** Users and their sessions. */
  readonly #store: Store;

  /** How long a failed sign-in waits to answer, in ms. */
  readonly #delayMs: number;

  /** The name and artwork on the sign-in page. */
  readonly #brand: Brand;

  /**
   * Ctor; `brand` marks the sign-in page, Astra's own if not
   * given; `delayMs` shortens the failed sign-in delay, for
   * tests.
   */
  constructor(store: Store, opts: { brand?: Brand; delayMs?: number } = {}) {
    this.#store = store;
    this.#brand = opts.brand ?? Brand.of();
    this.#delayMs = opts.delayMs ?? SIGN_IN_DELAY_MS;
  }

  /** Return the /auth routes. */
  routes(): HttpRoute[] {
    return [
      { method: "GET",  path: "/auth/signin",  access: "public", handler: (req) => this.#signinPage(req) },
      { method: "POST", path: "/auth/signin",  access: "public", handler: (req) => this.#signin(req) },
      { method: "POST", path: "/auth/signout", access: "public", handler: (req) => this.#signout(req) },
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

  /** Show the sign-in page; someone already signed in goes on to `next`. */
  async #signinPage(req: Request): Promise<Response> {
    const next = safeNext(new URL(req.url).searchParams.get("next"));
    if ((await this.currentUser(req)) !== undefined) {
      return redirect(next);
    }
    return page(200, signinPage(this.#brand, { next }));
  }

  /**
   * Sign in, from the sign-in page's form: check the username and password,
   * then start a session, set its cookie, and go on to `next`. A failure shows
   * the page again, with why.
   */
  async #signin(req: Request): Promise<Response> {
    const arrived = Date.now();
    const form = await readForm(req);
    const username = form?.get("username");
    const password = form?.get("password");
    const nextField = form?.get("next");
    const next = safeNext(typeof nextField === "string" ? nextField : null);
    if (typeof username !== "string" || typeof password !== "string" || username === "" || password === "") {
      const error = "Enter your username and password.";
      return page(400, signinPage(this.#brand, { next, username: typeof username === "string" ? username : "", error }));
    }

    const user = await this.#store.users.authenticate(username, password);
    if (user === undefined) {
      // answer every failure at the same time after it arrived, to slow guessing
      await sleep(arrived + this.#delayMs - Date.now());
      return page(401, signinPage(this.#brand, { next, username, error: "Wrong username or password." }));
    }

    // a session this browser already had is replaced, not left behind
    const old = sessionToken(req);
    if (old !== undefined) {
      await this.#store.userSessions.end(old);
    }
    const token = await this.#store.userSessions.start(user.username);
    const res = redirect(next);
    res.headers.set("set-cookie", sessionCookie(token, COOKIE_MAX_AGE_S));
    return res;
  }

  /** Sign out: end the session, if there is one, and clear its cookie. */
  async #signout(req: Request): Promise<Response> {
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

/**
 * Return `next`, where to go after signing in, if it is a path on this site;
 * otherwise "/". Only a path that starts with a single "/" is kept, so the
 * sign-in page can never send someone to another site ("//evil.test",
 * "https://evil.test"), nor back to itself.
 */
export function safeNext(next: string | null | undefined): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  return next.startsWith("/auth/") ? "/" : next;
}

/** Return the sign-in page's URL, coming back to `next` once signed in. */
export function signinUrl(next: string): string {
  const path = safeNext(next);
  return path === "/" ? "/auth/signin" : `/auth/signin?next=${encodeURIComponent(path)}`;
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

/** Return `req`'s body as form fields, or undefined if it is not a form. */
async function readForm(req: Request): Promise<FormData | undefined> {
  try {
    return await req.formData();
  } catch {
    return undefined;
  }
}

/** Return `html` as a page with `status`, never cached. */
function page(status: number, html: string): Response {
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Return a redirect to `location`, a path on this site, as a GET (303). */
function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { location, "cache-control": "no-store" } });
}

/** Wait `ms` milliseconds; no wait if `ms` is not above 0. */
function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}
