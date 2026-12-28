// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Reads a tile's SVG file, checks it against the tile's spec,
// and cleans it up into the form Astra draws. The style guide
// for drawing tiles is core/schematics/README.md.
//
// The cleaned markup is always rebuilt from the parsed file,
// never copied through. Only shapes, groups, and text survive,
// with just the attributes needed to draw them. That way a tile
// can never run code or load anything from outside: scripts,
// event handlers, links, images, and styles are all rejected.
//
// Colours are replaced by one class per swatch, so CSS can draw
// the tile in Astra's light or dark tokens. Layers named after
// a role get a `data-role` attribute, plus `data-slot` when the
// name includes a slot.
//

import { TILE_CELL, TILE_ROLES, TILE_SWATCHES, type Tile, type TileSpec } from "@astra-obi/shared/internal/tile";
import { escapeXml, parseXml, type XmlElem } from "../../icons/src/xml.ts";

//////////////////////////////////////////////////////////////////////////
// readTileSvg
//////////////////////////////////////////////////////////////////////////

/**
 * Return the tile drawn by SVG `text`, after checking it against
 * `spec`. Throw a TileError listing every problem found, such as
 * the wrong size, a missing role, or a colour that isn't a
 * swatch.
 */
export function readTileSvg(text: string, spec: TileSpec): Tile {
  let root: XmlElem;
  try {
    root = parseXml(text);
  } catch (err) {
    throw new TileError([err instanceof Error ? err.message : String(err)]);
  }
  if (root.tag !== "svg") {
    throw new TileError([`the root is <${root.tag}>, not <svg>`]);
  }

  const cx: ReadContext = { problems: [], roles: new Set() };
  const viewBox = root.attrs.viewBox?.trim().split(/[\s,]+/).join(" ");
  const want = `0 0 ${spec.cols * TILE_CELL} ${spec.rows * TILE_CELL}`;
  if (viewBox !== want) {
    cx.problems.push(`viewBox must be "${want}", ${spec.cols} x ${spec.rows} cells: `
      + `${JSON.stringify(root.attrs.viewBox ?? "none")}`);
  }
  const paint = readAttrs(root, {}, cx).paint;
  const svg = root.children.map((c) => writeElem(c, paint, cx)).join("");
  if (svg === "") {
    cx.problems.push("it draws nothing");
  }
  for (const role of spec.roles) {
    if (!cx.roles.has(role)) {
      cx.problems.push(`it has no layer named "${role}": ${TILE_ROLES[role as keyof typeof TILE_ROLES]}`);
    }
  }
  if (cx.problems.length > 0) {
    throw new TileError([...new Set(cx.problems)]);
  }
  return { name: spec.name, cols: spec.cols, rows: spec.rows, svg, roles: [...cx.roles].sort() };
}

/** Error for a tile that can't be used, with every problem. */
export class TileError extends Error {
  constructor(problems: string[]) {
    super(problems.join("; "));
    this.problems = problems;
  }

  /** Each problem, as its own sentence. */
  readonly problems: string[];
}

//////////////////////////////////////////////////////////////////////////
// Writing
//////////////////////////////////////////////////////////////////////////

/** State collected while reading one tile. */
interface ReadContext {
  /** Problems found so far. */
  problems: string[];

  /** Roles found in the layer names. */
  roles: Set<string>;
}

/**
 * Fill and stroke of an element, either set on it or inherited
 * from its group. Each is a swatch name, "none", or `BAD` if
 * the colour wasn't a swatch.
 */
interface Paint {
  /** Fill colour. */
  fill?: string;

  /** Stroke colour. */
  stroke?: string;
}

/**
 * Return the cleaned markup for element `elem`, which inherits
 * `paint` from its group. Return "" if it draws nothing.
 */
function writeElem(elem: XmlElem, paint: Paint, cx: ReadContext): string {
  if (DROPPED.has(elem.tag) || (elem.tag === "defs" && elem.children.length === 0)) {
    return "";
  }
  if (elem.tag !== "g" && elem.tag !== "text" && !Object.hasOwn(SHAPES, elem.tag)) {
    cx.problems.push(`<${elem.tag}> cannot be in a tile: use shapes (${Object.keys(SHAPES).join(", ")}), `
      + "groups, and text");
    return "";
  }
  const read = readAttrs(elem, paint, cx);
  const role = roleAttrs(elem, cx);
  if (role !== "" && read.attrs.transform !== undefined) {
    cx.problems.push(`layer "${layerName(elem)}" has a transform, which its role replaces: `
      + "put it in a group, or flatten it");
  }

  if (elem.tag === "g") {
    const inner = elem.children.map((c) => writeElem(c, read.paint, cx)).join("");
    return inner === "" ? "" : `<g${attrText(read.attrs)}${role}>${inner}</g>`;
  }
  if (elem.tag === "text") {
    return writeText(elem, read.attrs, read.paint, role, cx);
  }
  for (const name of SHAPES[elem.tag]) {
    if (read.attrs[name] === undefined && !OPTIONAL_GEOMETRY.has(name)) {
      cx.problems.push(`a <${elem.tag}> has no ${name}`);
    }
  }
  return `<${elem.tag}${attrText(read.attrs)}${paintText(elem.tag, read.paint, cx)}${role}/>`;
}

/**
 * Return the cleaned markup for text element `elem`. Text must
 * be a single line, and is drawn in the page's font. Design
 * tools often wrap the words in one <tspan>, which is unwrapped.
 *
 * A line may also be several <tspan>s, so parts of it can show
 * different values, or be styled apart, and still flow as one
 * line: "21.9 °C (22.0 °C SP)". Then every word must be in a
 * <tspan>, and only the first may say where the line goes.
 */
function writeText(elem: XmlElem, attrs: Record<string, string>, paint: Paint, role: string,
  cx: ReadContext): string {
  let words = elem.text;
  const spans = elem.children.filter((c) => c.tag === "tspan");
  if (spans.length !== elem.children.length) {
    cx.problems.push("a <text> can only hold words and <tspan>s");
  }
  if (spans.length > 1) {
    return writeLine(elem, spans, attrs, paint, role, cx);
  }
  if (spans.length === 1) {
    words = spans[0].text;
    for (const name of ["x", "y"]) {
      attrs[name] ??= spans[0].attrs[name]?.trim();
      if (attrs[name] === undefined) delete attrs[name];
    }
  }
  if (words.trim() === "") {
    cx.problems.push("a <text> has no words: give it a placeholder, as wide as what it will show");
  }
  return `<text${attrText(attrs)}${paintText("text", paint, cx)}${role}>${escapeXml(words.trim())}</text>`;
}

/**
 * Return the cleaned markup for text element `elem`, a line made
 * of `spans`. Each span may be a role layer, such as `val`.
 */
function writeLine(elem: XmlElem, spans: XmlElem[], attrs: Record<string, string>, paint: Paint, role: string,
  cx: ReadContext): string {
  if (elem.text.trim() !== "") {
    cx.problems.push("a <text> with <tspan>s has words outside them: put every word in a <tspan>");
  }
  if (spans.slice(1).some((s) => s.attrs.x !== undefined || s.attrs.y !== undefined)) {
    cx.problems.push("a <text> holds more than one line: give each line its own <text>");
  }
  const { x, y } = spans[0].attrs;
  attrs.x ??= x?.trim() ?? "";
  attrs.y ??= y?.trim() ?? "";
  for (const name of ["x", "y"]) if (attrs[name] === "") delete attrs[name];
  const placed = spans.map((span) => {
    const { x: _x, y: _y, ...rest } = span.attrs;
    return { ...span, attrs: rest };
  });
  const inner = placed.map((span) => {
    const read = readAttrs(span, paint, cx);
    const words = span.text.replace(/\s+/g, " ");
    if (words.trim() === "") {
      cx.problems.push("a <tspan> has no words: give it a placeholder, as wide as what it will show");
    }
    return `<tspan${attrText(read.attrs)}${paintText("tspan", read.paint, cx)}${roleAttrs(span, cx)}>`
      + `${escapeXml(words)}</tspan>`;
  });
  return `<text${attrText(attrs)}${paintText("text", paint, cx)}${role}>${inner.join("")}</text>`;
}

/**
 * Return the class and fill attributes that paint element `tag`
 * with `paint`. Add a problem if it has no fill at all, since
 * SVG would then fill it black, which isn't a swatch.
 */
function paintText(tag: string, paint: Paint, cx: ReadContext): string {
  const classes: string[] = [];
  let none = "";
  if (paint.fill === BAD) {
    // already reported as not a swatch
  } else if (paint.fill === undefined) {
    if (tag !== "line") {
      cx.problems.push(`a <${tag}> has no fill: give it a swatch, or fill="none"`);
    }
  } else if (paint.fill === "none") {
    none = ` fill="none"`;
  } else if (tag !== "line") {
    classes.push(`fill-${paint.fill}`);
  }
  if (paint.stroke !== undefined && paint.stroke !== "none" && paint.stroke !== BAD) {
    classes.push(`stroke-${paint.stroke}`);
  }
  return `${none}${classes.length === 0 ? "" : ` class="${classes.join(" ")}"`}`;
}

/**
 * Return the `data-role` and `data-slot` attributes for element
 * `elem` if its layer is named after a role, such as "turn" or
 * "val-sp". Return "" if it isn't.
 */
function roleAttrs(elem: XmlElem, cx: ReadContext): string {
  const m = /^([a-z]+)(?:-([a-z0-9]+))?(?:_\d+)?$/.exec(layerName(elem));
  if (m === null || !Object.hasOwn(TILE_ROLES, m[1])) {
    return "";
  }
  cx.roles.add(m[1]);
  return ` data-role="${m[1]}"${m[2] === undefined ? "" : ` data-slot="${m[2]}"`}`;
}

/**
 * Return the layer name of `elem`. Most design tools export it
 * as the id; Inkscape keeps it in its own label attribute.
 */
function layerName(elem: XmlElem): string {
  return (elem.attrs["inkscape:label"] ?? elem.attrs.id ?? "").trim();
}

/** Return `attrs` written out as markup. */
function attrText(attrs: Record<string, string>): string {
  return Object.entries(attrs).map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join("");
}

//////////////////////////////////////////////////////////////////////////
// Reading attributes
//////////////////////////////////////////////////////////////////////////

/**
 * Return the attributes of `elem` worth keeping, and its paint,
 * starting from `inherited`. A `style` attribute is read as if
 * each declaration were an attribute. Add a problem for each
 * attribute a tile can't have.
 */
function readAttrs(elem: XmlElem, inherited: Paint, cx: ReadContext): {
  attrs: Record<string, string>;
  paint: Paint;
} {
  const attrs: Record<string, string> = {};
  const paint: Paint = { ...inherited };
  const all = { ...elem.attrs, ...styleDecls(elem.attrs.style ?? "") };
  const geometry = SHAPES[elem.tag]
    ?? (elem.tag === "text" ? TEXT_ATTRS : elem.tag === "tspan" ? TSPAN_ATTRS : []);
  for (const [name, raw] of Object.entries(all)) {
    const value = raw.trim();
    if (name === "style" || ignored(name, elem.tag)) {
      continue;
    }
    if (name.startsWith("on")) {
      cx.problems.push(`<${elem.tag}> has ${name}: a tile cannot run code`);
    } else if (name === "href" || name === "xlink:href") {
      cx.problems.push(`<${elem.tag}> has a link: a tile cannot reach outside itself`);
    } else if (geometry.includes(name)) {
      if (name === "font-size" && !FONT_SIZES.includes(value.replace(/px$/, ""))) {
        cx.problems.push(`text must be ${FONT_SIZES.join(" or ")} units: font-size ${JSON.stringify(value)}`);
      }
      attrs[name] = value.replace(/px$/, "");
    } else if (name === "fill" || name === "stroke") {
      const swatch = swatchOf(value);
      if (swatch === undefined) {
        cx.problems.push(`${name} ${JSON.stringify(value)} is not a swatch: use none, or `
          + Object.entries(TILE_SWATCHES).map(([n, c]) => `${n} ${c}`).join(", "));
      }
      paint[name] = swatch ?? BAD;
    } else if (name === "stroke-width") {
      if (!STROKE_WIDTHS.includes(value)) {
        cx.problems.push(`stroke-width must be ${STROKE_WIDTHS.join(", ")}: ${JSON.stringify(value)}`);
      }
      attrs[name] = value;
    } else if (name === "opacity" || name === "fill-opacity" || name === "stroke-opacity") {
      if (Number(value) !== 1) {
        attrs[name] = value;
      }
    } else if (KEPT.has(name)) {
      attrs[name] = value;
    } else {
      cx.problems.push(`<${elem.tag}> has ${name}, which a tile cannot keep`);
    }
  }
  return { attrs, paint };
}

/** Return the declarations in CSS `style`, by property. */
function styleDecls(style: string): Record<string, string> {
  const decls: Record<string, string> = {};
  for (const decl of style.split(";")) {
    const i = decl.indexOf(":");
    if (i > 0) {
      decls[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
    }
  }
  return decls;
}

/**
 * Return the name of the swatch colour `value` matches, or
 * "none". Return undefined if it is neither.
 */
function swatchOf(value: string): string | undefined {
  const v = value.toLowerCase();
  if (v === "none") {
    return "none";
  }
  const hex = /^#[\da-f]{3}$/.test(v) ? `#${[...v.slice(1)].map((c) => c + c).join("")}` : v;
  return Object.entries(TILE_SWATCHES).find(([, c]) => c === hex)?.[0];
}

/**
 * Return true if attribute `name` on element `tag` can be
 * dropped without changing the drawing. This covers ids,
 * classes, and namespaces that design tools add, the file's own
 * size, and the font, since Astra always uses the page's font.
 */
function ignored(name: string, tag: string): boolean {
  return ["id", "class", "version", "font-family"].includes(name)
    || (tag === "svg" && ["viewBox", "width", "height"].includes(name))
    || name.startsWith("xmlns") || name.startsWith("data-") || name.includes(":") && !name.startsWith("xlink:");
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** Shapes a tile may use, with their placement attributes. */
const SHAPES: Record<string, string[]> = {
  path:     ["d"],
  line:     ["x1", "y1", "x2", "y2"],
  circle:   ["cx", "cy", "r"],
  ellipse:  ["cx", "cy", "rx", "ry"],
  rect:     ["x", "y", "width", "height", "rx", "ry"],
  polyline: ["points"],
  polygon:  ["points"],
};

/** Placement attributes that SVG gives a default value. */
const OPTIONAL_GEOMETRY = new Set(["x", "y", "rx", "ry"]);

/**
 * Attributes text may set: position, size, and weight. A `dy`
 * in `em` moves a line by the text's own size, so lines stacked
 * this way keep together whatever size the drawing is.
 */
const TEXT_ATTRS = ["x", "y", "dy", "text-anchor", "dominant-baseline", "font-size", "font-weight"];

/** Attributes a <tspan> in a line may set: gap, size, weight. */
const TSPAN_ATTRS = ["dx", "font-size", "font-weight"];

/**
 * Text sizes the style guide allows, the same as the page's
 * `--astra-text-xs` and `--astra-text-sm`, since schematics are
 * drawn one unit to a pixel.
 */
const FONT_SIZES = ["12", "13"];

/** Elements that draw nothing, dropped with their contents. */
const DROPPED = new Set(["title", "desc", "metadata"]);

/** Stroke widths the style guide allows. */
const STROKE_WIDTHS = ["1", "1.5", "2"];

/** Paint for a colour that isn't a swatch, reported once. */
const BAD = "?";

/** Other attributes kept unchanged. */
const KEPT = new Set([
  "transform", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "fill-rule", "clip-rule", "pathLength",
]);
