// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { checkConfig } from "../src/config.ts";

let home: string;
let path: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "astra-config-"));
  path = join(home, "astra.json");
  await mkdir(join(home, "brand"));
  for (const name of ["logo-light.svg", "logo-dark.svg", "mark.svg", "signin.png", "favicon.ico", "notes.txt"]) {
    await writeFile(join(home, "brand", name), "");
  }
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

/** Return the message checkConfig throws for `json`. */
function why(json: unknown): string {
  try {
    checkConfig(json, path);
  } catch (err) {
    return (err as Error).message;
  }
  assert.fail("no error");
}

describe("checkConfig brand", () => {
  test("without a brand, there is none: Astra's own", () => {
    assert.equal(checkConfig({}, path).brand, undefined);
  });

  test("a brand may set just a name", () => {
    assert.deepEqual(checkConfig({ brand: { name: " Kestrel " } }, path).brand, { name: "Kestrel" });
  });

  test("each image is found from astra.json's folder, by its full path", () => {
    const brand = checkConfig({
      brand: {
        name: "Kestrel",
        logo: { light: "brand/logo-light.svg", dark: "brand/logo-dark.svg" },
        mark: "brand/mark.svg",
        signin: "./brand/signin.png",
        favicon: "brand/favicon.ico",
      },
    }, path).brand;
    assert.deepEqual(brand, {
      name: "Kestrel",
      logo: { light: join(home, "brand/logo-light.svg"), dark: join(home, "brand/logo-dark.svg") },
      mark: { light: join(home, "brand/mark.svg"), dark: join(home, "brand/mark.svg") },
      signin: { light: join(home, "brand/signin.png"), dark: join(home, "brand/signin.png") },
      favicon: join(home, "brand/favicon.ico"),
    });
  });

  test("a brand needs a name, and only the settings it knows", () => {
    assert.match(why({ brand: {} }), /brand\.name must be a name/);
    assert.match(why({ brand: { name: "  " } }), /brand\.name must be a name/);
    assert.match(why({ brand: "Kestrel" }), /brand must be an object/);
    assert.match(why({ brand: { name: "K", color: "#0e7c86" } }), /unknown brand setting "color"/);
  });

  test("the logo and the mark go together", () => {
    assert.match(why({ brand: { name: "K", logo: "brand/mark.svg" } }), /logo and brand\.mark go together/);
    assert.match(why({ brand: { name: "K", mark: "brand/mark.svg" } }), /logo and brand\.mark go together/);
  });

  test("each image must be there, and an image", () => {
    assert.match(why({ brand: { name: "K", favicon: "brand/none.svg" } }), /brand\.favicon: no file at .*none\.svg/);
    assert.match(why({ brand: { name: "K", favicon: "brand/notes.txt" } }), /brand\.favicon must be an image/);
    assert.match(why({ brand: { name: "K", favicon: "" } }), /brand\.favicon must be a path/);
    assert.match(
      why({ brand: { name: "K", logo: { light: "brand/logo-light.svg", dark: "brand/none.svg" }, mark: "brand/mark.svg" } }),
      /brand\.logo\.dark: no file at/,
    );
  });

  test("an image for both schemes needs both, and nothing else", () => {
    const art = (logo: unknown) => why({ brand: { name: "K", logo, mark: "brand/mark.svg" } });
    assert.match(art({ light: "brand/logo-light.svg" }), /brand\.logo must be a path, or \{ "light"/);
    assert.match(art(["brand/logo-light.svg"]), /brand\.logo must be a path, or \{ "light"/);
    assert.match(art({ light: "brand/logo-light.svg", dark: "brand/logo-dark.svg", dim: "x" }), /brand\.logo must be a path/);
  });
});
