// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// The JSON astradoc writes, for a renderer such as the website
// to turn into pages:
//
//   index.json          DocIndex: the packages
//   {pkg}/index.json    DocPackage: its modules and types
//   {pkg}/{Type}.json   DocType: a type and its members
//
// Doc comments are as written, less their comment marks: how to
// read them (as Markdown) is the renderer's to decide.
//
// A signature is a Sig: its text, in pieces, where a piece that
// names a documented type links to it by ref, "{pkg}/{Type}".
//

//////////////////////////////////////////////////////////////////////////
// DocIndex
//////////////////////////////////////////////////////////////////////////

/** The packages documented: index.json. */
export interface DocIndex {
  /**
   * The commit the docs are of: link to source lines at it, not
   * at a branch, whose lines move.
   */
  commit: string;

  /**
   * The tag HEAD was at, "v0.3.0", or null if none: a release's
   * docs link to source lines at it, others at `commit`.
   */
  tag: string | null;

  /**
   * Whether the files documented had changes not committed, so
   * some lines are not those at `commit`.
   */
  dirty: boolean;

  /** Each package, in order. */
  packages: DocPackageInfo[];
}

/** A package, as the index lists it. */
export interface DocPackageInfo {
  /** Id, its folder under doc-json: "client". */
  id: string;

  /** npm name: "@astra-obi/client". */
  name: string;

  /** Description, from its package.json. */
  desc: string;
}

//////////////////////////////////////////////////////////////////////////
// DocPackage
//////////////////////////////////////////////////////////////////////////

/** A package: {pkg}/index.json. */
export interface DocPackage extends DocPackageInfo {
  /** Its modules, by path. */
  modules: DocModule[];

  /** Its types, by name. */
  types: DocTypeInfo[];
}

/** A module: one file of a package. */
export interface DocModule {
  /** Import path: "@astra-obi/client/comp". */
  name: string;

  /** Its file, in the repo: "core/client/src/comp.ts". */
  file: string;

  /** The file's header comment. */
  doc: string;

  /** Names of the types it declares. */
  types: string[];

  /** Its functions and constants. */
  members: DocMember[];

  /** Types it exports from other modules. */
  reexports: DocReexport[];
}

/** A type a module exports from another. */
export interface DocReexport {
  /** Name it is exported as. */
  name: string;

  /** The type: "shared/Point"; undefined if not documented. */
  ref?: string;
}

/** A type, as its package lists it. */
export interface DocTypeInfo {
  /** Name: "Comp". */
  name: string;

  /** What it is. */
  kind: DocTypeKind;

  /** Import path of the module declaring it. */
  module: string;

  /** Doc comment. */
  doc: string;
}

//////////////////////////////////////////////////////////////////////////
// DocType
//////////////////////////////////////////////////////////////////////////

/** What a type is: a class, an interface, or a type alias. */
export type DocTypeKind = "class" | "interface" | "type";

/** A type: {pkg}/{Type}.json. */
export interface DocType extends DocTypeInfo {
  /** npm name of its package: "@astra-obi/client". */
  package: string;

  /** Its module's file, in the repo. */
  file: string;

  /** Line it is declared on, in its file, from 1. */
  line: number;

  /** Import paths of other modules exporting it: a barrel. */
  reexportedBy: string[];

  /**
   * Its declaration, less its body: "abstract class AppPage<C
   * extends ExtClient = ExtClient> extends Comp".
   */
  sig: Sig;

  /** The types it extends or implements, that are documented. */
  bases: string[];

  /**
   * Its members, in order; none for a type alias. Those an
   * `Omit` or `Pick` base copies are its own, after those it
   * declares, and the base is left out of `sig` and `bases`.
   */
  members: DocMember[];

  /**
   * The members it inherits, from each documented base, nearest
   * first: less constructors, and those a nearer type declares.
   */
  inherited: DocInherited[];
}

/** The members a type inherits from one base. */
export interface DocInherited {
  /** The base: "shared/Entity". */
  from: string;

  /**
   * The base's file, in the repo, which its members' lines are
   * in.
   */
  file: string;

  /** Its members, in order. */
  members: DocMember[];
}

/** What a member is. */
export type DocMemberKind =
  | "constructor"
  | "field"
  | "method"
  | "getter"
  | "setter"
  | "index"
  | "function"
  | "const";

/** A member: of a type, or a module's function or constant. */
export interface DocMember {
  /** Name: "load"; "[]" for an index signature. */
  name: string;

  /** What it is. */
  kind: DocMemberKind;

  /** Its declaration: "load(): Promise<void>". */
  sig: Sig;

  /** Line it is declared on, in its file, from 1. */
  line: number;

  /**
   * Its file, if not the one its type or group says: one an
   * `Omit` or `Pick` base copied from another type's file.
   */
  file?: string;

  /** Doc comment. */
  doc: string;
}

/** A signature, in pieces: text, or text naming a type. */
export type Sig = (string | SigRef)[];

/** A piece of a signature that names a documented type. */
export interface SigRef {
  /** The text: "Comp". */
  text: string;

  /** The type: "client/Comp". */
  ref: string;
}
