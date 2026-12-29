// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Dx } from "../src/dx.ts";
import type { Log } from "../src/log.ts";
import { ProjUnavailableError } from "../src/proj-cache.ts";
import { ProjService } from "../src/proj-service.ts";

/** Return a fake dx of project `id`; `down` fails its reads. */
function fakeDx(id: number) {
  const dx = {
    down: false,
    projMeta: async () => {
      if (dx.down) throw new Error("dx down");
      return { id, name: `P${id}`, version: "1", city: "", tz: "New_York", currency: "USD", localeTempUnit: "F" };
    },
    zones: async () => [],
    spaces: async () => [],
    systems: async () => [],
    assets: async () => [],
    sources: async () => [],
    sourceMaps: async () => [],
    typeDefs: async () => {
      if (dx.down) throw new Error("dx down");
      return {
        zoneTypes: [], spaceTypes: [], spaceProps: [],
        systemTypes: [], systemProps: [], assetTypes: [{ id: `t${id}`, name: "" }], assetProps: [],
      };
    },
  };
  return dx;
}

/** Return a service of fake `dxs`, and the warnings it logs. */
function service(...dxs: ReturnType<typeof fakeDx>[]) {
  const warnings: string[] = [];
  const log = { warn: (msg: string) => warnings.push(msg) } as unknown as Log;
  const projs = new ProjService(
    dxs.map((dx) => dx as unknown as Dx),
    log,
    { retryGap: 0 },
  );
  return { projs, warnings };
}

describe("ProjService", () => {
  test("serves each dx's project, in order", async () => {
    const { projs } = service(fakeDx(7), fakeDx(9));
    assert.deepEqual((await projs.load()).map((p) => p.meta.id), [7, 9]);
    assert.deepEqual((await projs.list()).map((p) => p.meta.id), [7, 9]);
    assert.equal((await projs.first()).meta.id, 7);
    assert.equal((await projs.get(9))?.meta.name, "P9");
    assert.equal(await projs.get(8), undefined);
  });

  test("returns each project's own dx", async () => {
    const a = fakeDx(7);
    const b = fakeDx(9);
    const { projs } = service(a, b);
    await projs.load();
    assert.equal(projs.dx(9), b);
    assert.throws(() => projs.dx(8), /no project 8/);
  });

  test("a dx that cannot be read at startup is logged, and served once it can be", async () => {
    const b = fakeDx(9);
    b.down = true;
    const { projs, warnings } = service(fakeDx(7), b);
    assert.deepEqual((await projs.load()).map((p) => p.meta.id), [7]);
    assert.match(warnings.join("\n"), /could not read the project \(dx 2 of 2\): dx down/);
    b.down = false;
    assert.equal((await projs.get(9))?.meta.id, 9);
    assert.deepEqual((await projs.list()).map((p) => p.meta.id), [7, 9]);
  });

  test("an unknown project is unavailable while some dx cannot be read", async () => {
    const b = fakeDx(9);
    b.down = true;
    const { projs } = service(fakeDx(7), b);
    await projs.load();
    await assert.rejects(projs.get(9), ProjUnavailableError);
    assert.equal((await projs.get(7))?.meta.id, 7);
  });

  test("first skips a project that cannot be read; none is unavailable", async () => {
    const a = fakeDx(7);
    a.down = true;
    const { projs } = service(a, fakeDx(9));
    assert.equal((await projs.first()).meta.id, 9);
    const { projs: none } = service(a);
    await assert.rejects(none.first(), ProjUnavailableError);
  });

  test("two dx of one project: the first serves it, with a warning", async () => {
    const a = fakeDx(7);
    const { projs, warnings } = service(a, fakeDx(7));
    assert.equal((await projs.load()).length, 1);
    assert.match(warnings.join("\n"), /dx 2 of 2 reads project 7, as dx 1 of 2 does: ignoring dx 2 of 2/);
    assert.equal(projs.dx(7), a);
  });

  test("type defs come from the first dx that can read them", async () => {
    const a = fakeDx(7);
    a.down = true;
    const { projs } = service(a, fakeDx(9));
    assert.equal((await projs.types()).assetTypes[0].id, "t9");
    const { projs: none } = service(a);
    await assert.rejects(none.types(), ProjUnavailableError);
  });
});
