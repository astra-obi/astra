// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Astra's own icons: read from SVG files drawn on Tabler's
// grid, cleaned of what design tools add, and checked against
// Tabler's style, into the same form as Tabler's
// tabler-nodes-outline.json: each icon a list of shapes,
// [tag, attrs].
//
// An icon's colors are not its own: the icon is drawn in the
// color of the text it is in. So a stroke of any color is the
// icon's color, and a fill of any color fills in it. A part
// named "accent" (its id or class, as a design tool exports a
// layer's name) is drawn in `--icon-accent` instead, if set.
//

//////////////////////////////////////////////////////////////////////////
// IconNode
//////////////////////////////////////////////////////////////////////////

/**
 * A shape of an icon: its tag and attributes, as Tabler's file
 * has them.
 */
export type IconNode = [tag: string, attrs: Record<string, string>];

/** Icons by name, as Tabler's file has them. */
export type IconSet = Record<string, IconNode[]>;

//////////////////////////////////////////////////////////////////////////
// readIconSvg
//////////////////////////////////////////////////////////////////////////

/**
 * Return the shapes of the icon in SVG `text`. Throw an
 * IconError listing every problem: a reason the icon does not
 * fit Tabler's style, or that it uses what the tool cannot keep.
 */
export function readIconSvg(text: string): IconNode[] {
  const problems: string[] = [];
  let root: XmlElem;
  try {
    root = parseXml(text);
  } catch (err) {
    throw new IconError([err instanceof Error ? err.message : String(err)]);
  }
  if (root.tag !== "svg") {
    throw new IconError([`the root is <${root.tag}>, not <svg>`]);
  }
  const viewBox = root.attrs.viewBox?.trim().split(/[\s,]+/).join(" ");
  if (viewBox !== "0 0 24 24") {
    problems.push(`viewBox must be "0 0 24 24", Tabler's grid: ${JSON.stringify(root.attrs.viewBox ?? "none")}`);
  }

  const nodes: IconNode[] = [];
  const walk = (elem: XmlElem, inherited: Record<string, string>) => {
    const style = { ...inherited, ...styleAttrs(elem, problems) };
    for (const child of elem.children) {
      if (child.tag === "g") {
        walk(child, style);
      } else if (Object.hasOwn(SHAPES, child.tag)) {
        nodes.push([child.tag, { ...shapeAttrs(child, problems), ...style, ...styleAttrs(child, problems) }]);
      } else if (DROPPED.has(child.tag) || (child.tag === "defs" && child.children.length === 0)) {
        // nothing to draw
      } else {
        problems.push(`<${child.tag}> is not a shape: use ${Object.keys(SHAPES).join(", ")}`);
      }
    }
  };
  const rootStyle = styleAttrs(root, problems);
  if (rootStyle.fill !== undefined) {
    problems.push(`the <svg> has a fill, which would fill every shape: fill only the shapes that are filled`);
  }
  walk(root, {});
  if (nodes.length === 0) {
    problems.push("it draws nothing");
  }
  if (problems.length > 0) {
    throw new IconError([...new Set(problems)]);
  }
  return nodes;
}

/** Thrown for an icon that cannot be used, with every reason. */
export class IconError extends Error {
  constructor(problems: string[]) {
    super(problems.join("; "));
    this.problems = problems;
  }

  /** The reasons, each a sentence on its own. */
  readonly problems: string[];
}

/**
 * Whether `s` is an icon name: lowercase words joined by
 * dashes.
 */
export function isIconName(s: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
}

//////////////////////////////////////////////////////////////////////////
// Output
//////////////////////////////////////////////////////////////////////////

/**
 * Return a page showing each of Astra's icons in `astra` at
 * 16, 24, and 32px, light and dark: those that override one of
 * Tabler's in `tabler` beside it, the rest beside some of
 * Tabler's to compare their style.
 */
export function previewHtml(astra: IconSet, tabler: IconSet): string {
  const svg = (nodes: IconNode[], size: number) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24">${renderNodes(nodes)}</svg>`;
  const cells = (nodes: IconNode[]) => [16, 24, 32].map((s) => `<td>${svg(nodes, s)}</td>`).join("");
  const table = (title: string, rows: string[]) => `
    <h2>${title}</h2>
    ${rows.length === 0 ? "<p>None</p>" : `<table>${rows.join("")}</table>`}`;
  const row = (name: string, nodes: IconNode[]) => `<tr><th>${escapeXml(name)}</th>${cells(nodes)}</tr>`;

  const names = Object.keys(astra).sort();
  const over = names.filter((n) => Object.hasOwn(tabler, n));
  const own = names.filter((n) => !Object.hasOwn(tabler, n));
  const compare = PREVIEW_TABLER.filter((n) => Object.hasOwn(tabler, n));
  const body = [
    table("Astra", own.map((n) => row(n, astra[n]))),
    table("Astra's overrides: Astra's, then Tabler's", over.map((n) =>
      `<tr><th>${escapeXml(n)}</th>${cells(astra[n])}<td class="gap"></td>${cells(tabler[n])}</tr>`)),
    table("Tabler, to compare", compare.map((n) => row(n, tabler[n]))),
  ].join("");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Icons</title>
<style>
  body { margin: 0; display: flex; font-family: system-ui, sans-serif; }
  .scheme { flex: 1; padding: 24px; }
  .light { background: #fff; color: #111318; }
  .dark { background: #0f1115; color: #e6e8eb; }
  th { font-weight: normal; text-align: left; padding-right: 24px; font-size: 13px; }
  td { padding: 4px 12px; }
  td.gap { padding: 0 16px; }
  svg { display: block; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; --icon-accent: #2563eb; }
</style>
</head>
<body>
<div class="scheme light">${body}</div>
<div class="scheme dark">${body}</div>
</body>
</html>
`;
}

/** Return the SVG markup of `nodes`. */
export function renderNodes(nodes: readonly IconNode[]): string {
  return nodes.map(([tag, attrs]) =>
    `<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join("")}/>`).join("");
}

//////////////////////////////////////////////////////////////////////////
// Rules
//////////////////////////////////////////////////////////////////////////

/** The shapes an icon may have, each with its geometry. */
const SHAPES: Record<string, string[]> = {
  path:     ["d"],
  line:     ["x1", "y1", "x2", "y2"],
  circle:   ["cx", "cy", "r"],
  ellipse:  ["cx", "cy", "rx", "ry"],
  rect:     ["x", "y", "width", "height", "rx", "ry"],
  polyline: ["points"],
  polygon:  ["points"],
};

/** Elements that draw nothing: dropped, with all they hold. */
const DROPPED = new Set(["title", "desc", "metadata"]);

/**
 * Tabler's style, which every shape inherits: Astra's CSS sets
 * it, so it is dropped.
 */
const TABLER_STYLE: Record<string, string> = {
  "stroke-width":    "2",
  "stroke-linecap":  "round",
  "stroke-linejoin": "round",
};

/**
 * Attributes a design tool adds that change nothing drawn:
 * dropped. `fill-rule` and `clip-rule` matter only to a fill's
 * holes, which Tabler's icons do not have.
 */
function ignored(name: string): boolean {
  return ["id", "class", "version", "width", "height", "x", "y", "fill-rule", "clip-rule"].includes(name)
    || name.startsWith("xmlns") || name.startsWith("xml:") || name.startsWith("data-") || name.includes(":");
}

/**
 * Return the geometry of shape `elem`; add a problem for each
 * missing.
 */
function shapeAttrs(elem: XmlElem, problems: string[]): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const name of SHAPES[elem.tag]) {
    const value = elem.attrs[name];
    if (value !== undefined) {
      attrs[name] = value.trim();
    } else if (!["rx", "ry", "x", "y"].includes(name) || elem.tag === "ellipse") {
      problems.push(`a <${elem.tag}> has no ${name}`);
    }
  }
  return attrs;
}

/**
 * Return the style `elem` sets for its shapes, in Tabler's
 * terms: `fill="currentColor"` for a fill of any color,
 * `stroke="none"` for no stroke, an opacity, and the accent's
 * stroke. Add a problem for anything else it sets.
 */
function styleAttrs(elem: XmlElem, problems: string[]): Record<string, string> {
  const style: Record<string, string> = {};
  const geometry = SHAPES[elem.tag] ?? [];
  for (const [name, raw] of Object.entries(elem.attrs)) {
    const value = raw.trim();
    if (geometry.includes(name) || (elem.tag === "svg" && name === "viewBox")) {
      continue;
    }
    if (name === "transform") {
      problems.push("it has a transform: flatten transforms on export, so the shapes have their own coordinates");
    } else if (name === "fill") {
      if (value !== "none") {
        style.fill = "currentColor";
      }
    } else if (name === "stroke") {
      if (value === "none") {
        style.stroke = "none";
      }
    } else if (name === "opacity" || name === "stroke-opacity" || name === "fill-opacity") {
      if (Number(value) !== 1) {
        style.opacity = value;
      }
    } else if (Object.hasOwn(TABLER_STYLE, name)) {
      if (value !== TABLER_STYLE[name]) {
        problems.push(`${name} must be "${TABLER_STYLE[name]}", as Tabler's are: "${value}"`);
      }
    } else if (!ignored(name)) {
      problems.push(`<${elem.tag}> has ${name}, which an icon cannot keep`);
    }
  }
  if (/^accent\b/.test(elem.attrs.id ?? "") || /(^|\s)accent(\s|$)/.test(elem.attrs.class ?? "")) {
    style.style = "stroke: var(--icon-accent, currentColor)";
  }
  return style;
}

/** Some of Tabler's icons, shown beside Astra's to compare. */
const PREVIEW_TABLER = [
  "air-conditioning", "flame", "snowflake", "droplet", "gauge", "bulb", "plug", "box", "building", "chevron-right",
];

//////////////////////////////////////////////////////////////////////////
// XML
//////////////////////////////////////////////////////////////////////////

/** An element of an SVG file: its tag, attributes, children. */
interface XmlElem {
  /** Its tag, as written. */
  tag: string;

  /** Its attributes, values decoded. */
  attrs: Record<string, string>;

  /** Its child elements; text between them is dropped. */
  children: XmlElem[];
}

/**
 * Return the root element of XML `text`: enough of XML for an
 * SVG file a design tool writes. Throw if it is not well formed.
 */
function parseXml(text: string): XmlElem {
  const stack: XmlElem[] = [{ tag: "", attrs: {}, children: [] }];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[[\s\S]*?\]\]>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+|</g;
  for (const m of text.matchAll(token)) {
    const [all, close, open, attrText, selfClose] = m;
    const top = stack[stack.length - 1];
    if (open !== undefined) {
      const elem: XmlElem = { tag: open, attrs: parseAttrs(attrText), children: [] };
      top.children.push(elem);
      if (selfClose !== "/") {
        stack.push(elem);
      }
    } else if (close !== undefined) {
      if (close !== top.tag) {
        throw new Error(`not well formed: </${close}> closes <${top.tag || "nothing"}>`);
      }
      stack.pop();
    } else if (all === "<") {
      throw new Error("not well formed: a stray <");
    }
  }
  if (stack.length !== 1) {
    throw new Error(`not well formed: <${stack[stack.length - 1].tag}> is not closed`);
  }
  const roots = stack[0].children;
  if (roots.length !== 1) {
    throw new Error(`not well formed: ${roots.length} root elements`);
  }
  return roots[0];
}

/** Return the attributes in `text`, their values decoded. */
function parseAttrs(text: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of text.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[m[1]] = decode(m[2] ?? m[3]);
  }
  return attrs;
}

/** Return `s` with XML's character references decoded. */
function decode(s: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (ref, body: string) => {
    if (body.startsWith("#")) {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return named[body] ?? ref;
  });
}

/** Return `s` escaped for an XML attribute value or text. */
function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
