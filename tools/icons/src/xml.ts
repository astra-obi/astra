// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Enough of XML for the SVG files design tools write: for the
// icons, and the schematics' tiles.
//

//////////////////////////////////////////////////////////////////////////
// XmlElem
//////////////////////////////////////////////////////////////////////////

/** An element of an SVG file: its tag, attributes, children. */
export interface XmlElem {
  /** Its tag, as written. */
  tag: string;

  /** Its attributes, values decoded. */
  attrs: Record<string, string>;

  /** Its child elements. */
  children: XmlElem[];

  /** The text directly inside it, decoded: "21.9 °C". */
  text: string;
}

//////////////////////////////////////////////////////////////////////////
// parseXml
//////////////////////////////////////////////////////////////////////////

/**
 * Return the root element of XML `text`: enough of XML for an
 * SVG file a design tool writes. Throw if it is not well formed.
 */
export function parseXml(text: string): XmlElem {
  const stack: XmlElem[] = [{ tag: "", attrs: {}, children: [], text: "" }];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[[\s\S]*?\]\]>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+|</g;
  for (const m of text.matchAll(token)) {
    const [all, close, open, attrText, selfClose] = m;
    const top = stack[stack.length - 1];
    if (open !== undefined) {
      const elem: XmlElem = { tag: open, attrs: parseAttrs(attrText), children: [], text: "" };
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
    } else if (all.startsWith("<![CDATA[")) {
      top.text += all.slice(9, -3);
    } else if (!all.startsWith("<")) {
      top.text += decode(all);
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
export function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
