// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { headerDoc, makeDocs, type SourceModule } from "../src/astradoc.ts";
import type { DocPackageInfo, Sig } from "../src/doc.ts";

const PKGS: DocPackageInfo[] = [
  { id: "shared", name: "@astra-obi/shared", desc: "Shared" },
  { id: "client", name: "@astra-obi/client", desc: "Client" },
];

/**
 * Return a module to document, its .d.ts mapped line for line to
 * its file, as if the two were the same.
 */
function mod(pkg: string, path: string, dts: string, header = ""): SourceModule {
  const lines = dts.split("\n").length;
  const dtsMap = JSON.stringify({
    version: 3,
    sources: [`${path}.ts`],
    names: [],
    mappings: ["AAAA", ...Array(lines - 1).fill("AACA")].join(";"),
  });
  return { pkg, path, file: `core/${pkg}/src/${path}.ts`, dts, dtsMap, header };
}

/** Return `sig` as text, each link as [text→ref]. */
function text(sig: Sig): string {
  return sig.map((p) => (typeof p === "string" ? p : `[${p.text}→${p.ref}]`)).join("");
}

const MODULES = [
  mod("shared", "model/point", '/** A point. */\nexport interface Point {\n    id: string;\n}'),
  mod("shared", "model", 'export type { Point } from "./model/point.ts";'),
  mod("client", "comp", [
    'import type { Point } from "@astra-obi/shared/model";',
    "/** A comp. */",
    "export declare abstract class Comp {",
    "    /** Its points. */",
    "    points(): Point[];",
    '    title: "Point";',
    "}",
    "/** Make it a root. */",
    "export declare function setRoot(comp: Comp, box: HTMLElement): void;",
  ].join("\n"), "Comp: a part of the UI"),
  mod("client", "app-page", [
    'import { Comp } from "./comp.ts";',
    "export declare class AppPage extends Comp {",
    "}",
  ].join("\n")),
];

describe("makeDocs", () => {
  test("a package lists its modules and types", () => {
    const docs = makeDocs(PKGS, MODULES);
    const client = docs.packages[1];
    assert.equal(client.name, "@astra-obi/client");
    assert.deepEqual(client.modules.map((m) => [m.name, m.file, m.doc, m.types]), [
      ["@astra-obi/client/comp", "core/client/src/comp.ts", "Comp: a part of the UI", ["Comp"]],
      ["@astra-obi/client/app-page", "core/client/src/app-page.ts", "", ["AppPage"]],
    ]);
    assert.deepEqual(client.types.map((t) => [t.name, t.kind, t.module]), [
      ["AppPage", "class", "@astra-obi/client/app-page"],
      ["Comp", "class", "@astra-obi/client/comp"],
    ]);
    assert.deepEqual([...docs.types.keys()], ["shared/Point", "client/Comp", "client/AppPage"]);
  });

  test("signatures link types: imported across packages, through a barrel; strings and globals stay text", () => {
    const docs = makeDocs(PKGS, MODULES);
    const comp = docs.types.get("client/Comp")!;
    assert.equal(text(comp.sig), "abstract class Comp");
    assert.deepEqual(comp.members.map((m) => [m.name, text(m.sig), m.doc]), [
      ["points", "points(): [Point→shared/Point][]", "Its points."],
      ["title", 'title: "Point"', ""],
    ]);
    const fn = docs.packages[1].modules[0].members[0];
    assert.equal(fn.kind, "function");
    assert.equal(text(fn.sig), "function setRoot(comp: [Comp→client/Comp], box: HTMLElement): void");
  });

  test("a type knows its bases and the modules that re-export it", () => {
    const docs = makeDocs(PKGS, MODULES);
    assert.deepEqual(docs.types.get("client/AppPage")!.bases, ["client/Comp"]);
    assert.equal(text(docs.types.get("client/AppPage")!.sig), "class AppPage extends [Comp→client/Comp]");
    assert.deepEqual(docs.types.get("shared/Point")!.reexportedBy, ["@astra-obi/shared/model"]);
    assert.deepEqual(docs.packages[0].modules[1].reexports, [{ name: "Point", ref: "shared/Point" }]);
  });

  test("each type, member, and function has its file and line", () => {
    const docs = makeDocs(PKGS, MODULES);
    const comp = docs.types.get("client/Comp")!;
    assert.deepEqual([comp.file, comp.line], ["core/client/src/comp.ts", 3]);
    assert.deepEqual(comp.members.map((m) => [m.name, m.line]), [["points", 5], ["title", 6]]);
    assert.equal(docs.packages[1].modules[0].members[0].line, 9);
  });

  describe("bases", () => {
    const docs = makeDocs(PKGS, [...MODULES, mod("client", "base", [
      'import type { Point } from "@astra-obi/shared/model";',
      "export interface Base {",
      "    a: string;",
      "    b: string;",
      "}",
      "export interface Mid extends Base {",
      "    b: string;",
      "    c: string;",
      "}",
      "export interface Leaf extends Mid {",
      "    d: string;",
      "}",
      'export interface Shape extends Omit<Mid, "a" | "c"> {',
      "    e: string;",
      "}",
      'export interface Both extends Base, Pick<Mid, "c"> {',
      "}",
      'export interface Pt extends Omit<Point, "x"> {',
      "}",
    ].join("\n"))]);
    const type = (name: string) => docs.types.get(`client/${name}`)!;
    const groups = (name: string) => type(name).inherited.map((g) => [g.from, g.members.map((m) => m.name)]);

    test("a type inherits along its chain, nearest first, less what is overridden", () => {
      assert.deepEqual(type("Leaf").members.map((m) => m.name), ["d"]);
      assert.deepEqual(groups("Leaf"), [["client/Mid", ["b", "c"]], ["client/Base", ["a"]]]);
      assert.equal(type("Leaf").inherited[0].file, "core/client/src/base.ts");
    });

    test("Omit and Pick copy members as its own, and leave the signature", () => {
      assert.equal(text(type("Shape").sig), "interface Shape");
      assert.deepEqual(type("Shape").bases, []);
      assert.deepEqual(type("Shape").members.map((m) => m.name), ["e", "b"]);
      assert.deepEqual(groups("Shape"), []);
      assert.equal(text(type("Both").sig), "interface Both extends [Base→client/Base]");
      assert.deepEqual(type("Both").members.map((m) => m.name), ["c"]);
      assert.deepEqual(groups("Both"), [["client/Base", ["a", "b"]]]);
    });

    test("a member copied from another file says its file", () => {
      const [id] = type("Pt").members;
      assert.deepEqual([id.name, id.file], ["id", "core/shared/src/model/point.ts"]);
      assert.equal(type("Shape").members[1].file, undefined);
    });
  });

  describe("private modules", () => {
    const priv = (path: string, dts: string): SourceModule => ({ ...mod("client", path, dts), private: true });
    const opts = priv("opts", [
      "/** Some opts. */",
      "export interface Opts {",
      "    kind: Kind;",
      "}",
      "/** A kind. */",
      'export type Kind = "a" | "b";',
      "/** Make some. */",
      "export declare function make(): Opts;",
    ].join("\n"));
    const uses = [
      'import type { Kind, Opts } from "./opts.ts";',
      'export { make, type Opts } from "./opts.ts";',
      "export declare function use(opts: Opts, kind: Kind): void;",
    ].join("\n");

    test("what a public module re-exports is documented as its own; the rest is not, nor linked to", () => {
      const docs = makeDocs(PKGS, [mod("client", "uses", uses), opts]);
      const [uses1, ...others] = docs.packages[1].modules;
      assert.deepEqual(others, []);
      assert.deepEqual([uses1.types, uses1.reexports], [["Opts"], []]);
      assert.deepEqual(uses1.members.map((m) => [m.name, text(m.sig)]), [
        ["use", "function use(opts: [Opts→client/Opts], kind: Kind): void"],
        ["make", "function make(): [Opts→client/Opts]"],
      ]);
      const type = docs.types.get("client/Opts")!;
      assert.deepEqual([type.module, type.file, type.line], ["@astra-obi/client/uses", "core/client/src/opts.ts", 2]);
      assert.equal(docs.types.has("client/Kind"), false);
    });

    test("a second module that re-exports it is listed as re-exporting it", () => {
      const more = mod("client", "more", 'export type { Opts } from "./opts.ts";');
      const docs = makeDocs(PKGS, [mod("client", "uses", uses), more, opts]);
      assert.deepEqual(docs.packages[1].modules[1].types, []);
      assert.deepEqual(docs.types.get("client/Opts")!.reexportedBy, ["@astra-obi/client/more"]);
    });

    test("one no public module re-exports from is not read", () => {
      const docs = makeDocs(PKGS, [priv("bad", "export declare enum E {\n}")]);
      assert.deepEqual(docs.packages[1].modules, []);
    });

    test("throws if a re-export renames it", () => {
      const renames = mod("client", "renames", 'export type { Opts as Options } from "./opts.ts";');
      assert.throws(() => makeDocs(PKGS, [renames, opts]), /exports Opts, of private client\/opts, as Options/);
    });
  });

  test("leaves out what says @nodoc, and does not link to it", () => {
    const docs = makeDocs(PKGS, [mod("client", "hidden", [
      "/** @nodoc Not the API. */",
      "export interface Hidden {",
      "}",
      "/** A shown. */",
      "export declare class Shown {",
      "    /** @nodoc */",
      "    toJSON(): Hidden;",
      "    /** Its other. */",
      "    other(): Hidden;",
      "}",
    ].join("\n"))]);
    assert.deepEqual(docs.packages[1].modules[0].types, ["Shown"]);
    const shown = docs.types.get("client/Shown");
    assert.deepEqual(shown?.members.map((m) => m.name), ["other"]);
    assert.equal(text(shown?.members[0].sig ?? []), "other(): Hidden");
    assert.equal(docs.types.has("client/Hidden"), false);
  });

  test("throws if @nodoc is not first in its doc comment", () => {
    const late = mod("client", "late", [
      "/** A late. */",
      "export interface Late {",
      "    /** Its name. @nodoc */",
      "    name: string;",
      "}",
    ].join("\n"));
    assert.throws(() => makeDocs(PKGS, [late]), /core\/client\/src\/late\.ts:4: @nodoc must come first/);
  });

  test("throws if two types in a package share a name", () => {
    const dup = mod("client", "other", "export interface Comp {\n}");
    assert.throws(() => makeDocs(PKGS, [...MODULES, dup]), /two types named Comp/);
  });

  test("throws naming the module it cannot read", () => {
    const bad = mod("client", "bad", "export declare enum E {\n}");
    assert.throws(() => makeDocs(PKGS, [bad]), /client\/bad\.d\.ts: astradoc cannot read this statement/);
  });
});

describe("headerDoc", () => {
  test("the // lines after the license, less their marks", () => {
    const src = [
      "// Copyright (c) Novant, LLC",
      "// SPDX-License-Identifier: MIT",
      "",
      "//",
      "// Comp: a part of the UI",
      "//",
      "//   load()   reads it",
      "//",
      "",
      'import { x } from "./x.ts";',
    ].join("\n");
    assert.equal(headerDoc(src), "Comp: a part of the UI\n\n  load()   reads it");
  });

  test("none, if the file has none", () => {
    assert.equal(headerDoc("// Copyright (c) X\n\nexport const a = 1;\n"), "");
  });
});
