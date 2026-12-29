// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { airWarmth, drawSchematic, isOn, type Schematic } from "@astra-obi/shared/internal/schematic";
import { TILE_CELL, type TileSet } from "@astra-obi/shared/internal/tile";
import { BlockTileLayout } from "@astra-obi/shared/internal/tile-layout";
import type { Asset, Point, PointVal } from "@astra-obi/shared/model";
import type { Proj } from "@astra-obi/shared/proj";
import { type OutsideAir, type Plant, Systems } from "@astra-obi/shared/systems";
import type { AppContext } from "./app-context.ts";
import { html, placeUnder } from "./dom.ts";
import { fetchJson } from "./fetch-json.ts";
import { icon } from "./icon.ts";

//////////////////////////////////////////////////////////////////////////
// schematic
//////////////////////////////////////////////////////////////////////////

/**
 * Return a schematic of `asset`: a diagram of the equipment,
 * laid out from its points, with their values kept live through
 * `cx`. Return null if there is no schematic for its type yet.
 *
 *     const elem = schematic(this.cx, asset);
 *     if (elem !== null) this.elem.append(elem);
 *
 * Parts move and take colour while they run: a fan spins, air
 * flows along a duct, a damper's blade turns with its position.
 * A value that changes flashes briefly, and a fault shows in
 * the fault colour. While a source's values can't be read, the
 * parts it drives dim and hold still.
 *
 * Its `aria-label` says what it shows, such as "Airflow and
 * reheat", which a page may also use as its heading.
 *
 * What feeds the asset is drawn where it joins: what feeds it
 * air at its inlet, and each loop of water under the coil it
 * serves, which takes its water's colour while any of its pumps
 * runs. Each is a link to `opts.href` of the asset it names, if
 * given, or for a loop or outside air, to `opts.groupHref` of
 * its plant or outside air group, if given. Only the mouse can
 * follow these, so a page should list what feeds the asset
 * apart too.
 *
 * The drawing is centred in its container, as large as fits up
 * to twice its own size, while its text stays the page's size.
 * In a container too narrow for its text, it scrolls. Its
 * colours come from the `--astra-schematic-*` tokens, which a
 * theme can override.
 */
export function schematic(cx: AppContext, asset: Asset, opts: SchematicOpts = {}): HTMLElement | null {
  const laid = LAYOUT.layout(cx.proj(), asset);
  return laid === undefined ? null : live(cx, laid, asset.name, asset.sourceIds, opts);
}

/**
 * Return a schematic of `plant`, one loop of water: what makes
 * the water, then its pumps, each a link to `opts.href` of it,
 * if given, along the supply to a tile of what it serves, and
 * back along the return. It is kept live, and fits, as
 * `schematic` does.
 *
 *     const plant = Systems.of(this.cx.proj()).plants()[0];
 *     this.elem.append(plantSchematic(this.cx, plant));
 */
export function plantSchematic(cx: AppContext, plant: Plant, opts: SchematicOpts = {}): HTMLElement {
  return live(cx, LAYOUT.layoutPlant(cx.proj(), plant), plant.name, [], opts);
}

/**
 * Return a schematic of `group`, the fans and heat wheels that
 * bring outside air to air handlers: outside air in, through
 * each in turn, each a link to `opts.href` of it, if given, then
 * a branch to each air handler it serves, named and linked as
 * its assets are. It is kept live, and fits, as `schematic`
 * does.
 *
 *     const group = Systems.of(this.cx.proj()).outsideAir()[0];
 *     this.elem.append(outsideAirSchematic(this.cx, group));
 */
export function outsideAirSchematic(cx: AppContext, group: OutsideAir, opts: SchematicOpts = {}): HTMLElement {
  return live(cx, LAYOUT.layoutOutsideAir(cx.proj(), group), group.name, [], opts);
}

/**
 * Return the drawing of `laid`, named `label` for screen
 * readers, with its values kept live through `cx`, and those
 * of sources `own`, so they are read with the rest, and its
 * links going where `opts` says.
 */
function live(cx: AppContext, laid: Schematic, label: string, own: readonly string[],
  opts: SchematicOpts): HTMLElement {
  const proj = cx.proj();
  const elem = html`<figure class="astra-schematic-figure" aria-label="${laid.title}"></figure>`;
  let refit = () => {};

  // Start each flow's dashes on one clock once they show, as
  // tiles start to flow at different times, so they move in step
  // and meet at every joint.
  let stepping = false;
  const keepInStep = () => {
    if (stepping) return;
    stepping = true;
    requestAnimationFrame(() => {
      stepping = false;
      for (const a of elem.getAnimations({ subtree: true })) {
        if (a instanceof CSSAnimation && a.animationName === "astra-schematic-flow") a.startTime = 0;
      }
    });
  };

  // Watch the values now, so they are read with the page's other
  // values, and show them once the tiles are drawn.
  const shown = new Set([
    ...laid.tiles.flatMap((t) => [...Object.values(t.slots), ...t.runs ?? [], ...Object.values(t.flows ?? {}).flat()]),
    ...laid.tags.flatMap((t) => t.pointId ?? []),
    ...laid.links.flatMap((l) => l.pointIds),
  ]);
  const points = new Map<string, Point>();
  const latest = new Map<string, PointVal>();
  const marks = new Map<string, Element[]>();
  const airs = new Map<string, Element[]>();
  const runs = new Map<string, Element[]>();
  const show = (v: PointVal, flash: boolean) => {
    const p = points.get(v.id);
    if (p === undefined) return;
    for (const el of marks.get(v.id) ?? []) showVal(el, p, v, flash);
    for (const el of airs.get(v.id) ?? []) showAir(el, p, v);
    for (const el of runs.get(v.id) ?? []) showRun(el, points, latest);
  };
  const stale = (ids: readonly string[], on: boolean) => {
    for (const id of ids) for (const el of marks.get(id) ?? []) el.toggleAttribute("data-stale", on);
  };

  // Each source with a point it shows: its own, and those of
  // other assets, such as what feeds its water, or the rest of
  // its plant.
  const sources = [...shown].map((id) => id.slice(0, id.lastIndexOf(".")));
  for (const sourceId of new Set([...own, ...sources])) {
    const ids = proj.points(sourceId).filter((p) => shown.has(p.id)).map((p) => {
      points.set(p.id, p);
      return p.id;
    });
    if (ids.length === 0) continue;
    cx.watchVals(sourceId,
      (vals) => {
        for (const v of vals) {
          if (!points.has(v.id)) continue;
          const flash = latest.has(v.id);
          latest.set(v.id, v);
          show(v, flash);
        }
        stale(ids, false);
        refit();
        keepInStep();
      },
      { onFail: () => stale(ids, true) },
    );
  }

  loadTiles().then(
    (tiles) => {
      const { href, groupHref } = opts;
      const linkHref = href === undefined ? undefined : (id: string, feeds?: string) => {
        const to = proj.asset(id);
        if (to === undefined) return undefined;
        const systems = Systems.of(proj);
        const group = feeds === "water" ? systems.plantOf(to) : feeds === "air" ? systems.outsideAirOf(to) : undefined;
        return group !== undefined && groupHref !== undefined ? groupHref(group) : href(to);
      };
      elem.innerHTML = drawSchematic(laid, tiles, { label, linkHref });
      const svg = elem.querySelector("svg")!;
      if (new URLSearchParams(location.search).has("debug")) drawGrid(svg, laid, tiles);
      for (const el of svg.querySelectorAll("[data-icon]")) el.append(...icon(el.getAttribute("data-icon")!).childNodes);
      refit = () => fit(elem, svg, laid);
      new ResizeObserver(refit).observe(elem);
      void document.fonts.ready.then(refit);
      for (const [attr, map] of [["data-point", marks], ["data-air", airs], ["data-points", runs]] as const) {
        for (const el of elem.querySelectorAll(`[${attr}]`)) {
          for (const id of el.getAttribute(attr)!.split(" ")) map.set(id, [...map.get(id) ?? [], el]);
        }
      }
      for (const v of latest.values()) show(v, false);
      keepInStep();
      for (const tile of elem.querySelectorAll("[data-assets]")) addList(elem, tile, proj, href);
    },
    () => {
      elem.replaceChildren(html`<p class="astra-schematic-msg">Schematic unavailable</p>`);
    },
  );
  return elem;
}

/** Options for `schematic`. */
export interface SchematicOpts {
  /**
   * Return the URL of an asset's page, which a link to what
   * feeds this one goes to. Without one, they are drawn as
   * names only.
   */
  href?: (asset: Asset) => string;

  /**
   * Return the URL of the page of a plant or outside air group,
   * which a link to a loop of water or to outside air goes to.
   * Without one, a loop's goes to `href` of what makes its
   * water, and outside air's to `href` of what feeds the air.
   */
  groupHref?: (group: Plant | OutsideAir) => string;
}

/**
 * Size `svg`, which draws `laid`, to fit `figure`: as large as
 * fits, from `MIN_SCALE` to `MAX_SCALE` pixels a unit, and
 * centred. Tell the CSS the scale, as `--k`, so its text stays
 * the page's size.
 *
 * The text at its end, such as the space's, stays the same size
 * however large the rest is drawn, so its column is cut to fit
 * the text, and the drawing ends where its text does. Tags'
 * text does too, so the rows above and below the duct are cut
 * to what is drawn in them, and the drawing widens for a tag
 * whose text hangs past either end.
 */
function fit(figure: HTMLElement, svg: SVGSVGElement, laid: Schematic): void {
  const grid = svg.querySelector(".astra-schematic-grid");
  grid?.setAttribute("display", "none");
  try {
    fitDrawn(figure, svg, laid);
  } finally {
    grid?.removeAttribute("display");
  }
  if (grid !== null) outlineLabels(svg, grid);
}

/**
 * Fit `svg`, the drawing of `laid`, to `figure`, as `fit` says,
 * from what is drawn, which leaves out the grid `drawGrid`
 * draws.
 */
function fitDrawn(figure: HTMLElement, svg: SVGSVGElement, laid: Schematic): void {
  const tail = laid.tiles.find((t) => END_TILES.includes(t.tile));
  const before = (tail?.col ?? laid.cols) * TILE_CELL;
  const height = laid.rows * TILE_CELL;
  const was = Number(svg.style.getPropertyValue("--k")) || 1;

  // The text at its end in pixels, and the gap before it in
  // units.
  placeLabelIcons(svg, was);
  placeMoreIcons(svg, was);
  const box = tail === undefined ? undefined
    : svg.querySelector<SVGGraphicsElement>(`[data-tile="${tail.tile}"]`)?.getBBox();
  const gap = box?.x ?? 0;
  const text = (box?.width ?? 0) * was + TEXT_PAD;

  // Tags' and links' text that hangs past the left or right of
  // the grid, in pixels, as a tag on the first or last column's
  // does, or a link before the inlet, with room after it on the
  // left, as `text` has on the right. Each grows smoothly from
  // nothing, so a drawing that ends right at the grid's edge
  // can't flip between two sizes.
  placeLinks(svg, was);
  const drawnWas = svg.getBBox();
  const end = before + gap + (box?.width ?? 0);
  const left = Math.max(0, -drawnWas.x * was) + TEXT_PAD;
  const right = Math.max(0, (drawnWas.x + drawnWas.width - end) * was);

  const k = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (figure.clientWidth - text - left - right) / (before + gap)));
  const width = before + gap + (text + left + right) / k;
  svg.style.setProperty("--k", String(k));
  placeLabelIcons(svg, k);
  placeMoreIcons(svg, k);
  placeLinks(svg, k);

  // What is drawn, top to bottom, with its text at the new size;
  // all of the grid if nothing is, as while hidden.
  const drawn = svg.getBBox();
  const pad = TEXT_PAD / k;
  const top = drawn.height === 0 ? 0 : drawn.y - pad;
  const bottom = drawn.height === 0 ? height : drawn.y + drawn.height + pad;
  svg.setAttribute("viewBox", `${-left / k} ${top} ${width} ${bottom - top}`);
  svg.style.width = `${width * k}px`;
  svg.style.height = `${(bottom - top) * k}px`;
}

/**
 * Place the icon, name, and hover box of each link in `svg`,
 * drawn at `k` pixels a unit, at the page's text size. An air
 * link's name ends at its anchor. Water links' names are spaced
 * by their widths, centred under their coil, each after its
 * icon. Then if any water link's name would cover a tag, lower
 * every water link below the tags.
 */
function placeLinks(svg: SVGSVGElement, k: number): void {
  const size = LINK_ICON / k;
  const gap = LINK_GAP / k;
  const drops = [...svg.querySelectorAll<SVGGElement>(".astra-schematic-link-drop")];
  for (const drop of drops) {
    drop.removeAttribute("transform");
    const stem = drop.previousElementSibling as SVGLineElement;
    if (stem.dataset.y2 !== undefined) stem.setAttribute("y2", stem.dataset.y2);
  }
  for (const label of svg.querySelectorAll<SVGGElement>(".astra-schematic-link-label")) {
    const air = label.closest("[data-feeds=air]") !== null;
    const text = label.querySelector("text")!;
    text.setAttribute("x", air ? "0" : String((size + gap) / 2));
    text.setAttribute("text-anchor", air ? "end" : "middle");
    text.setAttribute("dominant-baseline", air ? "central" : "hanging");
    const box = text.getBBox();
    const left = box.x - gap - size;
    placeIcon(label.querySelector(".astra-icon")!, left, box.y + (box.height - size) / 2, size);
    setAttrs(label.querySelector("rect")!, {
      x: left - 2 * gap, y: box.y - gap, width: box.x + box.width - left + 4 * gap, height: box.height + 2 * gap,
    });
  }

  // Space the water links' names by their widths, centred under
  // their coil, and after the names under the coil before it.
  let end = -Infinity;
  const coils = Map.groupBy(drops, (drop) => Number(drop.previousElementSibling!.getAttribute("x1")));
  for (const [x, group] of [...coils].sort(([a], [b]) => a - b)) {
    const widths = group.map((d) => Number(d.querySelector("rect")!.getAttribute("width")));
    const apart = LINK_APART / k;
    const total = widths.reduce((sum, w) => sum + w, 0) + (group.length - 1) * apart;
    let at = Math.max(x - total / 2, end + apart);
    group.forEach((drop, i) => {
      const label = drop.querySelector<SVGGElement>(".astra-schematic-link-label")!;
      const y = label.transform.baseVal.consolidate()?.matrix.f ?? 0;
      const across = Number(drop.previousElementSibling!.getAttribute("y2"));
      const to = at + widths[i] / 2;
      label.setAttribute("transform", `translate(${to} ${y})`);
      drop.querySelector("path")!.setAttribute("d", `M${x} ${across} H${to} V${across + 8}`);
      at += widths[i] + apart;
    });
    end = at - apart;
  }

  // Lower the water links below any tag one would cover, in
  // pixels on the page, then back in units.
  const tags = [...svg.querySelectorAll(".astra-schematic-tag")].map((t) => t.getBoundingClientRect());
  let lower = 0;
  for (const drop of drops) {
    const name = drop.querySelector(".astra-schematic-link-label")!.getBoundingClientRect();
    for (const tag of tags) {
      const covers = name.left < tag.right && tag.left < name.right && name.top < tag.bottom && tag.top < name.bottom;
      if (covers) lower = Math.max(lower, tag.bottom - name.top + LINK_GAP);
    }
  }
  const scale = svg.getScreenCTM()?.a ?? 0;
  if (lower === 0 || scale === 0) return;
  for (const drop of drops) {
    drop.setAttribute("transform", `translate(0 ${lower / scale})`);
    const stem = drop.previousElementSibling as SVGLineElement;
    stem.dataset.y2 ??= stem.getAttribute("y2")!;
    stem.setAttribute("y2", String(Number(stem.dataset.y2) + lower / scale));
  }
}

/**
 * Draw the grid `laid` is laid out on over `svg`, its drawing
 * with `tiles`, to see how the layout lines up: a line between
 * each cell, with each column's and row's number in its first
 * cell, an outline round the cells each tile takes, a dot where
 * each tag is placed, and a band under the cells the layout
 * keeps for a tag's text, if it keeps any. Each label's text is
 * outlined too, as `outlineLabels` says. A page draws it when
 * its URL has `?debug`. It is left out when the drawing is
 * fitted, so it never changes its size.
 */
function drawGrid(svg: SVGSVGElement, laid: Schematic, tiles: TileSet): void {
  const c = TILE_CELL;
  const w = laid.cols * c;
  const h = laid.rows * c;
  const lines = [
    ...Array.from({ length: laid.cols + 1 }, (_, i) => `<line x1="${i * c}" y1="0" x2="${i * c}" y2="${h}"/>`),
    ...Array.from({ length: laid.rows + 1 }, (_, i) => `<line x1="0" y1="${i * c}" x2="${w}" y2="${i * c}"/>`),
  ];
  const nums = [
    ...Array.from({ length: laid.cols }, (_, i) => `<text x="${i * c + 2}" y="2">${i}</text>`),
    ...Array.from({ length: laid.rows - 1 }, (_, i) => `<text x="2" y="${(i + 1) * c + 2}">${i + 1}</text>`),
  ];
  const boxes = laid.tiles.flatMap((t) => {
    const tile = tiles[t.tile];
    if (tile === undefined) return [];
    const across = t.turn === 90 || t.turn === 270;
    return [`<rect x="${t.col * c}" y="${t.row * c}" width="${(across ? tile.rows : tile.cols) * c}"`
      + ` height="${(across ? tile.cols : tile.rows) * c}"/>`];
  });
  const dots = laid.tags.map((t) => {
    const x = t.align === "left" ? t.col * c + 4 : (t.col + 0.5) * c;
    return `<circle cx="${x}" cy="${(t.row + 0.5) * c}" r="3"/>`;
  });
  const kept = laid.tags.flatMap((t) => t.cells === undefined ? []
    : [`<rect x="${(t.col + 0.5 - t.cells / 2) * c}" y="${t.row * c}" width="${t.cells * c}" height="${c}"/>`]);
  svg.insertAdjacentHTML("beforeend", `<g class="astra-schematic-grid" aria-hidden="true">`
    + `<g class="astra-schematic-grid-kept">${kept.join("")}</g>`
    + `<g class="astra-schematic-grid-lines">${lines.join("")}</g>`
    + `<g class="astra-schematic-grid-nums">${nums.join("")}</g>`
    + `<g class="astra-schematic-grid-tiles">${boxes.join("")}</g>`
    + `<g class="astra-schematic-grid-labels"></g>`
    + `<g class="astra-schematic-grid-tags">${dots.join("")}</g></g>`);
}

/**
 * Outline, in `grid`, the text of each label in `svg` where it
 * is drawn now: each tag's caption and value, each link's name,
 * and a tile's label, such as what a loop serves. Text is drawn
 * at the page's size, so they are outlined again each time the
 * drawing is fitted.
 */
function outlineLabels(svg: SVGSVGElement, grid: Element): void {
  const toSvg = svg.getScreenCTM()?.inverse();
  const labels = grid.querySelector(".astra-schematic-grid-labels")!;
  if (toSvg === undefined) return;
  const texts = svg.querySelectorAll(
    ".astra-schematic-tag text, .astra-schematic-link-name, [data-tile] text[data-role=\"label\"]");
  labels.innerHTML = [...texts].map((el) => {
    const r = el.getBoundingClientRect();
    const a = new DOMPoint(r.left, r.top).matrixTransform(toSvg);
    const b = new DOMPoint(r.right, r.bottom).matrixTransform(toSvg);
    return `<rect x="${a.x}" y="${a.y}" width="${b.x - a.x}" height="${b.y - a.y}"/>`;
  }).join("");
}

/**
 * Place the icon before each tile's label in `svg`, drawn at
 * `k` pixels a unit, at the page's text size, where the label
 * starts, and move the label past it.
 */
function placeLabelIcons(svg: SVGSVGElement, k: number): void {
  const size = LINK_ICON / k;
  for (const icon of svg.querySelectorAll(".astra-schematic-label-icon")) {
    const text = icon.nextElementSibling as SVGTextElement;
    text.dataset.x ??= text.getAttribute("x") ?? "0";
    const x = Number(text.dataset.x);
    text.setAttribute("x", String(x + size + LINK_GAP / k));
    const box = text.getBBox();
    placeIcon(icon, x, box.y + (box.height - size) / 2, size);
  }
}

/**
 * Place the chevron after the label of each tile in `svg` that
 * lists assets, and the hover box around both, as a link's,
 * drawn at `k` pixels a unit, at the page's text size.
 */
function placeMoreIcons(svg: SVGSVGElement, k: number): void {
  const size = LINK_ICON / k;
  const gap = LINK_GAP / k;
  for (const icon of svg.querySelectorAll(".astra-schematic-more-icon")) {
    const text = icon.previousElementSibling as SVGTextElement;
    const box = text.getBBox();
    placeIcon(icon, box.x + box.width + gap, box.y + (box.height - size) / 2, size);
    const bg = text.previousElementSibling;
    if (bg === null || !bg.classList.contains("astra-schematic-more-bg")) continue;
    setAttrs(bg, {
      x: box.x - 2 * gap, y: box.y - gap, width: box.width + 5 * gap + size, height: box.height + 2 * gap,
    });
  }
}

/**
 * Make `tile`, drawn in `figure`, a button that opens a list of
 * the assets it stands for, by name, each a link to `href` of
 * it, if given: from a click, or from Enter or Space.
 */
function addList(figure: HTMLElement, tile: Element, proj: Proj, href?: (asset: Asset) => string): void {
  const assets = tile.getAttribute("data-assets")!.split(" ").flatMap((id) => proj.asset(id) ?? [])
    .sort((a, b) => collator.compare(a.name, b.name));
  const label = tile.querySelector("[data-role=label]")?.textContent ?? "";
  const list = html`
    <div class="astra-schematic-list" popover>
      <p class="astra-schematic-list-head">Serves <span>${assets.length}</span></p>
      <ul>
        ${assets.map((a) => html`<li>${href === undefined ? a.name : html`<a href="${href(a)}">${a.name}</a>`}</li>`)}
      </ul>
    </div>`;
  figure.append(list);
  placeUnder(list, tile, "left");

  // A click outside closes it before the click lands, so a click
  // on the tile while it is open closes it, not opens it again.
  let closed = 0;
  list.addEventListener("toggle", (e) => {
    if ((e as ToggleEvent).newState === "closed") closed = performance.now();
    tile.setAttribute("aria-expanded", String((e as ToggleEvent).newState === "open"));
  });
  const open = () => {
    if (performance.now() - closed > 200) list.togglePopover();
  };
  Object.entries({ role: "button", tabindex: "0", "aria-expanded": "false", "aria-label": label })
    .forEach(([name, val]) => tile.setAttribute(name, val));
  tile.classList.add("astra-schematic-more");
  tile.addEventListener("click", open);
  tile.addEventListener("keydown", (e) => {
    const key = (e as KeyboardEvent).key;
    if (key !== "Enter" && key !== " ") return;
    e.preventDefault();
    list.togglePopover();
  });
}

/**
 * Place `icon` with its top left at `x`, `y`, `size` units
 * square.
 */
function placeIcon(icon: Element, x: number, y: number, size: number): void {
  setAttrs(icon, { x, y, width: size, height: size });
}

/** Set each of `attrs` on `el`. */
function setAttrs(el: Element, attrs: Record<string, number>): void {
  for (const [name, val] of Object.entries(attrs)) el.setAttribute(name, String(val));
}

/**
 * Show value `v` of point `p` on `el`, a mark of the schematic:
 * a tag, a tile, or one of a tile's layers. Flash a tag if its
 * value changed and `flash`.
 */
function showVal(el: Element, p: Point, v: PointVal, flash: boolean): void {
  if (el.classList.contains("astra-schematic-tag")) {
    const text = el.querySelector(".astra-schematic-tag-val")!;
    const before = text.textContent;
    text.textContent = valText(p, v);
    text.classList.toggle("is-fault", v.status === "fault");
    if (flash && text.textContent !== before) {
      text.classList.remove("is-changed");
      void (text as SVGGraphicsElement).getBBox();   // restart the animation
      text.classList.add("is-changed");
    }
    return;
  }

  const role = el.getAttribute("data-role");
  if (role === "val") {
    el.textContent = valText(p, v);
    return;
  }

  // A tile, or a layer that moves with its value.
  const pct = pctOf(p, v);
  if (pct !== undefined) (el as SVGElement).style.setProperty("--pct", String(pct));
  if (el.hasAttribute("data-tile")) {
    const state = stateOf(p, v);
    el.setAttribute("data-state", state);
    if (el.getAttribute("data-tile") === "alarm") el.toggleAttribute("data-alarm", state === "on");
  }
}

/**
 * Show on link `el` whether its water flows: "on" while any of
 * the points it names is on, by its value in `latest`, of the
 * points in `points`, else "off".
 */
function showRun(el: Element, points: ReadonlyMap<string, Point>,
  latest: ReadonlyMap<string, PointVal>): void {
  const on = el.getAttribute("data-points")!.split(" ").some((id) => {
    const p = points.get(id);
    const v = latest.get(id);
    return p !== undefined && v !== undefined && stateOf(p, v) === "on";
  });
  el.setAttribute("data-state", on ? "on" : "off");
}

/**
 * Colour the airflow of tile `el` by value `v` of temperature
 * point `p`, as `airWarmth` says. Leave it its tone's colour if
 * the value is in fault, missing, or not a temperature.
 */
function showAir(el: Element, p: Point, v: PointVal): void {
  const celsius = typeof v.val === "number" && v.status !== "fault" ? toCelsius(v.val, p.unit) : undefined;
  el.toggleAttribute("data-temp", celsius !== undefined);
  if (celsius === undefined) {
    (el as SVGElement).style.removeProperty("--t");
  } else {
    (el as SVGElement).style.setProperty("--t", String(airWarmth(celsius)));
  }
}

/**
 * Return temperature `val`, in `unit`, in °C, or undefined if
 * the unit is not one of degrees.
 */
function toCelsius(val: number, unit: string | undefined): number | undefined {
  const u = unit?.replace(/^(°|deg\s*)/i, "").toUpperCase();
  if (u === "C") return val;
  if (u === "F") return (val - 32) * 5 / 9;
  return undefined;
}

/**
 * Return the state value `v` of point `p` gives a tile: "fault"
 * if it is in fault, "on" if `isOn` says so, else "off".
 */
function stateOf(p: Point, v: PointVal): "on" | "off" | "fault" {
  if (v.status === "fault") return "fault";
  return isOn(p, v.val) ? "on" : "off";
}

/**
 * Return value `v` of point `p` as a fraction from 0 to 1, for a
 * tile that turns or fills with it: a percent, or a true or
 * false. Return undefined for any other value.
 */
function pctOf(p: Point, v: PointVal): number | undefined {
  if (typeof v.val !== "number" || v.status === "fault") return undefined;
  if (p.unit === "%") return Math.min(1, Math.max(0, v.val / 100));
  if (p.kind === "bool") return v.val === 0 ? 0 : 1;
  return undefined;
}

/**
 * Return value `v` of point `p` as text: the number and its
 * unit, a state's name, "On" or "Off"; "Fault" if it is in
 * fault, or "-" if it has none.
 */
function valText(p: Point, v: PointVal): string {
  if (v.status === "fault") return "Fault";
  if (v.val === null || v.val === "na") return "-";
  const state = p.enumStates?.find((s) => s.val === v.val);
  if (state !== undefined) return state.name;
  if (p.kind === "bool") return v.val === 0 ? "Off" : "On";
  if (p.kind === "enum") return String(v.val);
  // Rounded first, so a small negative value shows as 0, not -0.
  const n = (Math.round(v.val * 10) / 10 || 0).toLocaleString(undefined, { maximumFractionDigits: 1 });
  return p.unit ? `${n} ${p.unit}` : n;
}

//////////////////////////////////////////////////////////////////////////
// Tiles
//////////////////////////////////////////////////////////////////////////

/** Return the tiles, read once and kept for later calls. */
function loadTiles(): Promise<TileSet> {
  tiles ??= fetchJson<TileSet>("/static/schematics/tiles.json");
  tiles.catch(() => { tiles = undefined; });
  return tiles;
}

/** The tiles, once asked for. */
let tiles: Promise<TileSet> | undefined;

/**
 * Tiles of text at the end of a drawing, past its last column:
 * the space a terminal unit serves, or what a loop serves.
 */
const END_TILES = ["space", "loads"];

/** Most pixels a unit is drawn at, so a short one isn't huge. */
const MAX_SCALE = 2;

/**
 * Fewest pixels a unit is drawn at, where tags three cells apart
 * still have room for their text.
 */
const MIN_SCALE = 0.8;

/** Pixels kept beyond text at either end, so none is cut. */
const TEXT_PAD = 4;

/** Size of a link's icon, or a label's, in pixels. */
const LINK_ICON = 14;

/** Pixels between a link's icon, or a label's, and its text. */
const LINK_GAP = 4;

/** Compare names as people read them: "VAV-2" before "VAV-10". */
const collator = new Intl.Collator(undefined, { numeric: true });

/** Pixels between the boxes of two links' names. */
const LINK_APART = 12;

/** The layout every schematic is laid out by. */
const LAYOUT = new BlockTileLayout();
