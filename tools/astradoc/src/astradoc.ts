// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// makeDocs: make the docs of packages from their modules' .d.ts
// files and header comments
//
// A type's page is {pkg}/{Type}, so a type's name is unique in
// its package; makeDocs throws if two share one. A name in a
// signature links to the type it means in that module: one it
// declares, or one it imports, followed through re-exports.
// Names of types not documented, such as Node's or the DOM's,
// stay text.
//
// A type lists the members it inherits from each documented
// base. One built by `Omit` or `Pick` is not a kind of its base,
// just shaped from it: the members copied are its own, and the
// base is left out of its signature.
//
// A declaration is documented if it is exported, and its doc
// comment does not start with `@nodoc`: for what must be public
// to work, such as `toJSON()`, but is not part of the API. Text
// may follow, such as why. `@nodoc` anywhere else is an error,
// so one misplaced is not quietly ignored.
//
// A private module, one its package doesn't export, is not
// documented. But what a public module re-exports from it is, as
// that public module's own, since that is where to import it.
//

import { SourceMap } from "node:module";
import { posix } from "node:path";
import type {
  DocInherited,
  DocMember,
  DocModule,
  DocPackage,
  DocPackageInfo,
  DocType,
  DocTypeKind,
  Sig,
} from "./doc.ts";
import { type Dts, type DtsDecl, type DtsPos, readDts } from "./dts-reader.ts";

//////////////////////////////////////////////////////////////////////////
// Inputs and output
//////////////////////////////////////////////////////////////////////////

/** A module to document. */
export interface SourceModule {
  /** Its package's id: "client". */
  pkg: string;

  /** Path in the package, less its extension: "store/store". */
  path: string;

  /** Its file, in the repo: "core/server/src/store/store.ts". */
  file: string;

  /** Its .d.ts file, as tsc writes it. */
  dts: string;

  /** The .d.ts file's source map, back to its file. */
  dtsMap: string;

  /** Its header comment, as headerDoc() returns it. */
  header: string;

  /** Whether its package doesn't export it; false if not given. */
  private?: boolean;
}

/** The docs: each package, with its types. */
export interface Docs {
  /** Each package, in order. */
  packages: DocPackage[];

  /** Every type, by ref: "client/Comp". */
  types: Map<string, DocType>;
}

/**
 * Return the docs of `pkgs`, from `modules`. Throw if a .d.ts is
 * not tsc's layout, or two types in a package share a name.
 */
export function makeDocs(pkgs: DocPackageInfo[], modules: SourceModule[]): Docs {
  const linker = new Linker(modules);
  const types = new Map<string, DocType>();
  const copies = new Map<string, Copy[]>();
  const packages = pkgs.map((info): DocPackage => {
    const pkg: DocPackage = { ...info, modules: [], types: [] };
    for (const mod of linker.modules.filter((m) => m.src.pkg === info.id)) {
      const published = linker.published(mod.id);
      const docMod: DocModule = {
        name: importPath(info, mod.src.path),
        file: mod.src.file,
        doc: mod.src.header,
        types: [],
        members: [],
        reexports: mod.dts.reexports
          .filter((r) => r.as !== "*" && !published.some((p) => p.decl.name === r.as))
          .map((r) => ({ name: r.as, ref: linker.ref(mod.id, r.as) })),
      };
      checkNodoc(linker, mod.id, mod.dts.decls);
      for (const p of published) checkNodoc(linker, p.id, [p.decl]);
      const decls = [...mod.dts.decls.map((decl) => ({ id: mod.id, decl })), ...published];
      for (const { id, decl: d } of decls.filter(({ decl }) => decl.exported && !isNodoc(decl.doc))) {
        if (d.kind === "function" || d.kind === "const") {
          docMod.members.push({
            name: d.name,
            kind: d.kind,
            sig: linker.sig(id, d.head),
            line: linker.line(id, d.at),
            doc: d.doc,
          });
          continue;
        }
        const ref = `${info.id}/${d.name}`;
        const type = types.get(ref);
        if (type !== undefined) {
          throw new Error(`astradoc: two types named ${d.name}, in ${type.module} and ${docMod.name}`);
        }
        const made = docType(linker, info, id, docMod.name, d);
        types.set(ref, made.type);
        copies.set(ref, made.copy);
        docMod.types.push(d.name);
      }
      pkg.modules.push(docMod);
    }
    pkg.types = [...types.values()]
      .filter((t) => t.package === info.name)
      .map(({ name, kind, module, doc }) => ({ name, kind, module, doc }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return pkg;
  });
  resolveBases(types, copies);

  // a type's other exporters, such as a barrel
  for (const pkg of packages) {
    for (const mod of pkg.modules) {
      for (const r of mod.reexports) {
        if (r.ref !== undefined) types.get(r.ref)?.reexportedBy.push(mod.name);
      }
    }
  }
  return { packages, types };
}

/** Members to copy from type `from`: by `Omit` or `Pick`. */
interface Copy {
  /** The type copied from: "shared/Point". */
  from: string;

  /** Whether to copy only `keys`, or all but them. */
  pick: boolean;

  /** The member names. */
  keys: string[];
}

/**
 * Return the doc of type `d`, of module `id` (`module`), less
 * what it inherits; and what its `Omit` and `Pick` bases copy.
 */
function docType(
  linker: Linker,
  info: DocPackageInfo,
  id: string,
  module: string,
  d: DtsDecl,
): { type: DocType; copy: Copy[] } {
  const bases: string[] = [];
  const copy: Copy[] = [];
  let head = d.head;
  for (const b of d.bases) {
    const c = readCopy(linker, id, b);
    if (c !== undefined) {
      copy.push(c);
      head = dropBase(head, b);
      continue;
    }
    const ref = linker.ref(id, /^[\w$]+/.exec(b)![0]);
    if (ref !== undefined) bases.push(ref);
  }
  const type: DocType = {
    name: d.name,
    kind: d.kind as DocTypeKind,
    module,
    doc: d.doc,
    package: info.name,
    file: linker.file(id),
    line: linker.line(id, d.at),
    reexportedBy: [],
    sig: linker.sig(id, head, d.name),
    bases,
    members: d.members.filter((m) => !isNodoc(m.doc)).map((m): DocMember => ({
      name: m.name,
      kind: m.kind,
      sig: linker.sig(id, m.text),
      line: linker.line(id, m.at),
      doc: m.doc,
    })),
    inherited: [],
  };
  return { type, copy };
}

/**
 * Return what base `b`, of a type in module `id`, copies, if it
 * is `Omit` or `Pick` of a documented type by literal keys:
 * `Omit<Point, "id">`. Undefined otherwise.
 */
function readCopy(linker: Linker, id: string, b: string): Copy | undefined {
  const m = /^(Omit|Pick)<\s*([\w$]+)\s*,(.*)>$/s.exec(b);
  if (m === null) return undefined;
  const from = linker.ref(id, m[2]);
  const keys = m[3].split("|").map((k) => /^\s*(?:"([^"]*)"|'([^']*)')\s*$/.exec(k));
  if (from === undefined || keys.some((k) => k === null)) return undefined;
  return { from, pick: m[1] === "Pick", keys: keys.map((k) => k![1] ?? k![2]) };
}

/** Return type head `head`, less its base `b`. */
function dropBase(head: string, b: string): string {
  return head
    .replace(b, "")
    .replace(/,\s*,/, ",")
    .replace(/\b(extends|implements)\s*,\s*/, "$1 ")
    .replace(/\s*,\s*(?=\s(?:extends|implements)\b|$)/, "")
    .replace(/\s+(?:extends|implements)\s+(?=(?:extends|implements)\b)/, " ")
    .replace(/\s+(?:extends|implements)\s*$/, "")
    .trim();
}

/**
 * Fill in each of `types`' members copied by `Omit` or `Pick`
 * (`copies`, by type), then the members each inherits.
 */
function resolveBases(types: Map<string, DocType>, copies: Map<string, Copy[]>): void {
  // a type's own members, with any copied; each type once
  const done = new Set<string>();
  const own = (ref: string): DocType | undefined => {
    const type = types.get(ref);
    if (type === undefined || done.has(ref)) return type;
    done.add(ref);
    for (const c of copies.get(ref) ?? []) {
      const src = own(c.from);
      if (src === undefined) continue;
      const declared = new Set(type.members.map((m) => m.name));
      const all = [
        ...src.members.map((m) => ({ m, file: m.file ?? src.file })),
        ...inherited(c.from).flatMap((g) => g.members.map((m) => ({ m, file: m.file ?? g.file }))),
      ];
      for (const { m, file } of all) {
        if (m.kind === "constructor" || declared.has(m.name) || c.keys.includes(m.name) !== c.pick) continue;
        const { file: _, ...rest } = m;
        type.members.push(file === type.file ? rest : { ...rest, file });
      }
    }
    return type;
  };

  // the members a type inherits, from its bases, nearest first
  const inherited = (ref: string): DocInherited[] => {
    const type = own(ref);
    if (type === undefined) return [];
    const seen = new Set(type.members.map((m) => m.name));
    const visited = new Set([ref]);
    const groups: DocInherited[] = [];
    const walk = (base: string) => {
      if (visited.has(base)) return;
      visited.add(base);
      const t = own(base);
      if (t === undefined) return;
      const members = t.members.filter((m) => m.kind !== "constructor" && !seen.has(m.name));
      for (const m of members) seen.add(m.name);
      if (members.length > 0) groups.push({ from: base, file: t.file, members });
      for (const b of t.bases) walk(b);
    };
    for (const b of type.bases) walk(b);
    return groups;
  };

  for (const ref of types.keys()) own(ref);
  for (const [ref, type] of types) type.inherited = inherited(ref);
}

/** Return the import path of module `path` of package `info`. */
function importPath(info: DocPackageInfo, path: string): string {
  return `${info.name}/${path}`;
}

/**
 * Return a module's header comment, from its source `text`: the
 * `//` lines after the license, less their marks.
 */
export function headerDoc(text: string): string {
  const lines = text.split("\n");
  let i = 0;
  while (i < lines.length && /^\/\/ (Copyright|SPDX)/.test(lines[i])) i++;
  while (i < lines.length && lines[i].trim() === "") i++;
  const doc: string[] = [];
  for (; i < lines.length && lines[i].startsWith("//"); i++) {
    doc.push(lines[i].replace(/^\/\/ ?/, ""));
  }
  while (doc.length > 0 && doc[0].trim() === "") doc.shift();
  while (doc.length > 0 && doc[doc.length - 1].trim() === "") doc.pop();
  return doc.join("\n");
}

//////////////////////////////////////////////////////////////////////////
// Linker
//////////////////////////////////////////////////////////////////////////

/** A module, read. */
interface Module {
  /** Id: "{pkg}/{path}". */
  id: string;

  /** The module. */
  src: SourceModule;

  /** Its .d.ts, read. */
  dts: Dts;

  /** Its .d.ts's source map. */
  map: SourceMap;
}

/** A declaration, and the module it is in. */
interface Declared {
  /** Id of the module. */
  id: string;

  /** The declaration. */
  decl: DtsDecl;
}

/** What each name means in each module, to link signatures. */
class Linker {
  /** Every public module, in the order given. */
  readonly modules: Module[];

  /**
   * Every public module, and each private one they re-export
   * from, by id. No other private module is read.
   */
  readonly #byId = new Map<string, Module>();

  /**
   * What each public module re-exports from private ones, by
   * its id. Each is under the first module to re-export it.
   */
  readonly #published = new Map<string, Declared[]>();

  /** Every declaration in `#published`. */
  readonly #isPublished = new Set<DtsDecl>();

  /** Ctor, for `modules`. */
  constructor(modules: SourceModule[]) {
    this.modules = modules.filter((m) => m.private !== true).map(readModule);
    for (const m of this.modules) this.#byId.set(m.id, m);

    // the private modules re-exported from, and any they
    // re-export from in turn
    const unread = new Map(modules.filter((m) => m.private === true).map((m) => [`${m.pkg}/${m.path}`, m]));
    const read = [...this.modules];
    for (const mod of read) {
      for (const r of mod.dts.reexports) {
        const id = moduleId(mod, r.from);
        const src = id === undefined ? undefined : unread.get(id);
        if (id === undefined || src === undefined || this.#byId.has(id)) continue;
        const found = readModule(src);
        this.#byId.set(id, found);
        read.push(found);
      }
    }

    for (const mod of this.modules) {
      const found = this.#privateExports(mod).filter(({ decl }) => !this.#isPublished.has(decl));
      for (const { decl } of found) this.#isPublished.add(decl);
      this.#published.set(mod.id, found);
    }
  }

  /**
   * Return what public module `id` re-exports from private ones
   * and documents as its own.
   */
  published(id: string): readonly Declared[] {
    return this.#published.get(id) ?? [];
  }

  /**
   * Return what `mod` re-exports that a private module declares.
   * Throw if it renames one, as its page is by its own name.
   */
  #privateExports(mod: Module): Declared[] {
    return mod.dts.reexports.flatMap((r) => {
      const from = this.#resolve(mod, r.from);
      if (from === undefined) return [];
      const source = this.#byId.get(from)!;
      if (r.as === "*") {
        if (source.src.private !== true) return [];
        return [
          ...source.dts.decls.filter((d) => d.exported).map((decl) => ({ id: from, decl })),
          ...this.#privateExports(source),
        ];
      }
      const found = this.#declared(from, r.name, 0);
      if (found === undefined || this.#byId.get(found.id)!.src.private !== true) return [];
      if (found.decl.name !== r.as) {
        throw new Error(`astradoc: ${mod.id} exports ${found.decl.name}, of private ${found.id}, as ${r.as}`);
      }
      return [found];
    });
  }

  /**
   * Return what module `id` exports as `name`, following
   * re-exports; undefined if nothing read declares it.
   */
  #declared(id: string, name: string, hops: number): Declared | undefined {
    const mod = this.#byId.get(id);
    if (mod === undefined || hops > 20) return undefined;
    const decl = mod.dts.decls.find((d) => d.exported && d.name === name);
    if (decl !== undefined) return { id, decl };
    for (const r of mod.dts.reexports) {
      const from = r.as === name || r.as === "*" ? this.#resolve(mod, r.from) : undefined;
      const found = from === undefined ? undefined : this.#declared(from, r.as === "*" ? name : r.name, hops + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /**
   * Return the ref of the type `name` means in module `id`:
   * declared there, or imported; undefined if not documented.
   */
  ref(id: string, name: string): string | undefined {
    const mod = this.#byId.get(id);
    if (mod === undefined) return undefined;
    if (this.#declares(mod, name)) return `${mod.src.pkg}/${name}`;
    const imp = mod.dts.imports.find((i) => i.local === name);
    if (imp !== undefined) return this.#exported(this.#resolve(mod, imp.from), imp.name, 0);
    return this.#exported(id, name, 0);
  }

  /** Return module `id`'s file, in the repo. */
  file(id: string): string {
    return this.#byId.get(id)!.src.file;
  }

  /**
   * Return the line, from 1, in module `id`'s file, of `at` in
   * its .d.ts. Throw if the source map does not say.
   */
  line(id: string, at: DtsPos): number {
    const entry = this.#byId.get(id)!.map.findEntry(at.line, at.col);
    if (!("originalLine" in entry)) {
      throw new Error(`astradoc: ${id}.d.ts:${at.line + 1}: its source map has no line for this`);
    }
    return entry.originalLine + 1;
  }

  /**
   * Return `text`, in module `id`, as a Sig: each name of a
   * documented type a link, but `self`.
   */
  sig(id: string, text: string, self?: string): Sig {
    const sig: Sig = [];
    const push = (s: string) => {
      if (typeof sig[sig.length - 1] === "string") sig[sig.length - 1] += s;
      else sig.push(s);
    };
    const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|([A-Za-z_$][\w$]*)/g;
    let last = 0;
    for (const m of text.matchAll(re)) {
      push(text.slice(last, m.index));
      last = m.index + m[0].length;
      const name = m[2];
      const ref = name === undefined || name === self || text[m.index - 1] === "." ? undefined : this.ref(id, name);
      if (ref === undefined) push(m[0]);
      else sig.push({ text: name, ref });
    }
    push(text.slice(last));
    return sig.filter((p) => p !== "");
  }

  /** Return whether `mod` declares a documented type `name`. */
  #declares(mod: Module, name: string): boolean {
    return mod.dts.decls.some((d) => d.exported && !isNodoc(d.doc) && d.name === name && isType(d)
      && (mod.src.private !== true || this.#isPublished.has(d)));
  }

  /**
   * Return the ref of the type module `id` exports as `name`,
   * following re-exports; undefined if not documented.
   */
  #exported(id: string | undefined, name: string, hops: number): string | undefined {
    const mod = id === undefined ? undefined : this.#byId.get(id);
    if (mod === undefined || hops > 20) return undefined;
    if (this.#declares(mod, name)) return `${mod.src.pkg}/${name}`;
    for (const r of mod.dts.reexports) {
      if (r.as === name) return this.#exported(this.#resolve(mod, r.from), r.name, hops + 1);
      if (r.as === "*") {
        const ref = this.#exported(this.#resolve(mod, r.from), name, hops + 1);
        if (ref !== undefined) return ref;
      }
    }
    return undefined;
  }

  /**
   * Return the id of the module `spec` names, from `mod`;
   * undefined if it was not read.
   */
  #resolve(mod: Module, spec: string): string | undefined {
    const id = moduleId(mod, spec);
    return id !== undefined && this.#byId.has(id) ? id : undefined;
  }
}

/** Return module `src`, read. Throw if its .d.ts can't be. */
function readModule(src: SourceModule): Module {
  const id = `${src.pkg}/${src.path}`;
  try {
    return { id, src, dts: readDts(src.dts), map: new SourceMap(JSON.parse(src.dtsMap)) };
  } catch (err) {
    throw new Error(`astradoc: ${id}.d.ts: ${(err as Error).message}`);
  }
}

/**
 * Return the id of the module `spec` names, from `mod`;
 * undefined if it isn't one of Astra's.
 */
function moduleId(mod: Module, spec: string): string | undefined {
  const id = spec.startsWith(".") ? posix.join(posix.dirname(mod.id), spec)
    : spec.startsWith("@astra-obi/") ? spec.slice("@astra-obi/".length)
    : undefined;
  return id?.replace(/\.(ts|js)$/, "");
}

/** Return whether doc comment `doc` starts with `@nodoc`. */
function isNodoc(doc: string): boolean {
  return /^@nodoc(\s|$)/.test(doc);
}

/**
 * Throw if a doc comment of `decls`, or of their members, of
 * module `id`, has `@nodoc` other than first.
 */
function checkNodoc(linker: Linker, id: string, decls: DtsDecl[]): void {
  const docs = decls.flatMap((d) => [d, ...d.members]);
  for (const { doc, at } of docs) {
    if (/(^|\s)@nodoc(\s|$)/.test(doc) && !isNodoc(doc)) {
      throw new Error(`astradoc: ${linker.file(id)}:${linker.line(id, at)}: @nodoc must come first in its doc comment`);
    }
  }
}

/** Return whether `d` declares a type. */
function isType(d: DtsDecl): boolean {
  return d.kind === "class" || d.kind === "interface" || d.kind === "type";
}
