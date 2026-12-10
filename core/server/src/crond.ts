// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Crond: Astra's background jobs, each run on an interval while Astra runs.
//
//   crond.every("prune sessions", HOUR, () => store.userSessions.prune());
//   crond.stop();
//
// A job that fails is logged and runs again next time: it never stops Astra.
// A job still running when it is next due skips that turn, so runs of one job
// never overlap. Its timers never keep the process alive.
//

import type { Log } from "./log.ts";

/** A job: what it is called, and what it does. */
interface CronJob {
  /** The job's name, for the log. */
  name: string;

  /** Do it once. */
  run: () => unknown;

  /** Its timer. */
  timer: ReturnType<typeof setInterval>;

  /** Whether a run is going now. */
  running: boolean;
}

export class Crond {
  readonly #log: Log;
  readonly #jobs: CronJob[] = [];

  /** Ctor; failures go to `log`. */
  constructor(log: Log) {
    this.#log = log;
  }

  /** Run `run` every `ms` milliseconds, starting `ms` from now, until stop(). */
  every(name: string, ms: number, run: () => unknown): void {
    const job: CronJob = { name, run, running: false, timer: setInterval(() => this.#run(job), ms) };
    job.timer.unref();
    this.#jobs.push(job);
  }

  /** Stop every job; a run going now finishes, but none starts again. */
  stop(): void {
    for (const job of this.#jobs) {
      clearInterval(job.timer);
    }
    this.#jobs.length = 0;
  }

  /** Run `job` once, unless it is already running; log a failure. */
  async #run(job: CronJob): Promise<void> {
    if (job.running) {
      return;
    }
    job.running = true;
    try {
      await job.run();
    } catch (err) {
      this.#log.err(`job ${job.name} failed`, err);
    } finally {
      job.running = false;
    }
  }
}
