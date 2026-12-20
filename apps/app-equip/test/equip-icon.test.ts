// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { BY_SERVICE, equipIcon, equipKind, FAMILIES, OTHER } from "../src/client/equip-icon.ts";

/** The icon set's dir. */
const ICONS = join(import.meta.dirname, "../../../core/client/icons");

describe("equipIcon", () => {
  test("a type gets its family's icon", () => {
    assert.equal(equipIcon("mech.vav"), "air-conditioning");
    assert.equal(equipIcon("mech.boiler"), "flame");
    assert.equal(equipIcon("elec.meter"), "gauge");
  });

  test("a type no family lists gets its service's icon, else a box", () => {
    assert.equal(equipIcon("elec.ats"), "bolt");
    assert.equal(equipIcon("fire.sprinkler"), "fire-extinguisher");
    assert.equal(equipIcon("mech.air_compressor"), "box");
    assert.equal(equipIcon("generic"), "box");
    assert.equal(equipIcon(""), "box");
  });

  test("a type is in one family at most", () => {
    const types = FAMILIES.flatMap((f) => f.types);
    assert.deepEqual(types.filter((t, i) => types.indexOf(t) !== i), []);
  });

  test("every icon it may give is an icon", async () => {
    const read = async (file: string) => Object.keys(JSON.parse(await readFile(join(ICONS, file), "utf8")));
    const known = new Set([
      ...await read("tabler/tabler-nodes-outline.json"),
      ...await read("astra/astra-nodes.json"),
    ]);
    const names = [...FAMILIES.map((f) => f.icon), ...Object.values(BY_SERVICE), OTHER];
    assert.deepEqual(names.filter((n) => !known.has(n)), []);
  });
});

describe("equipKind", () => {
  test("a type gets its family's name and icon", () => {
    assert.deepEqual(equipKind("mech.vav"), { label: "Air", icon: "air-conditioning" });
    assert.deepEqual(equipKind("mech.fan"), { label: "Fans", icon: "propeller" });
  });

  test("a type no family lists gets its service, else Other", () => {
    assert.deepEqual(equipKind("elec.ats"), { label: "Electrical", icon: "bolt" });
    assert.deepEqual(equipKind("light.fixture"), { label: "Lighting", icon: "bulb" });
    assert.deepEqual(equipKind("mech.air_compressor"), { label: "Other", icon: "box" });
    assert.deepEqual(equipKind(""), { label: "Other", icon: "box" });
  });

  test("every family has its own name", () => {
    const labels = FAMILIES.map((f) => f.label);
    assert.equal(new Set(labels).size, labels.length);
  });
});
