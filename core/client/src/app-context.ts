// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Finding, PointVal, TrendQuery } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import type { TypeDefs } from "@astra-obi/shared/type-defs";
import type { AppInfo } from "./app-info.ts";
import { fetchJson } from "./fetch-json.ts";
import { LIVE_INTERVAL, type LiveFeed } from "./live-status.ts";
import { localeFrame, localeVals } from "./locale-temps.ts";
import type { SeriesSource } from "./series.ts";
import type { Session } from "./session.ts";
import { TrendCache } from "./trend-cache.ts";
import { type TrendOpts, trendSource } from "./trend-source.ts";
import { pageUrl, projDataUrl, serverUrl } from "./urls.ts";
import type { UserInfo } from "./user-info.ts";

/** Trend frames cached for every page in this session. */
const trendCache = new TrendCache(fetchFrame);

/**
 * Each source's last values read, for every page in this
 * session, so a page can show them at once (see ValBatch).
 */
const valCache = new Map<string, CachedVals>();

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
// Construction
//////////////////////////////////////////////////////////////////////////

  /** @nodoc Framework use only. */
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
   * any page method can call this. Its temperature points are
   * all in its `meta.localeTempUnit`, and so are their values
   * from `watchVals` and `trends`.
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
   * the page hides; with `opts.pointTypes`, only of the points
   * of those types. If a read fails, call `opts.onFail`, if
   * given, and try again next time.
   *
   * The sources watched with the same point types are read
   * together, in one request, and watchers of the same source
   * share its values; so watch each source a page needs, and
   * Astra reads them all at once. Values read in the last
   * minute, by any page, are passed on at once, while they are
   * read again, so a page shown again shows them with no wait.
   *
   *     cx.watchVals("s.3", (vals) => show(vals), {
   *       pointTypes: ["zone_air_temp_sensor"],
   *       onFail: () => showStale(),
   *     });
   */
  watchVals(sourceId: string, fn: (vals: readonly PointVal[]) => void, opts?: WatchOpts): void {
    if (this.#ended) {
      return;
    }
    const pointTypes = [...new Set(opts?.pointTypes ?? [])].sort();
    const key = pointTypes.join(",");
    let batch = this.#batches.get(key);
    if (batch === undefined) {
      const cacheKey = `${this.#proj.meta.id}\n${key}`;
      batch = new ValBatch(this.#session, pointTypes, cacheKey, this.#abort.signal);
      this.#batches.set(key, batch);
    }
    batch.watch(sourceId, fn, opts?.onFail);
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
    const read = async (query: TrendQuery, signal?: AbortSignal) => {
      const s = signal === undefined ? this.#abort.signal : AbortSignal.any([signal, this.#abort.signal]);
      return localeFrame(this.#session.publishedProj, await trendCache.read(this.#proj, query, s));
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
    for (const b of this.#batches.values()) {
      b.end();
    }
    this.#batches.clear();
  }

  readonly #session: Session;
  readonly #proj: Proj;
  readonly #typeDefs: TypeDefs;
  /**
   * The sources watched, by their point types, comma
   * separated.
   */
  readonly #batches = new Map<string, ValBatch>();
  readonly #abort = new AbortController();
  #ended = false;
}

//////////////////////////////////////////////////////////////////////////
// TrendOpts
//////////////////////////////////////////////////////////////////////////

export type { TrendOpts } from "./trend-source.ts";

//////////////////////////////////////////////////////////////////////////
// WatchOpts
//////////////////////////////////////////////////////////////////////////

/** Options of AppContext.watchVals. */
export interface WatchOpts {
  /**
   * Point types to watch the values of, such as
   * "zone_air_temp_sensor"; every point's if none.
   */
  pointTypes?: readonly string[];

  /** Called with what went wrong each time a read fails. */
  onFail?: (err: unknown) => void;
}

//////////////////////////////////////////////////////////////////////////
// ValBatch
//////////////////////////////////////////////////////////////////////////

/**
 * The sources a context watches with the same point types, read
 * together: as soon as each is first watched, and then every
 * LIVE_INTERVAL, all of them at once, in requests of at most
 * BATCH_MAX_SOURCES sources. Each read goes in `valCache`,
 * and a source first watched with values there at most
 * CACHE_MAX_AGE old starts with those.
 */
class ValBatch {

  /**
   * Ctor, reading through `session`'s project, the points of
   * types `pointTypes`, or every point if none, until `signal`
   * aborts; `cacheKey` names the project and the point types in
   * `valCache`.
   */
  constructor(session: Session, pointTypes: readonly string[], cacheKey: string, signal: AbortSignal) {
    this.#session = session;
    this.#pointTypes = pointTypes;
    this.#cacheKey = cacheKey;
    this.#signal = signal;
  }

  /**
   * Watch source `sourceId`: call `fn` with its values each time
   * they are read, and `onFail`, if given, each time a read
   * fails. Call `fn` at once with its last values, if it has
   * any: read for another watcher, or recent in `valCache`.
   */
  watch(sourceId: string, fn: (vals: readonly PointVal[]) => void, onFail?: (err: unknown) => void): void {
    let w = this.#watches.get(sourceId);
    if (w === undefined) {
      const cached = valCache.get(this.#keyOf(sourceId));
      const recent = cached !== undefined && Date.now() - cached.at <= CACHE_MAX_AGE;
      w = { fns: [], onFails: [], last: recent ? cached.vals : undefined, feed: this.#session.liveStatus.feed() };
      this.#watches.set(sourceId, w);
      this.#readSoon(sourceId);
    }
    if (w.last !== undefined) {
      const last = w.last;
      queueMicrotask(() => {
        if (!this.#signal.aborted) call(fn, last);
      });
    }
    w.fns.push(fn);
    if (onFail !== undefined) {
      w.onFails.push(onFail);
    }
    this.#timer ??= setInterval(() => void this.#read([...this.#watches.keys()]), LIVE_INTERVAL);
  }

  /** Stop reading. */
  end(): void {
    clearInterval(this.#timer);
    for (const w of this.#watches.values()) {
      w.feed.end();
    }
    this.#watches.clear();
  }

  /**
   * Read source `sourceId` soon, with every other source first
   * watched until then: all those watched one after another,
   * as a page starts, in one read.
   */
  #readSoon(sourceId: string): void {
    this.#fresh.add(sourceId);
    if (this.#fresh.size > 1) {
      return;
    }
    queueMicrotask(() => {
      const ids = [...this.#fresh];
      this.#fresh.clear();
      void this.#read(ids);
    });
  }

  /** Read the values of sources `ids`, and pass them on. */
  async #read(ids: readonly string[]): Promise<void> {
    const reads = [];
    for (let i = 0; i < ids.length; i += BATCH_MAX_SOURCES) {
      reads.push(this.#readSome(ids.slice(i, i + BATCH_MAX_SOURCES)));
    }
    await Promise.all(reads);
  }

  /**
   * Read the values of sources `ids` in one request, and pass
   * each source's on to its watchers: none, for a source with
   * no points of the types read. A failed read goes to the
   * watchers of every source in it.
   */
  async #readSome(ids: readonly string[]): Promise<void> {
    const params = new URLSearchParams({ source_ids: ids.join(",") });
    if (this.#pointTypes.length > 0) {
      params.set("point_types", this.#pointTypes.join(","));
    }
    let vals: PointVal[];
    try {
      const published = await fetchJson<PointVal[]>(`${projDataUrl("vals")}?${params}`, { signal: this.#signal });
      vals = localeVals(this.#session.publishedProj, published);
    } catch (err) {
      for (const id of ids) {
        const w = this.#watches.get(id);
        if (w !== undefined && !this.#signal.aborted) {
          w.feed.fail(err);
          for (const f of w.onFails) call(f, err);
        }
      }
      return;
    }
    const bySource = new Map<string, PointVal[]>();
    for (const v of vals) {
      const sourceId = v.id.slice(0, v.id.lastIndexOf("."));
      let list = bySource.get(sourceId);
      if (list === undefined) {
        list = [];
        bySource.set(sourceId, list);
      }
      list.push(v);
    }
    for (const id of ids) {
      const w = this.#watches.get(id);
      if (w !== undefined && !this.#signal.aborted) {
        w.last = bySource.get(id) ?? [];
        valCache.set(this.#keyOf(id), { vals: w.last, at: Date.now() });
        w.feed.ok();
        for (const f of w.fns) call(f, w.last);
      }
    }
  }

  /** Return source `sourceId`'s key in `valCache`. */
  #keyOf(sourceId: string): string {
    return `${this.#cacheKey}\n${sourceId}`;
  }

  /** Session whose project's values are read. */
  readonly #session: Session;

  /** Names the project and point types in `valCache`. */
  readonly #cacheKey: string;

  /** Point types to read the values of; all if none. */
  readonly #pointTypes: readonly string[];

  /**
   * Aborts when the context ends: reads stop, and none is
   * passed on.
   */
  readonly #signal: AbortSignal;

  /** Who watches each source, by source id. */
  readonly #watches = new Map<string, SourceWatch>();

  /** Sources watched and not yet read, to be read soon. */
  readonly #fresh = new Set<string>();

  /** Timer reading every source watched, each LIVE_INTERVAL. */
  #timer: ReturnType<typeof setInterval> | undefined;
}

/**
 * The watchers of one source's values, its last values, and the
 * feed reporting each read of it to the live status.
 */
interface SourceWatch {
  /** Called with its values on each read. */
  fns: ((vals: readonly PointVal[]) => void)[];

  /** Called with what went wrong on each failed read. */
  onFails: ((err: unknown) => void)[];

  /** Its values in the last read that worked, if any. */
  last: readonly PointVal[] | undefined;

  /** Reports each read of it to the live status. */
  feed: LiveFeed;
}

/**
 * The most sources one request reads the values of, so its URL
 * stays short.
 */
const BATCH_MAX_SOURCES = 100;

/** A source's values in `valCache`, and when read. */
interface CachedVals {
  /** Its values. */
  vals: readonly PointVal[];

  /** When they were read, in ms. */
  at: number;
}

/**
 * How old values in `valCache` may be, in ms, to show while
 * they are read again: about how often a source is polled, so
 * they are seldom far behind.
 */
const CACHE_MAX_AGE = 60_000;

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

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
