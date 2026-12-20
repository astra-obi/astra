// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { AppContext } from "@astra-obi/client/app-context";
import { html, placeUnder } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import {
  collator, formatCo2, formatHumidity, formatRange, formatTemp, type Issue, issuesOf, rank, type Reading,
  type Room, type TempState, tempState,
} from "./comfort.ts";
import type { LiveReadings } from "./live-readings.ts";

//////////////////////////////////////////////////////////////////////////
// RoomsView
//////////////////////////////////////////////////////////////////////////

/**
 * How some rooms are now, kept live: a header that sums them
 * up, over a bar of how many are in range, too warm, or too
 * cold; the rooms that need attention, worst first, each with
 * what is wrong; then a tile per room, by floor, which opens a
 * popup of its readings with a link to its page.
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
            <p class="astra-overline">${this.#head.overline}</p>
            <h1>${this.#head.title ?? "No rooms"}</h1>
          </header>
          <div class="comfort-none">
            ${icon("door")}
            <h2>No rooms to show</h2>
            <p>No room here is served by equipment in the model.</p>
          </div>
        </div>`;
    }

    const title = html`<h1></h1>`;
    const sub = html`<p class="comfort-sub"></p>`;
    const mix = html`<div class="comfort-mix-wrap"></div>`;
    const attention = html`<div></div>`;
    const tiles = this.#rooms.map((r, i) => new RoomTile(this.#cx, r, `comfort-room-${i}`));
    const update = () => {
      const counts = this.#counts();
      title.textContent = this.#head.title ?? summary(counts);
      sub.textContent = this.#sub(counts);
      mix.replaceChildren(...mixBar(counts));
      attention.replaceChildren(this.#attention());
      for (const t of tiles) t.update(this.#live.reading(t.room), this.#live.isStale(t.room));
    };
    update();
    this.#live.onChange(update);

    return html`
      <div class="comfort">
        ${this.#head.crumbs}
        <header class="comfort-head">
          <p class="astra-overline">${this.#head.overline}</p>
          ${title}
          ${sub}
          ${mix}
        </header>
        <section>
          <h2 class="astra-overline">Needs attention</h2>
          ${attention}
        </section>
        ${this.#floors(tiles)}
      </div>`;
  }

  /** Return how many rooms are in each state now. */
  #counts(): Counts {
    const counts: Counts = { rooms: this.#rooms.length, ok: 0, warm: 0, cold: 0, unknown: 0, issues: 0 };
    for (const room of this.#rooms) {
      const r = this.#live.reading(room);
      counts[r === undefined ? "unknown" : tempState(r)]++;
      if (r !== undefined && issuesOf(r).length > 0) counts.issues++;
    }
    return counts;
  }

  /**
   * Return the line under the title: "24 rooms · 3 floors", or,
   * with a title of its own, what the title would have said.
   */
  #sub(counts: Counts): string {
    const floors = new Set(this.#rooms.map((r) => r.parent?.id)).size;
    return [
      this.#head.title === undefined ? count(counts.rooms, "room", "rooms") : summary(counts),
      floors > 1 && count(floors, "floor", "floors"),
      counts.unknown > 0 && `${counts.unknown} with no reading`,
    ].filter((s) => s !== false).join(" · ");
  }

  /**
   * Return the rooms with issues, worst first, a row each: the
   * room, where it is and what serves it, and what is wrong; or
   * that none has any.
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
    return html`<ul class="comfort-issues">${shown.map((x) => this.#issueRow(x.room, x.r, x.issues))}</ul>`;
  }

  /**
   * Return the row of `room`, which reads `r`, with
   * `issues`.
   */
  #issueRow(room: Room, r: Reading, issues: readonly Issue[]): HTMLElement {
    const where = [room.parent?.name, ...room.assets.map((a) => a.name)].filter((s) => s !== undefined);
    return html`
      <li class="comfort-issue is-${issues[0].kind}">
        <span class="comfort-issue-where">
          <a class="comfort-issue-room" href="${this.#cx.pageUrl(room.space.id)}">${room.space.name}</a>
          <span class="comfort-issue-served">${where.join(" · ")}</span>
        </span>
        <span class="comfort-issue-what">
          ${issues.map((i) => html`
            <span class="is-${i.kind}">
              <strong>${i.reading}</strong>
              <span class="comfort-issue-off">${i.off}</span>
            </span>`)}
        </span>
        <span class="comfort-issue-note">${r.occupied === false && "Unoccupied"}</span>
      </li>`;
  }

  /**
   * Return the room tiles, by the floor, or other space, each
   * is in: under a heading per floor, if more than one.
   */
  #floors(tiles: readonly RoomTile[]): HTMLElement {
    const groups = [...Map.groupBy(tiles, (t) => t.room.parent?.id ?? "")]
      .map(([id, list]) => ({ id, name: list[0].room.parent?.name ?? "Other", list }))
      .sort((a, b) => collator.compare(a.name, b.name));
    const grid = (list: readonly RoomTile[]) => html`<div class="comfort-tiles">${list.map((t) => t.elem)}</div>`;
    if (groups.length === 1) {
      return html`
        <section>
          <h2 class="astra-overline">Rooms</h2>
          ${grid(groups[0].list)}
        </section>`;
    }
    return html`
      <section>
        <h2 class="astra-overline">Floors</h2>
        <div class="comfort-floors">
          ${groups.map((g) => html`
            <div class="comfort-floor">
              <h3>
                ${g.id === "" || g.id === this.#spaceId
                  ? g.name
                  : html`<a href="${this.#cx.pageUrl(g.id)}">${g.name}</a>`}
                <span>${count(g.list.length, "room", "rooms")}</span>
              </h3>
              ${grid(g.list)}
            </div>`)}
        </div>
      </section>`;
  }

  readonly #cx: AppContext;
  readonly #rooms: readonly Room[];
  readonly #live: LiveReadings;
  readonly #head: RoomsHead;
  readonly #spaceId: string | undefined;
}

//////////////////////////////////////////////////////////////////////////
// RoomsHead
//////////////////////////////////////////////////////////////////////////

/** What the header of a `RoomsView` shows. */
export interface RoomsHead {
  /** The breadcrumb above it, if any. */
  crumbs?: HTMLElement;

  /** The small label above the title: "Comfort", "Floor". */
  overline: string;

  /**
   * The title: a space's name. Without one, the title sums up
   * the rooms: "3 rooms need attention".
   */
  title?: string;
}

//////////////////////////////////////////////////////////////////////////
// RoomTile
//////////////////////////////////////////////////////////////////////////

/**
 * A room's tile: its name, temperature and range, tinted by
 * whether it is in range. A button, opening a popup of its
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
    b.dataset.state = state;
    b.classList.toggle("is-stale", stale);
    b.title = STATE_LABELS[state];
    b.replaceChildren(
      html`<span class="comfort-tile-name">${this.room.space.name}</span>`,
      html`<span class="comfort-tile-temp">${formatTemp(r?.temp, r?.unit)}</span>`,
      html`<span class="comfort-tile-range">${r === undefined ? "" : formatRange(r)}</span>`,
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

/** How many rooms are in each state, and have any issue. */
interface Counts {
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

  /** With any issue, of temperature or air. */
  issues: number;
}

/** What each state is called. */
export const STATE_LABELS: Readonly<Record<TempState, string>> = {
  ok: "In range",
  warm: "Too warm",
  cold: "Too cold",
  unknown: "No reading",
};

/**
 * Return what `counts` sum up to: "3 rooms need attention", or
 * "All rooms are comfortable".
 */
function summary(counts: Counts): string {
  if (counts.issues === 0) {
    return counts.unknown === counts.rooms ? "No room readings yet" : "All rooms are comfortable";
  }
  return counts.issues === 1 ? "1 room needs attention" : `${counts.issues} rooms need attention`;
}

/**
 * Return a bar of how many rooms are in each state, a segment
 * each, as wide as its share, then its legend.
 */
function mixBar(counts: Counts): HTMLElement[] {
  const states = (["ok", "warm", "cold", "unknown"] as const).filter((s) => counts[s] > 0);
  return [
    html`
      <div class="comfort-mix">
        ${states.map((s) => html`
          <span data-state="${s}" style="flex: ${counts[s]}" title="${STATE_LABELS[s]}: ${counts[s]}"></span>`)}
      </div>`,
    html`
      <ul class="comfort-legend">
        ${states.map((s) => html`<li data-state="${s}">${counts[s]} ${STATE_LABELS[s].toLowerCase()}</li>`)}
      </ul>`,
  ];
}

/** Return "1 room" or "24 rooms". */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
