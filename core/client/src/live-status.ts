// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// LiveStatus
//////////////////////////////////////////////////////////////////////////

/**
 * @nodoc The state of the live values the UI is reading, for the
 * shell's live indicator: whether any are being read, when they
 * were last read, and whether reads are failing. Each source
 * being read reports to it through a `LiveFeed`; the session
 * holds one for every page.
 */
export class LiveStatus {

  /**
   * Return a feed for one more source being read, which counts
   * until it ends.
   */
  feed(): LiveFeed {
    const feed = new LiveFeed(this);
    this.#feeds.add(feed);
    this.changed();
    return feed;
  }

  /** Whether any values are being read. */
  get active(): boolean {
    return this.#feeds.size > 0;
  }

  /** How many sources are being read. */
  get count(): number {
    return this.#feeds.size;
  }

  /** How many sources being read failed their last read. */
  get failing(): number {
    return [...this.#feeds].filter((f) => f.error !== undefined).length;
  }

  /**
   * When values being read were last read, in ms since the
   * epoch; undefined if none has been read yet.
   */
  get lastRead(): number | undefined {
    const times = [...this.#feeds].flatMap((f) => f.lastRead ?? []);
    return times.length === 0 ? undefined : Math.max(...times);
  }

  /** What went wrong in a failing read, while any is failing. */
  get error(): string | undefined {
    return [...this.#feeds].find((f) => f.error !== undefined)?.error;
  }

  /** Call `fn` each time any of the above changes. */
  onChange(fn: () => void): void {
    this.#fns.push(fn);
  }

  /** @nodoc Tell the watchers the state changed; feeds call this. */
  changed(): void {
    for (const fn of this.#fns) {
      try {
        fn();
      } catch (err) {
        console.error("astra: live status watcher failed", err);
      }
    }
  }

  /** @nodoc Stop counting `feed`; LiveFeed.end calls this. */
  remove(feed: LiveFeed): void {
    if (this.#feeds.delete(feed)) {
      this.changed();
    }
  }

  readonly #feeds = new Set<LiveFeed>();
  readonly #fns: (() => void)[] = [];
}

//////////////////////////////////////////////////////////////////////////
// LiveFeed
//////////////////////////////////////////////////////////////////////////

/** @nodoc One source being read, reporting each read to its LiveStatus. */
export class LiveFeed {

  /** Ctor: use LiveStatus.feed. */
  constructor(status: LiveStatus) {
    this.#status = status;
  }

  /** When this source was last read, in ms; undefined if not yet. */
  lastRead: number | undefined;

  /** What went wrong in its last read, if it failed. */
  error: string | undefined;

  /** Report a read that worked. */
  ok(): void {
    this.lastRead = Date.now();
    this.error = undefined;
    this.#status.changed();
  }

  /** Report a read that failed with `err`. */
  fail(err: unknown): void {
    this.error = err instanceof Error ? err.message : String(err);
    this.#status.changed();
  }

  /** Stop reading this source: it no longer counts. */
  end(): void {
    this.#status.remove(this);
  }

  readonly #status: LiveStatus;
}

/** How often live values are read again, in ms. */
export const LIVE_INTERVAL = 10_000;
