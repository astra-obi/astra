// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// html
//////////////////////////////////////////////////////////////////////////

/**
 * Return the element the markup describes. Write it as HTML in a
 * template literal, with `${}` for values, which are never read
 * as markup, so they need no escaping:
 *
 *     html`<a class="link" href="${url}">${name}</a>`
 *
 * In content, a string or number shows as text, a node as
 * itself, and an array as each of its items; `null`,
 * `undefined`, and `false` show nothing, so `${cond && value}`
 * works. In an attribute value, a string or number shows as
 * text; `null`, `undefined`, or `false` as the whole value
 * drops the attribute. Values can't be tag or attribute names.
 *
 * Whitespace that spans lines, between tags, is dropped, so the
 * markup can be indented. Throw if the markup is not one
 * element.
 */
export function html(
  strings: TemplateStringsArray,
  ...values: (Node | string | number | false | null | undefined | readonly (Node | string | number | false | null | undefined)[])[]
): HTMLElement {
  // join the markup, marking each value: a comment in content, a
  // token in an attribute
  let markup = "";
  let state: ScanState = "text";
  for (let i = 0; i < strings.length; i++) {
    const s = strings[i];
    for (let j = 0; j < s.length; j++) {
      state = scan(state, s, j);
    }
    markup += s;
    if (i < values.length) {
      markup += state === "text" ? `<!--${MARK}${i}-->` : `${MARK}${i}-`;
    }
  }

  // parse it, then put each value in place of its mark
  const template = document.createElement("template");
  template.innerHTML = markup.trim();
  const frag = document.importNode(template.content, true);
  dropIndents(frag);
  fillAttrs(frag, values);
  fillContent(frag, values);
  if (frag.childNodes.length !== 1 || !(frag.firstChild instanceof HTMLElement)) {
    throw new Error("html: markup must be one element");
  }
  return frag.firstChild;
}

/** A value for `html`: in content, arrays may nest. */
type Value = Node | string | number | false | null | undefined | readonly Value[];

/** Prefix of the marks `html` puts in place of values. */
const MARK = "astra-html-";

/** Where `html`'s scan is: in content, a tag, or a quoted value. */
type ScanState = "text" | "tag" | "\"" | "'";

/** Return the scan state after char `j` of `s`. */
function scan(state: ScanState, s: string, j: number): ScanState {
  const c = s[j];
  switch (state) {
    case "text":
      return c === "<" && /[A-Za-z/!]/.test(s[j + 1] ?? "") ? "tag" : "text";
    case "tag":
      return c === "\"" || c === "'" ? c : c === ">" ? "text" : "tag";
    default:
      return c === state ? "tag" : state;
  }
}

/**
 * Drop the text in `frag` that is only whitespace spanning
 * lines: the markup's indents. Leave `<pre>` and `<textarea>`.
 */
function dropIndents(frag: DocumentFragment): void {
  const walker = document.createTreeWalker(frag, NodeFilter.SHOW_TEXT);
  const indents: Text[] = [];
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    if (/^\s*$/.test(t.data) && t.data.includes("\n") && t.parentElement?.closest("pre, textarea") == null) {
      indents.push(t);
    }
  }
  for (const t of indents) {
    t.remove();
  }
}

/** Put values in place of the marks in `frag`'s attributes. */
function fillAttrs(frag: DocumentFragment, values: Value[]): void {
  const whole = new RegExp(`^${MARK}(\\d+)-$`);
  const any = new RegExp(`${MARK}(\\d+)-`, "g");
  for (const e of frag.querySelectorAll("*")) {
    for (const attr of [...e.attributes]) {
      if (attr.name.includes(MARK)) {
        throw new Error("html: a value can't be an attribute name");
      }
      if (!attr.value.includes(MARK)) {
        continue;
      }
      const m = whole.exec(attr.value);
      const v = m === null ? undefined : values[Number(m[1])];
      if (m !== null && (v === null || v === undefined || v === false)) {
        e.removeAttribute(attr.name);
      } else {
        attr.value = attr.value.replace(any, (_, n: string) => attrText(values[Number(n)]));
      }
    }
  }
}

/** Return `v` as attribute text; throw if it is a node or array. */
function attrText(v: Value): string {
  if (v === null || v === undefined || v === false) {
    return "";
  }
  if (typeof v === "string" || typeof v === "number") {
    return String(v);
  }
  throw new Error("html: an attribute value must be a string or number");
}

/** Put values in place of the marks in `frag`'s content. */
function fillContent(frag: DocumentFragment, values: Value[]): void {
  const walker = document.createTreeWalker(frag, NodeFilter.SHOW_COMMENT);
  const marks: Comment[] = [];
  while (walker.nextNode()) {
    const c = walker.currentNode as Comment;
    if (c.data.startsWith(MARK)) {
      marks.push(c);
    }
  }
  for (const c of marks) {
    c.replaceWith(...nodes(values[Number(c.data.slice(MARK.length))]));
  }
}

/** Return the nodes `v` shows as in content. */
function nodes(v: Value): Node[] {
  if (v === null || v === undefined || v === false) {
    return [];
  }
  if (typeof v === "string" || typeof v === "number") {
    return [document.createTextNode(String(v))];
  }
  if (v instanceof Node) {
    return [v];
  }
  return (v as readonly Value[]).flatMap(nodes);
}

//////////////////////////////////////////////////////////////////////////
// Popover placement
//////////////////////////////////////////////////////////////////////////

/**
 * Place `popover` under `button` each time it opens, with their
 * left or right edges in line, as `align` says. If it doesn't
 * fit under the button, it goes above it, and it moves in from
 * the edges of the window. Call this once for each popover:
 *
 *     const button = html`<button popovertarget="more">More</button>`;
 *     const popup = html`<div id="more" popover>Details</div>`;
 *     placeUnder(popup, button, "left");
 */
export function placeUnder(popover: HTMLElement, button: Element, align: "left" | "right"): void {
  place(popover, button, align, "under");
}

/**
 * @nodoc Place a popover above its button each time it opens,
 * aligned to the button's left or right edge, moved to fit the
 * viewport.
 */
export function placeAbove(popover: HTMLElement, button: Element, align: "left" | "right"): void {
  place(popover, button, align, "above");
}

/**
 * Place `popover` by `button` each time it opens: on `side` of
 * it, aligned to its left or right edge. If it doesn't fit on
 * `side` but does on the other, it goes there; then it moves in
 * to be wholly in the viewport, or as much of it as fits, from
 * its top left.
 */
function place(popover: HTMLElement, button: Element, align: "left" | "right", side: "under" | "above"): void {
  popover.addEventListener("toggle", (e) => {
    if ((e as ToggleEvent).newState !== "open") {
      return;
    }
    // measure it at the top left, where the viewport's edge
    // can't squeeze it
    Object.assign(popover.style, { top: "0px", left: "0px", right: "auto", bottom: "auto" });
    const b = button.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    const view = document.documentElement;
    const under = b.bottom + GAP;
    const above = b.top - GAP - height;
    const fitsUnder = under + height <= view.clientHeight - EDGE;
    const fitsAbove = above >= EDGE;
    const top = side === "under"
      ? (fitsUnder || !fitsAbove ? under : above)
      : (fitsAbove || !fitsUnder ? above : under);
    const left = align === "left" ? b.left : b.right - width;
    popover.style.top = `${within(top, view.clientHeight - height)}px`;
    popover.style.left = `${within(left, view.clientWidth - width)}px`;
  });
}

/**
 * Return `v` moved to be at least `EDGE` from 0 and at most
 * `max` less `EDGE`; at `EDGE` if it can't be both.
 */
function within(v: number, max: number): number {
  return Math.max(EDGE, Math.min(v, max - EDGE));
}

/** The gap between a popover and its button, in px. */
const GAP = 6;

/** The least space between a popover and the viewport's edge. */
const EDGE = 8;
