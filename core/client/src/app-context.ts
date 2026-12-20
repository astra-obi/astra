// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding, PointVal, TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { AppInfo } from "./app-info.ts";
import { fetchJson } from "./fetch-json.ts";
import { LIVE_INTERVAL, type LiveFeed } from "./live-status.ts";
import type { SeriesSource } from "./series.ts";
import type { Session } from "./session.ts";
import { TrendCache } from "./trend-cache.ts";
import { type TrendOpts, trendSource } from "./trend-source.ts";
import { pageUrl, projDataUrl, serverUrl } from "./urls.ts";
import type { UserInfo } from "./user-info.ts";

/** Trend frames cached for every page in this session. */
const trendCache = new TrendCache(fetchFrame);

//////////////////////////////////////////////////////////////////////////
// AppContext
//////////////////////////////////////////////////////////////////////////

/**
 * Context for a page, or an app's sidebar: its app, who is
 * signed in, the project, and live values. Astra makes one for
 * each page it shows, as the page's `cx`, and ends it when the
 * page hides, which stops everything watched through it; and
 * one for each sidebar, ended when its app stops being current.
 */
export class AppContext {

//////////////////////////////////////////////////////////////////////////
// Contruction
//////////////////////////////////////////////////////////////////////////

  /** @nodoc Framework use only.. */
  constructor(session: Session, app: AppInfo, proj: Proj, typeDefs: TypeDefs) {
    this.#session = session;
    this.app = app;
    this.#proj = proj;
    this.#typeDefs = typeDefs;
  }

//////////////////////////////////////////////////////////////////////////
// Fields
//////////////////////////////////////////////////////////////////////////

  /** Astra platform version. */
  get version(): string {
    return this.#session.version;
  }

  /** Current user. */
  get user(): UserInfo {
    return this.#session.user;
  }

  /** Current app for this page. */
  readonly app: AppInfo;

  /** Available apps for this user. */
  get apps(): readonly AppInfo[] {
    return this.#session.apps;
  }

  /**
   * Return the URL of this app's page at `path`, in the current
   * project: pageUrl("zones", "z.1") for the page of the route
   * "/zones/{id}", with id "z.1". Each segment is encoded.
   */
  pageUrl(...path: string[]): string {
    return pageUrl(this.app.id, ...path);
  }

  /**
   * Return the URL of this app's server route at `path`, in the
   * current project: serverUrl("/status") for the route
   * "/status".
   */
  serverUrl(path: string): string {
    return serverUrl(this.app.id) + path;
  }

  /**
   * Fetch this app's server route at `path`, in the current
   * project, and return its body as JSON: fetchJson("/status")
   * for the route "/status". Throw an HttpError if the response
   * is not ok. A fetch still running when the page hides is
   * aborted.
   */
  fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
    const signal = init?.signal == null
      ? this.#abort.signal
      : AbortSignal.any([init.signal, this.#abort.signal]);
    return fetchJson<T>(this.serverUrl(path), { ...init, signal });
  }

  /**
   * Return the current project, read before the page loads, so
   * any page method can call this.
   */
  proj(): Proj {
    return this.#proj;
  }

  /** Return the type defs library, read like proj(). */
  typeDefs(): TypeDefs {
    return this.#typeDefs;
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
      const w: Watch = { fns: [], onFails: [], timer: undefined, feed: this.#session.liveStatus.feed() };
      const read = async () => {
        try {
          const vals = await fetchJson<PointVal[]>(url);
          if (!this.#ended) {
            w.feed.ok();
            for (const f of w.fns) call(f, vals);
          }
        } catch (err) {
          if (!this.#ended) {
            w.feed.fail(err);
            for (const f of w.onFails) call(f, err);
          }
        }
      };
      w.timer = setInterval(() => void read(), LIVE_INTERVAL);
      this.#watches.set(sourceId, w);
      watch = w;
      queueMicrotask(() => void read());
    }
    watch.fns.push(fn);
    if (onFail !== undefined) {
      watch.onFails.push(onFail);
    }
  }

  /**
   * Return a series source that reads Novant trends for the
   * given points, for use in a chart. Each read makes a single
   * request for all the points, and returns one series per
   * point in the same order, labeled with the point name and
   * unit. Trends are cached, so reading the same days again
   * does not make another request. A read fails if a point is
   * not found, and is aborted if the page hides first.
   *
   *     const temps = cx.trends(["s.3.12", "s.3.14"], { interval: "15min" });
   */
  trends(pointIds: readonly string[], opts?: TrendOpts): SeriesSource {
    const read = (query: TrendQuery, signal?: AbortSignal) => {
      const s = signal === undefined ? this.#abort.signal : AbortSignal.any([signal, this.#abort.signal]);
      return trendCache.read(this.#proj, query, s);
    };
    return trendSource(read, this.#proj, pointIds, opts);
  }

  /**
   * Return the project's findings from month `startMonth` to
   * `endMonth`, inclusive, each as "YYYY-MM"; `endMonth` is
   * `startMonth` if not given. Throw an HttpError if they
   * cannot be read. A read still running when the page hides is
   * aborted.
   *
   *     const nov = await cx.findings("2026-11");
   */
  findings(startMonth: string, endMonth = startMonth): Promise<Finding[]> {
    const params = new URLSearchParams({ start_month: startMonth, end_month: endMonth });
    return fetchJson<Finding[]>(`${projDataUrl("findings")}?${params}`, { signal: this.#abort.signal });
  }

  /** @nodoc End this context: stop everything watched through it. */
  end(): void {
    this.#ended = true;
    this.#abort.abort();
    for (const w of this.#watches.values()) {
      clearInterval(w.timer);
      w.feed.end();
    }
    this.#watches.clear();
  }

  readonly #session: Session;
  readonly #proj: Proj;
  readonly #typeDefs: TypeDefs;
  readonly #watches = new Map<string, Watch>();
  readonly #abort = new AbortController();
  #ended = false;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * The watchers of one source's values, the timer reading them,
 * and the feed reporting each read to the live status.
 */
interface Watch {
  fns: ((vals: readonly PointVal[]) => void)[];
  onFails: ((err: unknown) => void)[];
  timer: ReturnType<typeof setInterval> | undefined;
  feed: LiveFeed;
}

/** Call `f` with `arg`, logging a failure, so one watcher cannot stop the rest. */
function call<T>(f: (arg: T) => void, arg: T): void {
  try {
    f(arg);
  } catch (err) {
    console.error("astra: watcher failed", err);
  }
}

/** Fetch the trend frame for `query` from the server. */
async function fetchFrame(query: TrendQuery): Promise<TrendFrame> {
  const params = new URLSearchParams({
    point_ids: query.pointIds.join(","),
    start_date: query.startDate,
    end_date: query.endDate,
  });
  if (query.interval !== undefined) params.set("interval", query.interval);
  if (query.aggregate !== undefined) params.set("aggregate", query.aggregate);
  const url = `${projDataUrl("trends")}?${params}`;
  return new TrendFrame(await fetchJson<ConstructorParameters<typeof TrendFrame>[0]>(url));
}
