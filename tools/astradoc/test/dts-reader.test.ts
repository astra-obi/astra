// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readDts } from "../src/dts-reader.ts";

describe("readDts", () => {
  test("imports and re-exports", () => {
    const dts = readDts([
      'import type { A, B as C } from "./a.ts";',
      'import { type D } from "@astra-obi/shared/model";',
      'import X, * as Y from "./x.ts";',
      'import "./side.ts";',
      'export type { P, Q as R } from "./p.ts";',
      'export * from "./all.ts";',
      "export {};",
    ].join("\n"));
    assert.deepEqual(dts.imports, [
      { local: "A", name: "A", from: "./a.ts" },
      { local: "C", name: "B", from: "./a.ts" },
      { local: "D", name: "D", from: "@astra-obi/shared/model" },
      { local: "X", name: "default", from: "./x.ts" },
      { local: "Y", name: "*", from: "./x.ts" },
    ]);
    assert.deepEqual(dts.reexports, [
      { as: "P", name: "P", from: "./p.ts" },
      { as: "R", name: "Q", from: "./p.ts" },
      { as: "*", name: "*", from: "./all.ts" },
    ]);
  });

  test("a class: its head, bases, doc, and members, less private ones", () => {
    const [cls] = readDts(`
/** A page. */
export declare abstract class Page<C extends Client = Client> extends Comp implements A, B<C> {
    #private;
    private constructor();
    /** The client. */
    readonly client: C;
    /**
     * Load it:
     * the data.
     */
    load(): Promise<void>;
    abstract title(): string;
    static open(file: string): Page;
    get size(): number;
    set size(n: number);
    opt?(): void;
}`).decls;
    assert.equal(cls.kind, "class");
    assert.equal(cls.name, "Page");
    assert.equal(cls.exported, true);
    assert.equal(cls.head, "abstract class Page<C extends Client = Client> extends Comp implements A, B<C>");
    assert.deepEqual(cls.bases, ["Comp", "A", "B<C>"]);
    assert.equal(cls.doc, "A page.");
    assert.deepEqual(cls.members.map((m) => [m.kind, m.name, m.text, m.doc]), [
      ["field", "client", "readonly client: C", "The client."],
      ["method", "load", "load(): Promise<void>", "Load it:\nthe data."],
      ["method", "title", "abstract title(): string", ""],
      ["method", "open", "static open(file: string): Page", ""],
      ["getter", "size", "get size(): number", ""],
      ["setter", "size", "set size(n: number)", ""],
      ["method", "opt", "opt?(): void", ""],
    ]);
  });

  test("an interface, with a member spanning lines, dedented, and strings and comments with brackets", () => {
    const [i] = readDts(`
/** It's a {thing}. */
export interface Thing extends Base {
    /** The value; "na" if it's not one. */
    val: number | "na;}" | null;
    add(opts: {
        name: string;
        admin?: boolean;
    }): Promise<void>;
    [key: string]: unknown;
}`).decls;
    assert.equal(i.kind, "interface");
    assert.equal(i.head, "interface Thing extends Base");
    assert.deepEqual(i.members.map((m) => [m.kind, m.name, m.text]), [
      ["field", "val", 'val: number | "na;}" | null'],
      ["method", "add", "add(opts: {\n    name: string;\n    admin?: boolean;\n}): Promise<void>"],
      ["index", "[]", "[key: string]: unknown"],
    ]);
  });

  test("types, functions, and constants; exported, by export { }, or not", () => {
    const dts = readDts(`
/** A list. */
export type List = "a" | "b";
type Code = "x" | "y";
/** Read it. */
export declare function read(path: string): Promise<string>;
export declare const LIMIT: number;
declare class Hidden {
}
export { Hidden };
`);
    assert.deepEqual(dts.decls.map((d) => [d.kind, d.name, d.exported, d.head, d.doc]), [
      ["type", "List", true, 'type List = "a" | "b"', "A list."],
      ["type", "Code", false, 'type Code = "x" | "y"', ""],
      ["function", "read", true, "function read(path: string): Promise<string>", "Read it."],
      ["const", "LIMIT", true, "const LIMIT: number", ""],
      ["class", "Hidden", true, "class Hidden", ""],
    ]);
  });

  test("throws on what it cannot read, naming it", () => {
    assert.throws(() => readDts("export declare enum E {\n    A = 0\n}"), /cannot read this statement: export declare enum E/);
    assert.throws(() => readDts("export interface F {\n    (x: number): string;\n}"), /cannot read this member: \(x: number\)/);
    assert.throws(() => readDts("export type T = {"), /does not end/);
  });
});
