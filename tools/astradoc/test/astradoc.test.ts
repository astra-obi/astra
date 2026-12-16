// Copyright (c) The Astra-OBI Authors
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
      "// Copyright (c) The Astra-OBI Authors",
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
