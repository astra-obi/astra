// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Prompts: ask the person at the terminal a question. Ctrl-C at any prompt
// exits with 130, as a shell expects.
//

import { createInterface } from "node:readline/promises";

/** Return whether stdin and stdout are a terminal, so prompts can be shown. */
export function isInteractive(): boolean {
  return process.stdin.isTTY === true && process.stdout.isTTY === true;
}

/** Ask `question`, and return the answer trimmed; `fallback` if it is empty. */
export async function ask(question: string, fallback = ""): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on("SIGINT", cancel);
  try {
    return (await rl.question(question)).trim() || fallback;
  } finally {
    rl.close();
  }
}

/**
 * Ask a yes or no `question`, and return the answer. Enter alone gives
 * `fallback`, shown as the capital letter: [Y/n] or [y/N].
 */
export async function confirm(question: string, fallback = false): Promise<boolean> {
  const answer = await ask(`${question} ${fallback ? "[Y/n]" : "[y/N]"} `);
  return answer === "" ? fallback : /^y(es)?$/i.test(answer);
}

/** Ask `question` without echoing what is typed, as for a password. */
export function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((resolve) => {
    let answer = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          done();
          resolve(answer);
          return;
        }
        if (ch === "\u0003") {
          done();
          cancel();
        } else if (ch === "\u007f" || ch === "\b") {
          answer = [...answer].slice(0, -1).join("");
        } else if (ch >= " ") {
          answer += ch;
        }
      }
    };
    const done = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    stdin.on("data", onData);
  });
}

/** Exit at Ctrl-C. */
function cancel(): never {
  process.stdout.write("\n");
  process.exit(130);
}
