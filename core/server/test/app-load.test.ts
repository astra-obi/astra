// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { loadApp } from "../src/app-load.ts";
import type { Log } from "../src/log.ts";

// loadApp only hands the log to the app's AppServer
const log = {} as Log;

let appDir: string;

beforeEach(async () => {
  appDir = await mkdtemp(join(tmpdir(), "astra-app-load-"));
});

afterEach(async () => {
  await rm(appDir, { recursive: true, force: true });
});

/** Write app "demo": its app.json with `fields` added, and each of `files` (empty). */
async function writeApp(fields: Record<string, unknown>, files: string[] = []): Promise<void> {
  const dir = join(appDir, "app-demo");
  await mkdir(dir, { recursive: true });
  const json = { id: "demo", name: "Demo", version: "1.0.0", ...fields };
  await writeFile(join(dir, "app.json"), JSON.stringify(json));
  for (const f of files) {
    await mkdir(dirname(join(dir, f)), { recursive: true });
    await writeFile(join(dir, f), "");
  }
}

/** Assert that loading app "demo" fails with a message matching `re`. */
async function assertBad(re: RegExp): Promise<void> {
  await assert.rejects(loadApp(appDir, "demo", log), re);
}

describe("loadApp client files", () => {
  test("loads app and app_css", async () => {
    await writeApp(
      { app: "src/client/demo.ts", app_css: ["src/client/demo.css", "src/client/css/more.css"] },
      ["src/client/demo.ts", "src/client/demo.css", "src/client/css/more.css"],
    );
    const app = await loadApp(appDir, "demo", log);
    assert.equal(app.appJs, "src/client/demo.ts");
    assert.deepEqual(app.appCss, ["src/client/demo.css", "src/client/css/more.css"]);
  });

  test("refuses an app.json without app", async () => {
    await writeApp({});
    await assertBad(/app must be a path/);
  });

  test("refuses the old client and server fields", async () => {
    await writeApp({ client: "src/client/demo.ts" }, ["src/client/demo.ts"]);
    await assertBad(/unknown field "client"/);
  });

  test("refuses app_css that is not a list", async () => {
    await writeApp({ app: "src/client/demo.ts", app_css: "src/client/demo.css" },
      ["src/client/demo.ts", "src/client/demo.css"]);
    await assertBad(/app_css must be a list/);
  });

  test("refuses app_css outside the client's folder", async () => {
    await writeApp({ app: "src/client/demo.ts", app_css: ["src/demo.css"] },
      ["src/client/demo.ts", "src/demo.css"]);
    await assertBad(/app_css must be in the client's folder/);
  });

  test("refuses a missing client file", async () => {
    await writeApp({ app: "src/client/demo.ts", app_css: ["src/client/demo.css"] },
      ["src/client/demo.ts"]);
    await assertBad(/no such file: src\/client\/demo.css/);
  });

  test("refuses server in the client's folder", async () => {
    await writeApp({ app: "src/client/demo.ts", server: "src/client/server.ts" },
      ["src/client/demo.ts", "src/client/server.ts"]);
    await assertBad(/server must not be in the client's folder/);
  });
});

describe("loadApp icon", () => {
  test("loads the icon app.json names", async () => {
    await writeApp({ icon: "src/client/icon.svg", app: "src/client/demo.ts" },
      ["src/client/demo.ts", "src/client/icon.svg"]);
    const app = await loadApp(appDir, "demo", log);
    assert.equal(app.icon, "src/client/icon.svg");
  });

  test("loads an app with no icon", async () => {
    await writeApp({ app: "src/client/demo.ts" }, ["src/client/demo.ts"]);
    const app = await loadApp(appDir, "demo", log);
    assert.equal(app.icon, undefined);
  });

  test("refuses an icon that is not an SVG", async () => {
    await writeApp({ icon: "src/client/icon.png", app: "src/client/demo.ts" },
      ["src/client/demo.ts", "src/client/icon.png"]);
    await assertBad(/icon must be the path of an .svg file/);
  });

  test("refuses an icon outside the client's folder", async () => {
    await writeApp({ icon: "icon.svg", app: "src/client/demo.ts" },
      ["src/client/demo.ts", "icon.svg"]);
    await assertBad(/icon must be in the client's folder/);
  });

  test("refuses a missing icon", async () => {
    await writeApp({ icon: "src/client/icon.svg", app: "src/client/demo.ts" }, ["src/client/demo.ts"]);
    await assertBad(/no such file: src\/client\/icon.svg/);
  });
});
