// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// LivePoints: a source's Points section: a table of its points,
// with their values, which update() reads again
//
// EntityPage loads it, renders it, and calls update() on a timer
// while the page is on the screen.
//

import type { Point, PointVal } from "@astra-obi/shared/model";
import { el } from "@astra-obi/client/dom";
import { fetchJson } from "@astra-obi/client/fetch-json";
import { projDataUrl } from "@astra-obi/client/urls";

export class LivePoints {
  /** The query naming the source, for the points and values. */
  readonly #query: string;

  /** The source's points. */
  readonly #points: Point[];

  /** The values last read. */
  #values: PointVal[];

  /** A value cell per point, by id, for update() to fill in. */
  #cells = new Map<string, HTMLElement>();

  /** The line saying when the values were last read. */
  #status: HTMLElement | undefined;

  /** Ctor; load() makes one. */
  private constructor(query: string, points: Point[], values: PointVal[]) {
    this.#query = query;
    this.#points = points;
    this.#values = values;
  }

  /**
   * Return source `sourceId`'s points, with their values, read
   * now.
   */
  static async load(sourceId: string): Promise<LivePoints> {
    const query = `?source_id=${encodeURIComponent(sourceId)}`;
    const [points, values] = await Promise.all([
      fetchJson<Point[]>(projDataUrl("points") + query),
      fetchJson<PointVal[]>(projDataUrl("values") + query),
    ]);
    return new LivePoints(query, points, values);
  }

  /** Return the Points section, with the values last read. */
  render(): Node[] {
    if (this.#points.length === 0) {
      this.#status = undefined;
      return [el("h2", {}, "Points"), el("p", { class: "none" }, "None")];
    }
    this.#cells = new Map(this.#points.map((p) => [p.id, el("td", { class: "val" })]));
    this.#status = el("p", { class: "live" });
    this.#show(false);
    const table = el("table", { class: "list" },
      el("thead", {}, el("tr", {},
        el("th", {}, "Name"), el("th", {}, "Value"), el("th", {}, "Type"), el("th", {}, "Id"),
      )),
      el("tbody", {}, ...this.#points.map((p) =>
        el("tr", {},
          el("td", {}, p.name, p.desc ? el("div", { class: "desc" }, p.desc) : undefined),
          this.#cells.get(p.id) ?? el("td"),
          el("td", {}, el("span", { class: "type" }, p.type)),
          el("td", {}, el("span", { class: "id" }, p.id)),
        ),
      )),
    );
    return [el("h2", {}, "Points"), this.#status, table];
  }

  /**
   * Read the values again, and show them, flashing each that
   * changed; if they cannot be read, say so, and keep the old.
   */
  async update(): Promise<void> {
    if (this.#status === undefined) {
      return;
    }
    try {
      this.#values = await fetchJson<PointVal[]>(projDataUrl("values") + this.#query);
    } catch (err) {
      console.error("hello: could not read values", err);
      this.#status.replaceChildren(el("span", { class: "dot" }), "Not updating: could not read values; trying again");
      this.#status.classList.add("stale");
      return;
    }
    this.#show(true);
  }

  /**
   * Show the values last read in their cells; flash each that
   * changed, if `flashChanged`.
   */
  #show(flashChanged: boolean): void {
    for (const v of this.#values) {
      const p = this.#points.find((x) => x.id === v.id);
      const cell = this.#cells.get(v.id);
      if (p === undefined || cell === undefined) {
        continue;
      }
      const text = pointValue(p, v);
      if (cell.textContent !== text) {
        cell.textContent = text;
        cell.classList.toggle("fault", v.status === "fault");
        if (flashChanged) {
          flash(cell);
        }
      }
    }
    this.#status?.replaceChildren(el("span", { class: "dot" }), `Live, updated ${new Date().toLocaleTimeString()}`);
    this.#status?.classList.remove("stale");
  }
}

/**
 * Return a point's value for display: a number with its unit, a state's
 * name, "on" or "off"; "fault" with its error code; "-" if none.
 */
function pointValue(p: Point, v: PointVal): string {
  if (v.status === "fault") {
    return v.errCode ? `fault: ${v.errCode}` : "fault";
  }
  if (v.val === null || v.val === "na") {
    return "-";
  }
  const state = p.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) {
    return state.name;
  }
  switch (p.kind) {
    case "bool":
      return v.val === 0 ? "off" : "on";
    case "enum":
      return String(v.val);
    default: {
      const n = v.val.toLocaleString(undefined, { maximumFractionDigits: 2 });
      return p.unit === undefined || p.unit === "" ? n : `${n} ${p.unit}`;
    }
  }
}

/** Flash `cell`'s background, to show its value just changed. */
function flash(cell: HTMLElement): void {
  cell.classList.remove("changed");
  void cell.offsetWidth;   // restart the animation
  cell.classList.add("changed");
}

