// Copyright (c) The Astra-OBI Authors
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
// A declaration is documented if it is exported, and its doc
// comment does not start with `@nodoc`: for what must be public
// to work, such as `toJSON()`, but is not part of the API. Text
// may follow, such as why. `@nodoc` anywhere else is an error,
// so one misplaced is not quietly ignored.
//

import { SourceMap } from "node:module";
import { posix } from "node:path";
import type {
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
  const packages = pkgs.map((info): DocPackage => {
    const pkg: DocPackage = { ...info, modules: [], types: [] };
    for (const mod of linker.modules.filter((m) => m.src.pkg === info.id)) {
      const docMod: DocModule = {
        name: importPath(info, mod.src.path),
        file: mod.src.file,
        doc: mod.src.header,
        types: [],
        members: [],
        reexports: mod.dts.reexports
          .filter((r) => r.as !== "*")
          .map((r) => ({ name: r.as, ref: linker.ref(mod.id, r.as) })),
      };
      checkNodoc(linker, mod.id, mod.dts.decls);
      for (const d of mod.dts.decls.filter((d) => d.exported && !isNodoc(d.doc))) {
        if (d.kind === "function" || d.kind === "const") {
          docMod.members.push({
            name: d.name,
            kind: d.kind,
            sig: linker.sig(mod.id, d.head),
            line: linker.line(mod.id, d.at),
            doc: d.doc,
          });
          continue;
        }
        const ref = `${info.id}/${d.name}`;
        const type = types.get(ref);
        if (type !== undefined) {
          throw new Error(`astradoc: two types named ${d.name}, in ${type.module} and ${docMod.name}`);
        }
        types.set(ref, docType(linker, info, mod.id, docMod.name, d));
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

/** Return the doc of type `d`, of module `id` (`module`). */
function docType(linker: Linker, info: DocPackageInfo, id: string, module: string, d: DtsDecl): DocType {
  return {
    name: d.name,
    kind: d.kind as DocTypeKind,
    module,
    doc: d.doc,
    package: info.name,
    file: linker.file(id),
    line: linker.line(id, d.at),
    reexportedBy: [],
    sig: linker.sig(id, d.head, d.name),
    bases: d.bases.flatMap((b) => linker.ref(id, b) ?? []),
    members: d.members.filter((m) => !isNodoc(m.doc)).map((m): DocMember => ({
      name: m.name,
      kind: m.kind,
      sig: linker.sig(id, m.text),
      line: linker.line(id, m.at),
      doc: m.doc,
    })),
  };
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

/** What each name means in each module, to link signatures. */
class Linker {
  /** Every module, in the order given. */
  readonly modules: Module[];

  /** Every module, by id. */
  readonly #byId = new Map<string, Module>();

  /** Ctor, for `modules`. */
  constructor(modules: SourceModule[]) {
    this.modules = modules.map((src) => {
      const id = `${src.pkg}/${src.path}`;
      try {
        return { id, src, dts: readDts(src.dts), map: new SourceMap(JSON.parse(src.dtsMap)) };
      } catch (err) {
        throw new Error(`astradoc: ${id}.d.ts: ${(err as Error).message}`);
      }
    });
    for (const m of this.modules) this.#byId.set(m.id, m);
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
    return mod.dts.decls.some((d) => d.exported && !isNodoc(d.doc) && d.name === name && isType(d));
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
   * undefined if not documented.
   */
  #resolve(mod: Module, spec: string): string | undefined {
    let id: string;
    if (spec.startsWith(".")) {
      id = posix.join(posix.dirname(mod.id), spec);
    } else if (spec.startsWith("@astra-obi/")) {
      id = spec.slice("@astra-obi/".length);
    } else {
      return undefined;
    }
    id = id.replace(/\.(ts|js)$/, "");
    return this.#byId.has(id) ? id : undefined;
  }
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
