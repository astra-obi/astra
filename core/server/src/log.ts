// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Log: Astra's terminal output. Callers say what a line is (info, ok, warn,
// err, a block of props); Log decides how it looks. Colors come from Node's
// util.styleText: on only for a terminal, and off with NO_COLOR (FORCE_COLOR
// turns them on). Works in Windows 10+ terminals too.
//

import { styleText } from "node:util";

export class Log {
  /** The name each line starts with, such as "astra" or an ext's id. */
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  /** A line of information. */
  info(msg: string): void {
    console.log(`${this.name} ${msg}`);
  }

  /** A line saying something worked, such as "listening on ...". */
  ok(msg: string): void {
    console.log(styleText("green", `${this.name} ${msg}`));
  }

  /** Something wrong that Astra carries on past. */
  warn(msg: string): void {
    console.error(styleText("yellow", `${this.name}: ${msg}`, { stream: process.stderr }));
  }

  /** Something that failed; `err`, if given, adds its message. */
  err(msg: string, err?: unknown): void {
    const why = err === undefined ? "" : `: ${err instanceof Error ? err.message : String(err)}`;
    console.error(styleText("red", `${this.name}: ${msg}${why}`, { stream: process.stderr }));
  }

  /** A titled block of name/value lines, with the names lined up. */
  props(title: string, props: Record<string, string>): void {
    console.log(styleText("bold", `${this.name} ${title}:`));
    const width = Math.max(0, ...Object.keys(props).map((k) => k.length));
    for (const [k, v] of Object.entries(props)) {
      console.log(`  ${styleText("cyan", k.padEnd(width))}  ${v}`);
    }
  }
}
