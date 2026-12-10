// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { Crond } from "../src/crond.ts";
import { Log } from "../src/log.ts";

/** A Log that keeps its errors, rather than printing them. */
class TestLog extends Log {
  readonly errors: string[] = [];

  constructor() {
    super("test");
  }

  override err(msg: string, err?: unknown): void {
    this.errors.push(`${msg}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Let pending promise callbacks run. */
function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

let log: TestLog;
let crond: Crond;

beforeEach(() => {
  mock.timers.enable({ apis: ["setInterval"] });
  log = new TestLog();
  crond = new Crond(log);
});

afterEach(() => {
  crond.stop();
  mock.timers.reset();
});

describe("Crond", () => {
  test("runs a job every interval, from one interval on", async () => {
    let runs = 0;
    crond.every("count", 1000, () => runs++);
    mock.timers.tick(999);
    assert.equal(runs, 0);
    mock.timers.tick(1);
    assert.equal(runs, 1);
    for (let i = 0; i < 2; i++) {
      await settle();
      mock.timers.tick(1000);
    }
    assert.equal(runs, 3);
  });

  test("logs a failing job, and runs it again next time", async () => {
    let runs = 0;
    crond.every("flaky", 1000, () => {
      runs++;
      throw new Error("boom");
    });
    mock.timers.tick(1000);
    await settle();
    mock.timers.tick(1000);
    await settle();
    assert.equal(runs, 2);
    assert.deepEqual(log.errors, ["job flaky failed: boom", "job flaky failed: boom"]);
  });

  test("skips a turn while the last run is still going", async () => {
    let runs = 0;
    let finish = () => {};
    crond.every("slow", 1000, () => {
      runs++;
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    mock.timers.tick(1000);
    mock.timers.tick(1000);
    assert.equal(runs, 1);
    finish();
    await settle();
    mock.timers.tick(1000);
    assert.equal(runs, 2);
  });

  test("stop ends every job", async () => {
    let runs = 0;
    crond.every("a", 1000, () => runs++);
    crond.every("b", 500, () => runs++);
    crond.stop();
    mock.timers.tick(5000);
    assert.equal(runs, 0);
  });
});
