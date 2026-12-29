// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { byName } from "@astra-obi/shared/by-name";
import type { Asset } from "@astra-obi/shared/model";
import { ianaTz } from "@astra-obi/shared/tz";
import type { AppContext } from "@astra-obi/client/app-context";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import {
  type DayScore, type FloorScore, formatPct, issuesOf, rank, type Rollup, type Room, type Score,
  STATE_LABELS, type TempState,
} from "./comfort.ts";
import type { LiveReadings } from "./live-readings.ts";

//////////////////////////////////////////////////////////////////////////
// SummaryBoxes
//////////////////////////////////////////////////////////////////////////

/**
 * The boxes that sum up some rooms, in a row: their comfort
 * score today, and over the last 7 days, from the Comfort
 * server's rollup; and how many are in range now, and how much
 * of their equipment is reporting, from live readings. They
 * form one band, each its label, a figure, maybe with a small
 * chart beside it, and a short line; each is a button,
 * opening a popup of its details.
 *
 * The page does not wait for the rollup: the two score boxes
 * fill in when it comes, and again every few minutes.
 */
export class SummaryBoxes {

  /**
   * Make the boxes of `rooms`, read by `live`: the rooms in
   * space `spaceId`, or every room if `undefined`. `onRollup` is
   * called with each rollup read, for others to show from it.
   */
  constructor(
    cx: AppContext,
    rooms: readonly Room[],
    live: LiveReadings,
    spaceId: string | undefined,
    onRollup?: (rollup: Rollup) => void,
  ) {
    this.#cx = cx;
    this.#onRollup = onRollup;
    this.#rooms = rooms;
    this.#live = live;
    this.#spaceId = spaceId;
    this.#equipment = equipmentOf(rooms);
    this.#today = new Box("comfort-box-today", "Comfort today", "left");
    this.#week = new Box("comfort-box-week", "Last 7 days", "left");
    this.#now = new Box("comfort-box-now", "Rooms now", "right");
    this.#reporting = new Box("comfort-box-reporting", "Equipment reporting", "right");
    this.elem = html`
      <div class="comfort-boxes">
        ${this.#today.elem}
        ${this.#week.elem}
        ${this.#now.elem}
        ${this.#reporting.elem}
      </div>`;
    this.#showScores(undefined);
    void this.#readScores();
  }

  /** The row of boxes. */
  readonly elem: HTMLElement;

  /** Show how the rooms are now, `counts` of them by state. */
  update(counts: Counts): void {
    this.#showNow(counts);
    this.#showReporting();
  }

  /**
   * Read the rollup, and show it; then read it again every few
   * minutes, while the boxes are on the page.
   */
  async #readScores(): Promise<void> {
    const query = this.#spaceId === undefined ? "" : `?space=${encodeURIComponent(this.#spaceId)}`;
    let wait = REFRESH;
    try {
      const rollup = await this.#cx.fetchJson<Rollup>(`/rollup${query}`);
      this.#showScores(rollup);
      this.#onRollup?.(rollup);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      this.#showScores(null);
      wait = RETRY;
    }
    setTimeout(() => {
      if (this.elem.isConnected) void this.#readScores();
    }, wait);
  }

  /**
   * Show the comfort scores of `rollup`; while it is being read,
   * `undefined`; if it can't be, `null`.
   */
  #showScores(rollup: Rollup | null | undefined): void {
    if (rollup == null) {
      const sub = rollup === undefined ? "Working it out…" : "Can't read trends right now";
      const note = rollup === undefined
        ? "Comfort is reading the rooms' trends."
        : "Comfort could not read the rooms' trends. It tries again in a minute.";
      for (const box of [this.#today, this.#week]) {
        box.show({ value: "–", line: sub, loading: rollup === undefined });
        box.details("", [html`<p>${note}</p>`], "");
      }
      return;
    }

    const floors = rollup.floors.length > 1 ? rollup.floors : [];
    const tz = ianaTz(this.#cx.proj().meta.tz);
    const at = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz }).format(rollup.at);

    this.#today.show({
      value: formatPct(rollup.today),
      line: rollup.today.pct === null ? "No occupied time yet" : (versus(rollup.today, rollup.week) ?? IN_RANGE),
    });
    this.#today.details(`Updated ${at}`, [
      html`<p>The share of occupied time the rooms have spent in range today, so far.</p>`,
      ...this.#floorRows(floors, (f) => f.today),
    ], "Trends run about an hour behind");

    const first = dayName(rollup.days[0].date, "weekday");
    const last = dayName(rollup.days[rollup.days.length - 1].date, "weekday");
    this.#week.show(rollup.week.pct === null
      ? { value: "–", line: "No occupied time all week" }
      : { value: formatPct(rollup.week), chart: daySpark(rollup.days), line: `average, ${first}–${last}` });
    this.#week.details("", [
      html`<p>The share of occupied time the rooms spent in range on each of the last 7 days.</p>`,
      html`
        <dl>
          ${rollup.days.toReversed().map((d) => row(dayName(d.date, "short"), formatPct(d)))}
        </dl>`,
      ...this.#floorRows(floors, (f) => f.week),
    ], "Past days are worked out once a day");
  }

  /**
   * Return a list of `floors`, by floor, each with the score
   * `scoreOf` gives it; nothing if there are none.
   */
  #floorRows(floors: readonly FloorScore[], scoreOf: (f: FloorScore) => Score): HTMLElement[] {
    if (floors.length === 0) {
      return [];
    }
    return [
      html`<h3>By floor</h3>`,
      html`<dl>${floors.map((f) => row(this.#link(f.id, f.name), formatPct(scoreOf(f))))}</dl>`,
    ];
  }

  /** Show how many rooms, `counts` of them, are in range now. */
  #showNow(counts: Counts): void {
    const states = (["ok", "warm", "cold", "unknown"] as const).filter((s) => counts[s] > 0);
    this.#now.show({
      value: String(counts.ok),
      of: String(counts.rooms),
      line: html`
        <span class="comfort-box-legend">
          ${states.map((s) => html`<span class="comfort-dot" data-state="${s}">${counts[s]} ${SHORT_LABELS[s]}</span>`)}
        </span>`,
    });
    const worst = this.#rooms.flatMap((room) => {
      const r = this.#live.reading(room);
      const issues = r === undefined ? [] : issuesOf(r);
      return r === undefined || issues.length === 0 ? [] : [{ room, issues, rank: rank(r, issues) }];
    }).sort((a, b) => b.rank - a.rank).slice(0, WORST);
    this.#now.details("", [
      html`
        <dl>
          ${states.map((s) => row(html`<span class="comfort-dot" data-state="${s}">${STATE_LABELS[s]}</span>`, String(counts[s])))}
        </dl>`,
      ...(worst.length === 0 ? [] : [
        html`<h3>Worst now</h3>`,
        html`<dl>${worst.map((w) => row(this.#link(w.room.space.id, w.room.space.name), w.issues[0].reading))}</dl>`,
      ]),
    ], "");
  }

  /** Show how much of the rooms' equipment is reporting now. */
  #showReporting(): void {
    const total = this.#equipment.length;
    if (total === 0) {
      this.#reporting.show({ value: "–", line: "No equipment to read" });
      this.#reporting.details("", [html`<p>No equipment serving these rooms has points to read.</p>`], "");
      return;
    }
    const silent = this.#equipment.filter((e) => !e.sourceIds.some((id) => this.#live.isReporting(id)));
    this.#reporting.show({
      value: String(total - silent.length),
      of: String(total),
      line: silent.length === 0
        ? html`<span class="comfort-box-note is-ok">${icon("check")}All reporting</span>`
        : `${silent.length} not reporting`,
    });
    this.#reporting.details("", silent.length === 0
      ? [html`<p>All the equipment serving these rooms is reporting.</p>`]
      : [
        html`<p>Equipment with no good value in its last read, and the room it serves:</p>`,
        html`<dl>${silent.slice(0, SILENT).map((e) => row(e.asset.name, this.#link(e.room.space.id, e.room.space.name)))}</dl>`,
        ...(silent.length > SILENT ? [html`<p>And ${silent.length - SILENT} more.</p>`] : []),
      ], "");
  }

  /**
   * Return a link to the page of space `id`, named `name`; or
   * the name alone, for the space shown.
   */
  #link(id: string, name: string): HTMLElement {
    return id === this.#spaceId ? html`<span>${name}</span>` : html`<a href="${this.#cx.pageUrl(id)}">${name}</a>`;
  }

  readonly #cx: AppContext;
  readonly #rooms: readonly Room[];
  readonly #live: LiveReadings;
  readonly #spaceId: string | undefined;
  readonly #onRollup: ((rollup: Rollup) => void) | undefined;
  readonly #equipment: readonly Equipment[];
  readonly #today: Box;
  readonly #week: Box;
  readonly #now: Box;
  readonly #reporting: Box;
}

//////////////////////////////////////////////////////////////////////////
// Counts
//////////////////////////////////////////////////////////////////////////

/** How many rooms are in each state. */
export interface Counts {
  /** Every room. */
  rooms: number;

  /** In range. */
  ok: number;

  /** Too warm. */
  warm: number;

  /** Too cold. */
  cold: number;

  /** With no temperature, or no range, to tell. */
  unknown: number;
}

//////////////////////////////////////////////////////////////////////////
// Box
//////////////////////////////////////////////////////////////////////////

/**
 * One summary box: a button showing its label, a figure, maybe
 * with a small chart beside it, and a short line, which opens
 * a popup of its details. It is updated in place, so an open
 * popup stays open.
 */
class Box {

  /**
   * Make the box called `label`, its popup's id `id`, the popup
   * aligned to the box's `align` edge.
   */
  constructor(id: string, label: string, align: "left" | "right") {
    const button = html`
      <button type="button" class="comfort-box" popovertarget="${id}">
        <span class="astra-overline">${label}</span>
        ${icon("chevron-down")}
        ${this.#main}
        ${this.#line}
      </button>`;
    const popup = html`
      <div id="${id}" class="comfort-popup comfort-box-popup" popover>
        <div class="comfort-popup-head">
          <span>${label}</span>
          ${this.#note}
        </div>
        ${this.#body}
        ${this.#foot}
      </div>`;
    placeUnder(popup, button, align);
    this.#button = button;
    this.elem = html`<div>${button}${popup}</div>`;
  }

  /** The box, and its popup. */
  readonly elem: HTMLElement;

  /** Show `look` in the box. */
  show(look: BoxLook): void {
    this.#button.classList.toggle("is-loading", look.loading ?? false);
    const of = look.of === undefined ? [] : [html`<span>/ ${look.of}</span>`];
    this.#main.replaceChildren(
      html`<span class="comfort-box-value">${look.value}${of}</span>`,
      ...(look.chart === undefined ? [] : [look.chart]),
    );
    this.#line.replaceChildren(...(look.line == null ? [] : [look.line]));
  }

  /**
   * Show the popup's `note`, beside its title, its `body`, and
   * `foot`, under it; no foot if it is empty.
   */
  details(note: string, body: readonly HTMLElement[], foot: string): void {
    this.#note.textContent = note;
    this.#body.replaceChildren(...body);
    this.#foot.textContent = foot;
    this.#foot.hidden = foot === "";
  }

  readonly #button: HTMLElement;
  readonly #main = html`<span class="comfort-box-main"></span>`;
  readonly #line = html`<span class="comfort-box-line"></span>`;
  readonly #note = html`<span class="comfort-popup-note"></span>`;
  readonly #body = html`<div class="comfort-popup-body"></div>`;
  readonly #foot = html`<div class="comfort-popup-foot"></div>`;
}

/** What a summary box shows. */
interface BoxLook {
  /** Its figure: "86%", "33". */
  value: string;

  /** What its figure is out of, shown smaller after it: "37". */
  of?: string;

  /** A small chart beside its figure, if any. */
  chart?: HTMLElement;

  /** The short line under it, if any. */
  line?: string | HTMLElement | null;

  /** Whether it is waiting for its figure, and so quieter. */
  loading?: boolean;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Equipment serving some rooms, and what of it they read. */
interface Equipment {
  /** The equipment. */
  asset: Asset;

  /** The sources of it that rooms read points of. */
  sourceIds: string[];

  /** The first room it serves. */
  room: Room;
}

/**
 * Return the equipment serving `rooms` that they read points
 * of, by name.
 */
function equipmentOf(rooms: readonly Room[]): Equipment[] {
  const byId = new Map<string, Equipment>();
  for (const room of rooms) {
    for (const asset of room.assets) {
      const sourceIds = asset.sourceIds.filter((id) => room.sourceIds.includes(id));
      if (sourceIds.length > 0 && !byId.has(asset.id)) {
        byId.set(asset.id, { asset, sourceIds, room });
      }
    }
  }
  return [...byId.values()].sort((a, b) => byName(a.asset, b.asset));
}

/**
 * Return a small bar chart of `days`, a bar each, as tall as
 * its score out of 100; a gap for a day nothing was counted.
 */
function daySpark(days: readonly DayScore[]): HTMLElement {
  return html`
    <span class="comfort-spark" aria-hidden="true">
      ${days.map((d) => html`
        <span title="${dayName(d.date, "short")}: ${formatPct(d)}">
          <span style="height: ${d.pct ?? 0}%"></span>
        </span>`)}
    </span>`;
}

/**
 * Return how score `today` compares to score `week`: "▼ 10 pts
 * vs last 7 days"; `null` unless both counted anything.
 */
function versus(today: Score, week: Score): HTMLElement | null {
  if (today.pct === null || week.pct === null) {
    return null;
  }
  const d = Math.round(today.pct - week.pct);
  return html`
    <span class="comfort-box-note">
      ${d !== 0 && icon(d > 0 ? "arrow-narrow-up" : "arrow-narrow-down")}
      ${d === 0 ? "Same as last 7 days" : `${Math.abs(d)} pts vs last 7 days`}
    </span>`;
}

/**
 * Return date `date`, "2026-12-21", as a weekday: "Mon" if
 * `weekday`; "Mon, Dec 21" if `short`.
 */
function dayName(date: string, style: "weekday" | "short"): string {
  const opts: Intl.DateTimeFormatOptions = style === "weekday"
    ? { weekday: "short", timeZone: "UTC" }
    : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" };
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, opts);
}

/** Return a row of a details list: `label`, then `val`. */
function row(label: string | HTMLElement, val: string | HTMLElement): HTMLElement {
  return html`<div><dt>${label}</dt><dd>${val}</dd></div>`;
}

/** What a comfort score is a share of. */
const IN_RANGE = "of occupied time in range";

/** What each state is called, in a box's short legend. */
const SHORT_LABELS: Readonly<Record<TempState, string>> = {
  ok: "in range",
  warm: "warm",
  cold: "cold",
  unknown: "no reading",
};

/** How often to read the rollup again: 10 minutes. */
const REFRESH = 10 * 60_000;

/** How soon to try again after a read fails: 1 minute. */
const RETRY = 60_000;

/** The most rooms to list as worst now. */
const WORST = 5;

/** The most silent equipment to list. */
const SILENT = 8;
