// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// readDts: read a .d.ts file, as tsc writes one, into its
// imports, re-exports, and declarations, each with its doc
// comment
//
// tsc writes declarations in one regular layout: no code, a
// statement per line or block, class members one to a line (a
// type literal may span lines), and only /** */ comments kept.
// So this reads that layout, not all of TypeScript, and throws
// on anything else: nothing is ever left out quietly.
//

//////////////////////////////////////////////////////////////////////////
// Dts
//////////////////////////////////////////////////////////////////////////

/** A .d.ts file, read. */
export interface Dts {
  /** Names it imports. */
  imports: DtsImport[];

  /** Names it exports from other modules. */
  reexports: DtsReexport[];

  /** Its declarations, exported or not, in order. */
  decls: DtsDecl[];
}

/** A name imported. */
export interface DtsImport {
  /** Name here. */
  local: string;

  /** Name in its module; "default" or "*" for those imports. */
  name: string;

  /** Module specifier: "./dom.ts", "@astra-obi/shared/model". */
  from: string;
}

/** A name exported from another module; "*" for all of them. */
export interface DtsReexport {
  /** Name exported as. */
  as: string;

  /** Name in its module. */
  name: string;

  /** Module specifier. */
  from: string;
}

/** What a declaration is. */
export type DtsDeclKind = "class" | "interface" | "type" | "function" | "const";

/** A declaration. */
export interface DtsDecl {
  /** What it is. */
  kind: DtsDeclKind;

  /** Name. */
  name: string;

  /** Whether the module exports it. */
  exported: boolean;

  /**
   * The declaration, less `export`, `declare`, and its body:
   * "abstract class Comp".
   */
  head: string;

  /**
   * The types it extends or implements, each as written:
   * "Comp", "B<C>", "Omit<Point, \"id\">".
   */
  bases: string[];

  /** Doc comment. */
  doc: string;

  /** A class's or interface's members, less private ones. */
  members: DtsMember[];

  /** Where it starts in the .d.ts. */
  at: DtsPos;
}

/** What a member is. */
export type DtsMemberKind = "constructor" | "field" | "method" | "getter" | "setter" | "index";

/** A member of a class or interface. */
export interface DtsMember {
  /** What it is. */
  kind: DtsMemberKind;

  /** Name; "constructor"; "[]" for an index signature. */
  name: string;

  /** The declaration: "abstract render(): Child[]". */
  text: string;

  /** Doc comment. */
  doc: string;

  /** Where it starts in the .d.ts. */
  at: DtsPos;
}

/** A place in a .d.ts, as source maps count: from 0. */
export interface DtsPos {
  /** Line, from 0. */
  line: number;

  /** Column, from 0. */
  col: number;
}

/**
 * Return `text`, a .d.ts file, read. Throw if it is not in tsc's
 * layout.
 */
export function readDts(text: string): Dts {
  const dts: Dts = { imports: [], reexports: [], decls: [] };
  const starts = [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const pos = (at: number): DtsPos => {
    const line = starts.findLastIndex((s) => s <= at);
    return { line, col: at - starts[line] };
  };
  for (const s of split(text, true, 0)) {
    try {
      readStatement(s, dts, pos);
    } catch (err) {
      const line = s.text.split("\n")[0];
      throw new Error(`${(err as Error).message}: ${line}`);
    }
  }
  return dts;
}

//////////////////////////////////////////////////////////////////////////
// Statements
//////////////////////////////////////////////////////////////////////////

const NAME = String.raw`[A-Za-z_$][\w$]*`;

/**
 * Read statement `s` into `dts`; `pos` returns where an offset
 * in the file is.
 */
function readStatement(s: Chunk, dts: Dts, pos: (at: number) => DtsPos): void {
  const t = s.text;
  let m: RegExpExecArray | null;

  // import ... from "..."
  if ((m = /^import\s+(?:type\s+)?([\s\S]+?)\s+from\s+["']([^"']+)["']$/.exec(t))) {
    dts.imports.push(...readImportClause(m[1], m[2]));
    return;
  }
  if (/^import\s+["']/.test(t)) return;

  // export {}, export { a } from "...", export * from "..."
  if ((m = /^export\s+(?:type\s+)?\{([^}]*)\}(?:\s+from\s+["']([^"']+)["'])?$/.exec(t))) {
    const names = readNames(m[1]);
    if (m[2] === undefined) {
      for (const n of names) exportLocal(dts, n.name);
    } else {
      for (const n of names) dts.reexports.push({ as: n.local, name: n.name, from: m[2] });
    }
    return;
  }
  if ((m = /^export\s+\*\s+from\s+["']([^"']+)["']$/.exec(t))) {
    dts.reexports.push({ as: "*", name: "*", from: m[1] });
    return;
  }

  // declarations
  const decl = /^(export\s+)?(?:default\s+)?(?:declare\s+)?/.exec(t)!;
  const exported = decl[1] !== undefined;
  const rest = t.slice(decl[0].length);
  if ((m = new RegExp(`^(?:abstract\\s+)?(class|interface)\\s+(${NAME})`).exec(rest))) {
    const open = bodyStart(rest);
    const head = rest.slice(0, open).trim();
    const body = s.at + decl[0].length + open + 1;
    dts.decls.push({
      kind: m[1] as "class" | "interface",
      name: m[2],
      exported,
      head,
      bases: readBases(head.slice(m[0].length)),
      doc: s.doc,
      members: split(rest.slice(open + 1, -1), false, body).flatMap((m) => readMember(m, pos)),
      at: pos(s.at),
    });
    return;
  }
  if ((m = new RegExp(`^(type|function|const|let|var)\\s+(${NAME})`).exec(rest))) {
    const kind = m[1] === "type" ? "type" : m[1] === "function" ? "function" : "const";
    dts.decls.push({ kind, name: m[2], exported, head: rest, bases: [], doc: s.doc, members: [], at: pos(s.at) });
    return;
  }
  throw new Error("astradoc cannot read this statement");
}

/** Return the names an import clause brings in, from `from`. */
function readImportClause(clause: string, from: string): DtsImport[] {
  const imports: DtsImport[] = [];
  const braces = /\{([^}]*)\}/.exec(clause);
  if (braces) {
    for (const n of readNames(braces[1])) imports.push({ local: n.local, name: n.name, from });
  }
  const others = clause.replace(/\{[^}]*\}/, "").split(",").map((p) => p.trim());
  for (const other of others.filter((p) => p !== "")) {
    let m: RegExpExecArray | null;
    if ((m = new RegExp(`^\\*\\s+as\\s+(${NAME})$`).exec(other))) {
      imports.push({ local: m[1], name: "*", from });
    } else if ((m = new RegExp(`^(${NAME})$`).exec(other))) {
      imports.push({ local: m[1], name: "default", from });
    } else {
      throw new Error("astradoc cannot read this import");
    }
  }
  return imports;
}

/** Return the names in a `{ a, type b, c as d }` list. */
function readNames(list: string): { name: string; local: string }[] {
  return list
    .split(",")
    .map((n) => n.trim().replace(/^type\s+/, ""))
    .filter((n) => n !== "")
    .map((n) => {
      const m = new RegExp(`^(${NAME})(?:\\s+as\\s+(${NAME}))?$`).exec(n);
      if (!m) throw new Error(`astradoc cannot read the name "${n}"`);
      return { name: m[1], local: m[2] ?? m[1] };
    });
}

/** Mark declaration `name` exported, by `export { name }`. */
function exportLocal(dts: Dts, name: string): void {
  const decls = dts.decls.filter((d) => d.name === name);
  if (decls.length === 0) throw new Error(`astradoc cannot find "${name}" to export`);
  for (const d of decls) d.exported = true;
}

/**
 * Return the types a class or interface head extends or
 * implements, each as written: `rest`, the head after its name,
 * such as "<C> extends Comp implements A, B<C>".
 */
function readBases(rest: string): string[] {
  const clauses = skipAngles(rest).trim();
  const bases: string[] = [];
  const re = /\b(?:extends|implements)\s+/g;
  const starts = [...clauses.matchAll(re)];
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : clauses.length;
    for (const item of splitTop(clauses.slice(s.index + s[0].length, end))) {
      if (new RegExp(`^${NAME}`).test(item.trim())) bases.push(item.trim());
    }
  });
  return bases;
}

/** Return `text` less a leading `<...>`, a type's parameters. */
function skipAngles(text: string): string {
  const t = text.trimStart();
  if (!t.startsWith("<")) return t;
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "<") depth++;
    else if (t[i] === ">" && t[i - 1] !== "=") {
      depth--;
      if (depth === 0) return t.slice(i + 1);
    }
  }
  throw new Error("astradoc cannot find the end of the type parameters");
}

//////////////////////////////////////////////////////////////////////////
// Members
//////////////////////////////////////////////////////////////////////////

const MODIFIERS = /^(private|protected|public|static|abstract|readonly|declare|override|accessor)\s+/;

/** Return member `s`, read; none if it is private. */
function readMember(s: Chunk, pos: (at: number) => DtsPos): DtsMember[] {
  let rest = s.text;
  let priv = false;
  let m: RegExpExecArray | null;
  while ((m = MODIFIERS.exec(rest))) {
    if (m[1] === "private") priv = true;
    rest = rest.slice(m[0].length);
  }
  if (priv || rest.startsWith("#")) return [];
  const member = (kind: DtsMemberKind, name: string): DtsMember[] => [
    { kind, name, text: s.text, doc: s.doc, at: pos(s.at) },
  ];
  if (/^constructor\s*\(/.test(rest)) return member("constructor", "constructor");
  if ((m = new RegExp(`^(get|set)\\s+(${NAME})\\s*\\(`).exec(rest))) {
    return member(m[1] === "get" ? "getter" : "setter", m[2]);
  }
  if (new RegExp(`^\\[${NAME}\\s*:`).test(rest)) return member("index", "[]");
  if ((m = new RegExp(`^(${NAME})\\??\\s*([(<:])`).exec(rest))) {
    return member(m[2] === ":" ? "field" : "method", m[1]);
  }
  throw new Error(`astradoc cannot read this member: ${s.text.split("\n")[0]}`);
}

//////////////////////////////////////////////////////////////////////////
// Scanning
//////////////////////////////////////////////////////////////////////////

/** A statement or member, with the doc comment before it. */
interface Chunk {
  /** Its text, less a closing `;`; later lines dedented. */
  text: string;

  /** The doc comment before it, less its comment marks. */
  doc: string;

  /** Its offset in the file. */
  at: number;
}

/**
 * Return `text`, at offset `base` in its file, split into
 * statements (`top`) or class members, each with the doc comment
 * before it. A chunk ends at a `;` outside brackets and strings,
 * or, for a top-level class or interface, at the `}` that closes
 * its body.
 */
function split(text: string, top: boolean, base: number): Chunk[] {
  const chunks: Chunk[] = [];
  let doc = "";
  let start = -1;
  let depth = 0;
  const end = (to: number) => {
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    chunks.push({ text: dedent(text.slice(start, to).trim(), start - lineStart), doc, at: base + start });
    doc = "";
    start = -1;
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (start < 0) {
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (text.startsWith("/**", i)) {
        const close = text.indexOf("*/", i + 3);
        if (close < 0) throw new Error("astradoc found a comment that does not close");
        doc = docText(text.slice(i + 3, close));
        i = close + 2;
        continue;
      }
      if (text.startsWith("//", i)) {
        i = skipLine(text, i);
        continue;
      }
      start = i;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(text, i);
      continue;
    }
    if (text.startsWith("/*", i)) {
      const close = text.indexOf("*/", i + 2);
      if (close < 0) throw new Error("astradoc found a comment that does not close");
      i = close + 2;
      continue;
    }
    if (c === "(" || c === "{" || c === "[") {
      depth++;
    } else if (c === ")" || c === "}" || c === "]") {
      depth--;
      if (depth < 0) throw new Error("astradoc found a bracket that does not open");
      if (depth === 0 && c === "}" && top && isBlockDecl(text.slice(start, i))) {
        end(i + 1);
        i++;
        continue;
      }
    } else if (c === ";" && depth === 0) {
      end(i);
      i++;
      continue;
    }
    i++;
  }
  if (depth !== 0 || start >= 0) throw new Error("astradoc found a statement that does not end");
  return chunks;
}

/**
 * Return whether a statement so far is a declaration with a
 * body: a class or interface, or one astradoc does not read,
 * such as an enum, so that it throws naming it.
 */
function isBlockDecl(text: string): boolean {
  const head = text.slice(0, text.indexOf("{"));
  return /(^|\s)(class|interface|enum|namespace|module)\s/.test(head);
}

/** Return the index of the `{` opening a class's body. */
function bodyStart(text: string): number {
  let depth = 0;
  let open = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(text, i) - 1;
    } else if (text.startsWith("/*", i)) {
      const close = text.indexOf("*/", i + 2);
      if (close < 0) throw new Error("astradoc found a comment that does not close");
      i = close + 1;
    } else if (text.startsWith("//", i)) {
      i = skipLine(text, i) - 1;
    } else if (c === "(" || c === "{" || c === "[") {
      if (depth === 0) open = i;
      depth++;
    } else if (c === ")" || c === "}" || c === "]") {
      depth--;
      if (depth === 0 && i === text.length - 1 && c === "}") return open;
    }
  }
  throw new Error("astradoc cannot find the body");
}

/** Return `text` split at commas outside brackets. */
function splitTop(text: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ("({[<".includes(c)) depth++;
    else if (")}]".includes(c) || (c === ">" && text[i - 1] !== "=")) depth--;
    else if (c === "," && depth === 0) {
      items.push(text.slice(from, i));
      from = i + 1;
    }
  }
  items.push(text.slice(from));
  return items;
}

/** Return the index after the string starting at `i`. */
function skipString(text: string, i: number): number {
  const quote = text[i];
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === "\\") j++;
    else if (text[j] === quote) return j + 1;
  }
  throw new Error("astradoc found a string that does not close");
}

/** Return the index after the line at `i`. */
function skipLine(text: string, i: number): number {
  const nl = text.indexOf("\n", i);
  return nl < 0 ? text.length : nl + 1;
}

/**
 * Return `text` with up to `indent` spaces cut from each line
 * after the first.
 */
function dedent(text: string, indent: number): string {
  return text
    .split("\n")
    .map((line, i) => (i === 0 ? line : line.slice(Math.min(indent, line.length - line.trimStart().length))))
    .join("\n");
}

/**
 * Return a doc comment's text, from `inner`, what its marks
 * enclose: each line less its leading `*`.
 */
export function docText(inner: string): string {
  const lines = inner.split("\n").map((l) => l.replace(/^\s*\*? ?/, "").trimEnd());
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines.join("\n");
}
