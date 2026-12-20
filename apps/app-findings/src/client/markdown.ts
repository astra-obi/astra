// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// markdown
//////////////////////////////////////////////////////////////////////////

/**
 * Return basic Markdown `src`, as inspectors write a finding's
 * details, as elements: paragraphs, headings, bulleted and
 * numbered lists, bold, italics, code, and links. It is built
 * as elements, never parsed as HTML, so nothing in it can
 * become markup; a link goes only to an http(s) URL or a path
 * on this site.
 */
export function markdown(src: string): DocumentFragment {
  const out = document.createDocumentFragment();
  let para: string[] = [];
  let list: { ordered: boolean; elem: HTMLElement } | undefined;

  const endPara = () => {
    if (para.length > 0) {
      out.append(elem("p", inline(para.join(" "))));
      para = [];
    }
  };

  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const item = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(line);
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (line.trim() === "") {
      endPara();
      list = undefined;
    } else if (heading !== null) {
      endPara();
      list = undefined;
      // below the page's own headings
      out.append(elem(`h${Math.min(6, 2 + heading[1].length)}`, inline(heading[2])));
    } else if (item !== null) {
      endPara();
      const ordered = item[1] !== undefined;
      if (list === undefined || list.ordered !== ordered) {
        list = { ordered, elem: elem(ordered ? "ol" : "ul", []) };
        out.append(list.elem);
      }
      list.elem.append(elem("li", inline(item[2])));
    } else if (list !== undefined && /^\s+\S/.test(raw)) {
      // more of the list item above
      list.elem.lastElementChild?.append(" ", ...inline(line.trim()));
    } else {
      list = undefined;
      para.push(line.trim());
    }
  }
  endPara();
  return out;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Code, bold, italics, or a link, the first in a line. */
const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/;

/** Return inline Markdown `text` as text and elements. */
function inline(text: string): (Node | string)[] {
  const out: (Node | string)[] = [];
  let rest = text;
  for (let m = INLINE.exec(rest); m !== null; m = INLINE.exec(rest)) {
    if (m.index > 0) {
      out.push(rest.slice(0, m.index));
    }
    const tok = m[0];
    if (m[1] !== undefined) {
      out.push(elem("code", [tok.slice(1, -1)]));
    } else if (m[2] !== undefined) {
      out.push(elem("strong", inline(tok.slice(2, -2))));
    } else if (m[3] !== undefined) {
      out.push(elem("em", inline(tok.slice(1, -1))));
    } else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok) ?? [tok, tok, ""];
      out.push(isSafe(href) ? link(href, inline(label)) : label);
    }
    rest = rest.slice(m.index + tok.length);
  }
  if (rest !== "") {
    out.push(rest);
  }
  return out;
}

/** Return a link to `href`; to another site, in a new tab. */
function link(href: string, content: (Node | string)[]): HTMLElement {
  const a = elem("a", content);
  a.setAttribute("href", href);
  if (/^https?:/i.test(href)) {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  }
  return a;
}

/** Return true if `href` is an http(s) URL or a path here. */
function isSafe(href: string): boolean {
  return /^https?:\/\//i.test(href) || (href.startsWith("/") && !href.startsWith("//"));
}

/** Return a `tag` element holding `content`. */
function elem(tag: string, content: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  e.append(...content);
  return e;
}
