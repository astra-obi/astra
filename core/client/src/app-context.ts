// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { PointVal } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { AppInfo } from "./app-info.ts";
import { fetchJson } from "./fetch-json.ts";
import type { Session } from "./session.ts";
import { projDataUrl } from "./urls.ts";
import type { UserInfo } from "./user-info.ts";

/** How often watched values are read again, in ms. */
const VALUES_INTERVAL = 10_000;

//////////////////////////////////////////////////////////////////////////
// AppContext
//////////////////////////////////////////////////////////////////////////

/**
 * Context for a page: who is signed in, the project, and live
 * values. Astra makes one for each page it shows, as the page's
 * `cx`, and ends it when the page hides, which stops everything
 * watched through it.
 */
export class AppContext {

  /** @nodoc Ctor; made by the router, never by the app. */
  constructor(session: Session) {
    this.#session = session;
  }

  /** Astra version. */
  get version(): string {
    return this.#session.version;
  }

  /** The signed-in user. */
  get user(): UserInfo {
    return this.#session.user;
  }

  /** The apps the user can read, in astra.json order. */
  get apps(): readonly AppInfo[] {
    return this.#session.apps;
  }

  /**
   * Return the current project. It is read from the server once,
   * and shared by every page.
   */
  proj(): Promise<Proj> {
    return this.#session.proj();
  }

  /**
   * Return the type defs: the names of entities' types and
   * props. Read once, like proj().
   */
  typeDefs(): Promise<TypeDefs> {
    return this.#session.typeDefs();
  }

  /**
   * Watch the current values of source `sourceId`'s points: call
   * `fn` with them now and each time they are read again, until
   * the page hides. If a read fails, call `onFail`, if given, and
   * try again next time. Watchers of the same source share one
   * read.
   */
  watchValues(
    sourceId: string,
    fn: (vals: readonly PointVal[]) => void,
    onFail?: (err: unknown) => void,
  ): void {
    if (this.#ended) {
      return;
    }
    let watch = this.#watches.get(sourceId);
    if (watch === undefined) {
      const url = `${projDataUrl("values")}?source_id=${encodeURIComponent(sourceId)}`;
      const w: Watch = { fns: [], onFails: [], timer: undefined };
      const read = async () => {
        try {
          const vals = await fetchJson<PointVal[]>(url);
          if (!this.#ended) {
            for (const f of w.fns) call(f, vals);
          }
        } catch (err) {
          if (!this.#ended) {
            for (const f of w.onFails) call(f, err);
          }
        }
      };
      w.timer = setInterval(() => void read(), VALUES_INTERVAL);
      this.#watches.set(sourceId, w);
      watch = w;
      queueMicrotask(() => void read());
    }
    watch.fns.push(fn);
    if (onFail !== undefined) {
      watch.onFails.push(onFail);
    }
  }

  /** @nodoc End this context: stop everything watched through it. */
  end(): void {
    this.#ended = true;
    for (const w of this.#watches.values()) {
      clearInterval(w.timer);
    }
    this.#watches.clear();
  }

  readonly #session: Session;
  readonly #watches = new Map<string, Watch>();
  #ended = false;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** The watchers of one source's values, and the timer reading them. */
interface Watch {
  fns: ((vals: readonly PointVal[]) => void)[];
  onFails: ((err: unknown) => void)[];
  timer: ReturnType<typeof setInterval> | undefined;
}

/** Call `f` with `arg`, logging a failure, so one watcher cannot stop the rest. */
function call<T>(f: (arg: T) => void, arg: T): void {
  try {
    f(arg);
  } catch (err) {
    console.error("astra: watcher failed", err);
  }
}
