// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "@astra-obi/client/app-context";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import {
  collator, formatCo2, formatHumidity, formatPct, formatRange, formatTemp, type Issue, issuesOf, rank, type Reading,
  type Rollup, type Room, STATE_LABELS, type TempState, tempHeat, tempState,
} from "./comfort.ts";
import type { LiveReadings } from "./live-readings.ts";
import { type Counts, SummaryBoxes } from "./summary-boxes.ts";

//////////////////////////////////////////////////////////////////////////
// RoomsView
//////////////////////////////////////////////////////////////////////////

/**
 * How some rooms are, kept live: a header that sums them up,
 * over a row of summary boxes, of their comfort score today
 * and over the last 7 days, how many are in range now, and how
 * much of their equipment is reporting; the rooms that need
 * attention, worst first, each with what is wrong; then a tile
 * per room, by floor, which opens a popup of its readings with
 * a link to its page.
 *
 * The Comfort home shows every room; a floor's page, or a
 * building's, the rooms inside it.
 */
export class RoomsView {

  /**
   * Make the view of `rooms`, read by `live`. `head` says what
   * the header shows; `spaceId` is the space shown, if any, so
   * its own floor's heading is not a link to itself.
   */
  constructor(cx: AppContext, rooms: readonly Room[], live: LiveReadings, head: RoomsHead, spaceId?: string) {
    this.#cx = cx;
    this.#rooms = rooms;
    this.#live = live;
    this.#head = head;
    this.#spaceId = spaceId;
  }

  /** Return the view, which keeps itself live. */
  render(): HTMLElement {
    if (this.#rooms.length === 0) {
      return html`
        <div class="comfort">
          ${this.#head.crumbs}
          <header class="comfort-head">
            ${this.#titleOf(this.#head.title ?? "No rooms")}
          </header>
          <div class="comfort-none">
            ${icon("door")}
            <h2>No rooms to show</h2>
            <p>No room here is served by equipment in the model.</p>
          </div>
        </div>`;
    }

    const sub = this.#sub();
    const boxes = new SummaryBoxes(this.#cx, this.#rooms, this.#live, this.#spaceId, (r) => this.#showFloorScores(r));
    const attention = html`<div></div>`;
    const tiles = this.#rooms.map((r, i) => new RoomTile(this.#cx, r, `comfort-room-${i}`));
    const update = () => {
      const counts = this.#counts();
      boxes.update(counts);
      attention.replaceChildren(this.#attention());
      for (const t of tiles) t.update(this.#live.reading(t.room), this.#live.isStale(t.room));
    };
    update();
    this.#update = update;
    this.#live.onChange(update);

    return html`
      <div class="comfort">
        ${this.#head.crumbs}
        <header class="comfort-head">
          ${this.#titleOf(this.#head.title ?? count(this.#rooms.length, "room", "rooms"))}
          ${sub && html`<p class="comfort-sub">${sub}</p>`}
        </header>
        ${boxes.elem}
        <section>
          <h2 class="astra-overline">Needs attention</h2>
          ${attention}
        </section>
        ${this.#floors(tiles)}
      </div>`;
  }

  /**
   * Return the title `text`, under the overline or after the
   * icon, if the head has one.
   */
  #titleOf(text: string): HTMLElement[] {
    const { overline, icon } = this.#head;
    return [
      ...(overline === undefined ? [] : [html`<p class="astra-overline">${overline}</p>`]),
      html`<div class="space-title">${icon}<h1>${text}</h1></div>`,
    ];
  }

  /** Return how many rooms are in each state now. */
  #counts(): Counts {
    const counts: Counts = { rooms: this.#rooms.length, ok: 0, warm: 0, cold: 0, unknown: 0 };
    for (const room of this.#rooms) {
      const r = this.#live.reading(room);
      counts[r === undefined ? "unknown" : tempState(r)]++;
    }
    return counts;
  }

  /**
   * Return the line under the title, of what the page covers:
   * "On 3 floors" under "36 rooms"; "12 rooms", or "36 rooms on
   * 3 floors", under a space's name; or "" if there is nothing
   * more to say.
   */
  #sub(): string {
    const n = new Set(this.#rooms.map((r) => r.parent?.id)).size;
    const floors = count(n, "floor", "floors");
    if (this.#head.title === undefined) {
      return n > 1 ? `On ${floors}` : "";
    }
    const rooms = count(this.#rooms.length, "room", "rooms");
    return n > 1 ? `${rooms} on ${floors}` : rooms;
  }

  /**
   * Return the rooms with issues, worst first, a row each: the
   * room, where it is and what serves it, and what is wrong; or
   * that none has any. Only the first few show, with a button to
   * show the rest, until it is pressed again.
   */
  #attention(): HTMLElement {
    const shown = this.#rooms.flatMap((room) => {
      const r = this.#live.reading(room);
      const issues = r === undefined ? [] : issuesOf(r);
      return r === undefined || issues.length === 0 ? [] : [{ room, r, issues }];
    }).sort((a, b) => rank(b.r, b.issues) - rank(a.r, a.issues));
    if (shown.length === 0) {
      return html`
        <p class="comfort-ok">
          ${icon("circle-check")}
          No comfort issues right now
        </p>`;
    }
    const rows = this.#showAll ? shown : shown.slice(0, ATTENTION_ROWS);
    const more = shown.length - ATTENTION_ROWS;
    const toggle = html`
      <button type="button" class="comfort-more">
        ${this.#showAll ? "Show fewer" : `Show ${more} more`}
      </button>`;
    toggle.addEventListener("click", () => {
      this.#showAll = !this.#showAll;
      this.#update?.();
    });
    return html`
      <div>
        <ul class="comfort-issues">${rows.map((x) => this.#issueRow(x.room, x.r, x.issues))}</ul>
        ${more > 0 && toggle}
      </div>`;
  }

  /**
   * Return the row of `room`, which reads `r`, with `issues`:
   * one line, of the room, what is wrong, where it is and what
   * serves it, and whether it is empty.
   */
  #issueRow(room: Room, r: Reading, issues: readonly Issue[]): HTMLElement {
    const where = [room.parent?.name, ...room.assets.map((a) => a.name)].filter((s) => s !== undefined);
    return html`
      <li class="comfort-issue is-${issues[0].kind}">
        <a class="comfort-issue-room" href="${this.#cx.pageUrl(room.space.id)}" title="${room.space.name}">
          ${room.space.name}
        </a>
        <span class="comfort-issue-what">
          ${issues.map((i) => html`
            <span class="is-${i.kind}">
              <strong>${i.reading}</strong>
              <span class="comfort-issue-off">${i.off}</span>
            </span>`)}
        </span>
        <span class="comfort-issue-served" title="${where.join(" · ")}">${where.join(" · ")}</span>
        <span class="comfort-issue-note">${r.occupied === false && "Unoccupied"}</span>
      </li>`;
  }

  /**
   * Return the room tiles, by the floor, or other space, each
   * is in: a section per floor, a line apart, headed by its
   * name and how many rooms it has, and at the right its
   * comfort score today, if more than one; under a heading with
   * the key to the tiles' colors.
   */
  #floors(tiles: readonly RoomTile[]): HTMLElement {
    const groups = [...Map.groupBy(tiles, (t) => t.room.parent?.id ?? "")]
      .map(([id, list]) => ({ id, name: list[0].room.parent?.name ?? "Other", list }))
      .sort((a, b) => collator.compare(a.name, b.name));
    const grid = (list: readonly RoomTile[]) => html`<div class="comfort-tiles">${list.map((t) => t.elem)}</div>`;
    const head = (title: string) => html`
      <div class="comfort-floors-head">
        <h2 class="astra-overline">${title}</h2>
        ${heatKey()}
      </div>`;
    if (groups.length === 1) {
      return html`<section>${head("Rooms")}${grid(groups[0].list)}</section>`;
    }
    return html`
      <section>
        ${head("Floors")}
        <div class="comfort-floors">
          ${groups.map((g) => {
            const score = html`<span></span>`;
            this.#floorScores.set(g.id, score);
            return html`
              <div class="comfort-floor">
                <div class="comfort-floor-head">
                  <h3>
                    ${g.id === "" || g.id === this.#spaceId
                      ? g.name
                      : html`<a href="${this.#cx.pageUrl(g.id)}">${g.name}</a>`}
                  </h3>
                  <span class="comfort-floor-meta">${count(g.list.length, "room", "rooms")}${score}</span>
                </div>
                ${grid(g.list)}
              </div>`;
          })}
        </div>
      </section>`;
  }

  /** Show each floor's comfort score today, from `rollup`. */
  #showFloorScores(rollup: Rollup): void {
    for (const f of rollup.floors) {
      const elem = this.#floorScores.get(f.id);
      if (elem !== undefined) {
        elem.replaceChildren(...(f.today.pct === null ? [] : [" · ", html`<strong>${formatPct(f.today)}</strong>`, " comfort today"]));
        elem.title = "The share of occupied time today the floor's rooms were in range";
      }
    }
  }

  readonly #cx: AppContext;
  readonly #rooms: readonly Room[];
  readonly #live: LiveReadings;
  readonly #head: RoomsHead;
  readonly #spaceId: string | undefined;

  /** Whether every room that needs attention shows. */
  #showAll = false;

  /** Show how the rooms are now, once rendered. */
  #update: (() => void) | undefined;

  /** Where each floor's score shows, by floor id. */
  readonly #floorScores = new Map<string, HTMLElement>();
}

//////////////////////////////////////////////////////////////////////////
// RoomsHead
//////////////////////////////////////////////////////////////////////////

/** What the header of a `RoomsView` shows. */
export interface RoomsHead {
  /** The breadcrumb above it, if any. */
  crumbs?: HTMLElement;

  /** The small label above the title, if any: "Comfort". */
  overline?: string;

  /**
   * The icon before the title, if any: that of the type of
   * space it is.
   */
  icon?: HTMLElement;

  /**
   * The title: a space's name. Without one, the title is how
   * many rooms there are: "36 rooms".
   */
  title?: string;
}

//////////////////////////////////////////////////////////////////////////
// RoomTile
//////////////////////////////////////////////////////////////////////////

/**
 * A room's tile: its name, then its temperature, tinted like a
 * heatmap, by how far out of range it is; neutral in range, so
 * only a room out of range draws the eye; a dot if its air is
 * out of range. A button, opening a popup of its
 * readings and what serves it, with a link to its page. It is
 * updated in place, so an open popup stays open as values
 * change.
 */
class RoomTile {

  /** Make the tile of `room`, its popup's id `id`. */
  constructor(cx: AppContext, room: Room, id: string) {
    this.room = room;
    this.#button = html`<button type="button" class="comfort-tile" popovertarget="${id}"></button>`;
    this.#body = html`<dl class="comfort-popup-body"></dl>`;
    const served = room.assets.map((a) => a.name).join(", ");
    const popup = html`
      <div id="${id}" class="comfort-popup" popover>
        <div class="comfort-popup-head">
          <span>${room.space.name}</span>
          <span class="comfort-popup-state"></span>
        </div>
        ${this.#body}
        <div class="comfort-popup-foot">
          <span title="${served}">Served by ${served}</span>
          <a href="${cx.pageUrl(room.space.id)}">Open room ${icon("arrow-right")}</a>
        </div>
      </div>`;
    this.#state = popup.querySelector(".comfort-popup-state")!;
    placeUnder(popup, this.#button, "left");
    this.elem = html`<div>${this.#button}${popup}</div>`;
  }

  /** The room. */
  readonly room: Room;

  /** The tile, and its popup. */
  readonly elem: HTMLElement;

  /**
   * Show reading `r`, or none yet if `undefined`; dimmed if
   * `stale`.
   */
  update(r: Reading | undefined, stale: boolean): void {
    const state: TempState = r === undefined ? "unknown" : tempState(r);
    const b = this.#button;
    const heat = r === undefined ? undefined : tempHeat(r);
    const air = r !== undefined && issuesOf(r).some((i) => i.kind !== "warm" && i.kind !== "cold");
    b.dataset.heat = heat === undefined ? "none" : String(heat);
    b.classList.toggle("is-stale", stale);
    b.title = `${this.room.space.name}: ${STATE_LABELS[state]}${air ? ", air out of range" : ""}`;
    b.replaceChildren(
      html`<span class="comfort-tile-name">${this.room.space.name}</span>`,
      html`<span class="comfort-tile-temp">${formatTemp(r?.temp, r?.unit)}</span>`,
      ...(air ? [html`<span class="comfort-tile-air"></span>`] : []),
    );
    this.#state.dataset.state = state;
    this.#state.textContent = STATE_LABELS[state];
    const row = (label: string, value: string) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;
    this.#body.replaceChildren(
      row("Temperature", formatTemp(r?.temp, r?.unit)),
      row("Setpoints", r === undefined ? "–" : formatRange(r)),
      ...(r?.humidity === undefined ? [] : [row("Humidity", formatHumidity(r.humidity))]),
      ...(r?.co2 === undefined ? [] : [row("CO₂", formatCo2(r.co2))]),
      ...(r?.occupied === undefined ? [] : [row("Occupancy", r.occupied ? "Occupied" : "Unoccupied")]),
    );
  }

  readonly #button: HTMLElement;
  readonly #body: HTMLElement;
  readonly #state: HTMLElement;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/**
 * Return the key to the tiles' colors: the heatmap's steps,
 * from too cold to too warm; a tile with no reading; and the
 * dot of an air issue.
 */
function heatKey(): HTMLElement {
  return html`
    <span class="comfort-key" aria-hidden="true">
      <span>Too cold</span>
      <span class="comfort-key-scale">
        ${[-3, -2, -1, 0, 1, 2, 3].map((h) => html`<span data-heat="${h}"></span>`)}
      </span>
      <span>Too warm</span>
      <span class="comfort-key-none">No reading</span>
      <span class="comfort-key-air">Air out of range</span>
    </span>`;
}

/** The most rooms that need attention to show at first. */
const ATTENTION_ROWS = 5;

/** Return "1 room" or "24 rooms". */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
