// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import type { Point, PointVal } from "@astra-obi/shared/model";
import type { AppContext } from "@astra-obi/client/app-context";
import { html } from "@astra-obi/client/dom";
import { icon } from "@astra-obi/client/icon";
import { cardPoints } from "./card-points.ts";
import type { EquipItem } from "./equip-tree.ts";
import { liveVals } from "./live-vals.ts";

//////////////////////////////////////////////////////////////////////////
// assetCards
//////////////////////////////////////////////////////////////////////////

/**
 * Return a card for each of `items` of the equipment tree. An
 * asset's card has its icon, its name, a link to its page, a dot
 * saying whether it runs, its type and how many are under it,
 * then the live values of the few points its schematic would
 * show first, as `cardPoints` picks them. A group's card, such
 * as that of outside air in "Air", names what is in it.
 */
export function assetCards(cx: AppContext, items: readonly EquipItem[]): HTMLElement {
  return html`<ul class="group-cards">${items.map((i) => card(cx, i))}</ul>`;
}

/** Return the card of `item`: an asset's, or a group's. */
function card(cx: AppContext, item: EquipItem): HTMLElement {
  const proj = cx.proj();
  const { asset } = item;
  const under = item.children.length;
  const head = (dot: Node | null) => html`
    <div class="group-card-head">
      ${icon(item.icon)}
      <a class="group-card-name" href="${item.href}">${item.label}</a>
      ${dot}
    </div>`;
  if (asset === undefined) {
    return html`
      <li class="group-card">
        ${head(null)}
        <p class="group-card-type">${item.children.map((c) => c.label).join(", ")}</p>
      </li>`;
  }
  const { run, vals } = cardPoints(asset.type, asset.sourceIds.flatMap((id) => proj.points(id)));
  const type = cx.typeDefs().assetTypes.find((t) => t.id === asset.type)?.name ?? asset.type;
  return html`
    <li class="group-card">
      ${head(run === undefined ? null : runDot(cx, run))}
      <p class="group-card-type">${type}${under > 0 && ` · Feeds ${under}`}</p>
      ${vals.length > 0 && liveVals(cx, asset, vals)}
    </li>`;
}

/**
 * Return a dot saying whether point `run` says its asset runs,
 * kept live: Running, Off, Fault, Unknown with no value, or
 * Not read while its source can't be read.
 */
function runDot(cx: AppContext, run: Point): HTMLElement {
  const dot = html`<span class="group-card-dot" role="img"></span>`;
  const set = (state: string, label: string) => {
    dot.dataset.state = state;
    dot.setAttribute("aria-label", label);
    dot.title = label;
  };
  set("unknown", "Unknown");
  cx.watchVals(run.id.slice(0, run.id.lastIndexOf(".")),
    (vals: readonly PointVal[]) => {
      const v = vals.find((x) => x.id === run.id);
      if (v === undefined) return;
      if (v.status === "fault") set("fault", "Fault");
      else if (v.val === null || v.val === "na") set("unknown", "Unknown");
      else if (v.val === 0) set("off", "Off");
      else set("on", "Running");
    },
    { onFail: () => set("stale", "Not read") },
  );
  return dot;
}
