// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Asset, Point, PointVal } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";

//////////////////////////////////////////////////////////////////////////
// liveValues
//////////////////////////////////////////////////////////////////////////

/**
 * Return a flat list of every point of `asset`, from all its
 * sources, with its current value, kept live through `cx`.
 * Values are neutral while normal: a value flashes briefly when
 * it changes, and only a fault shows in color. While a source's
 * values cannot be read, its values dim, keeping what they show,
 * until a read works again; the shell's live indicator says why.
 *
 * A prototype of the values a schematic will show.
 */
export function liveValues(cx: AppContext, asset: Asset): HTMLElement {
  const proj = cx.proj();
  const points = asset.sourceIds.flatMap((id) => proj.points(id));
  if (points.length === 0) {
    return html`<p class="live-values-none">No points</p>`;
  }

  const cells = new Map(points.map((p) => [p.id, html`<dd>-</dd>`]));
  const list = html`
    <dl class="live-values">
      ${points.map((p) => html`
        <div>
          <dt title="${p.name}">${p.name}</dt>
          ${cells.get(p.id)}
        </div>`)}
    </dl>`;

  for (const sourceId of asset.sourceIds) {
    const sourceCells = proj.points(sourceId).flatMap((p) => cells.get(p.id) ?? []);
    let first = true;
    cx.watchValues(sourceId,
      (vals) => {
        for (const v of vals) {
          const p = points.find((x) => x.id === v.id);
          const cell = cells.get(v.id);
          if (p !== undefined && cell !== undefined) {
            showVal(cell, p, v, !first);
          }
        }
        first = false;
        for (const c of sourceCells) c.classList.remove("is-stale");
      },
      {
        onFail: () => {
          for (const c of sourceCells) c.classList.add("is-stale");
        },
      },
    );
  }
  return list;
}

/**
 * Show value `v` of point `p` in `cell`: the number and its
 * unit, a state's name, "On" or "Off"; "Fault", with its error
 * code on hover, if it is in fault; "-" if it has none. Flash
 * the cell if its value changed and `flashChanged`.
 */
function showVal(cell: HTMLElement, p: Point, v: PointVal, flashChanged: boolean): void {
  const before = cell.textContent;
  const fault = v.status === "fault";
  cell.classList.toggle("is-fault", fault);
  cell.title = fault && v.errCode ? `Fault: ${v.errCode}` : "";
  cell.replaceChildren(...valContent(p, v));
  if (flashChanged && cell.textContent !== before) {
    cell.classList.remove("is-changed");
    void cell.offsetWidth;   // restart the animation
    cell.classList.add("is-changed");
  }
}

/** Return the content showing value `v` of point `p`. */
function valContent(p: Point, v: PointVal): (string | HTMLElement)[] {
  if (v.status === "fault") {
    return ["Fault"];
  }
  if (v.val === null || v.val === "na") {
    return ["-"];
  }
  const state = p.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) {
    return [state.name];
  }
  switch (p.kind) {
    case "bool":
      return [v.val === 0 ? "Off" : "On"];
    case "enum":
      return [String(v.val)];
    default: {
      const n = v.val.toLocaleString(undefined, { maximumFractionDigits: 2 });
      return p.unit ? [n, html`<span class="unit">${p.unit}</span>`] : [n];
    }
  }
}
