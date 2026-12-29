// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import { styleText } from "node:util";

//////////////////////////////////////////////////////////////////////////
// Log
//////////////////////////////////////////////////////////////////////////

/**
 * Astra's log, which writes to the terminal. Callers say what a
 * line is, such as a warning, and the log decides how it looks.
 *
 * Colors show only in a terminal. The `NO_COLOR` environment
 * variable turns them off, and `FORCE_COLOR` turns them on.
 */
export class Log {
  /** The name each line starts with, such as "astra" or an app's id. */
  readonly name: string;

  /** @nodoc Framework use only. */
  constructor(name: string) {
    this.name = name;
  }

  /** Write a line of information. */
  info(msg: string): void {
    console.log(`${this.name} ${msg}`);
  }

  /** Write that something worked, such as "listening on ...". */
  ok(msg: string): void {
    console.log(styleText("green", `${this.name} ${msg}`));
  }

  /**
   * Write a warning: something wrong that Astra carries on past.
   */
  warn(msg: string): void {
    console.error(styleText("yellow", `${this.name}: ${msg}`, { stream: process.stderr }));
  }

  /**
   * Write that something failed, with the message of `err`, if
   * given.
   */
  err(msg: string, err?: unknown): void {
    const why = err === undefined ? "" : `: ${err instanceof Error ? err.message : String(err)}`;
    console.error(styleText("red", `${this.name}: ${msg}${why}`, { stream: process.stderr }));
  }

  /**
   * Write a titled block of name/value lines, with the names
   * lined up. Give `props` as pairs to keep their order: an
   * object puts number-like names, such as project ids, first,
   * sorted.
   */
  props(title: string, props: Record<string, string> | readonly (readonly [string, string])[]): void {
    console.log(styleText("bold", `${this.name} ${title}:`));
    const pairs = Array.isArray(props) ? props : Object.entries(props);
    const width = Math.max(0, ...pairs.map(([k]) => k.length));
    for (const [k, v] of pairs) {
      console.log(`  ${styleText("cyan", k.padEnd(width))}  ${v}`);
    }
  }
}
