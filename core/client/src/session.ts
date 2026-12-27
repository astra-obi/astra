// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Session: what the UI shares across pages, for as long as the
// browser page is open: what the server wrote into the page,
// and the project and type defs, read once
//
// Each page's AppContext reads through it; the shell does too.
//

import { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { AppInfo } from "./app-info.ts";
import type { BrandInfo } from "./brand-info.ts";
import { fetchJson } from "./fetch-json.ts";
import { LiveStatus } from "./live-status.ts";
import { localeProj } from "./locale-temps.ts";
import { projDataUrl } from "./urls.ts";
import type { UserInfo } from "./user-info.ts";

/** What the UI shares across pages. */
export class Session {

  /** Astra version. */
  readonly version: string;

  /** The signed-in user. */
  readonly user: UserInfo;

  /** The apps the user can read, in astra.json order. */
  readonly apps: readonly AppInfo[];

  /** The name and artwork marking every page. */
  readonly brand: BrandInfo;

  /** State of the live values being read, for the shell. */
  readonly liveStatus = new LiveStatus();

  /** Ctor, from what the server wrote into the page. */
  constructor(boot: { version: string; user: UserInfo; apps: readonly AppInfo[]; brand: BrandInfo }) {
    this.version = boot.version;
    this.user = boot.user;
    this.apps = boot.apps;
    this.brand = boot.brand;
  }

  /** Read the session the server wrote into the page. */
  static read(): Session {
    const script = document.getElementById("astra-client-context");
    if (script === null) {
      throw new Error("astra: no client context in the page");
    }
    return new Session(JSON.parse(script.textContent ?? ""));
  }

  /**
   * Return the current project, as pages see it: its
   * temperatures in its own unit (see `localeProj`). It is read
   * from the server the first time; a failed read is forgotten,
   * so the next call tries again.
   */
  proj(): Promise<Proj> {
    this.#proj ??= once(async () => {
      this.#publishedProj = new Proj(await fetchJson(projDataUrl()));
      return localeProj(this.#publishedProj);
    }, () => { this.#proj = undefined; });
    return this.#proj;
  }

  /**
   * The current project as published, which says what unit the
   * server sends each point's values in. Throw if `proj` has not
   * read it yet.
   */
  get publishedProj(): Proj {
    if (this.#publishedProj === undefined) {
      throw new Error("astra: the project has not been read");
    }
    return this.#publishedProj;
  }

  /** Return the type defs, read like proj(). */
  typeDefs(): Promise<TypeDefs> {
    this.#typeDefs ??= once(() => fetchJson<TypeDefs>("/data/type-defs"), () => { this.#typeDefs = undefined; });
    return this.#typeDefs;
  }

  #proj: Promise<Proj> | undefined;
  #publishedProj: Proj | undefined;
  #typeDefs: Promise<TypeDefs> | undefined;
}

/** Return `read()`, calling `forget` if it fails. */
function once<T>(read: () => Promise<T>, forget: () => void): Promise<T> {
  const p = read();
  p.catch(forget);
  return p;
}
