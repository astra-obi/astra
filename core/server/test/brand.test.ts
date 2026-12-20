// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { signinPage } from "../src/auth-signin.ts";
import { Brand } from "../src/brand.ts";
import { HttpMod } from "../src/http-mod.ts";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "astra-brand-"));
  for (const name of ["logo.svg", "mark-light.svg", "mark-dark.svg", "signin.png", "favicon.png"]) {
    await writeFile(join(dir, name), `<${name}>`);
  }
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/**
 * Return the content type and body `brand` serves at `path`, or
 * its status, if not 200.
 */
async function served(brand: Brand, path: string): Promise<string | number> {
  const res = await new HttpMod(brand.routes()).service(new Request(`http://astra.test${path}`));
  return res.status === 200 ? `${res.headers.get("content-type")} ${await res.text()}` : res.status;
}

describe("Brand", () => {
  test("Astra's own, with no brand set", async () => {
    const brand = Brand.of();
    assert.equal(brand.name, "Astra");
    assert.deepEqual(brand.logo, { light: "/static/brand/logo-light.svg", dark: "/static/brand/logo-dark.svg" });
    assert.deepEqual(brand.signin, { light: "/static/brand/signin-light.png", dark: "/static/brand/signin-dark.png" });
    assert.equal(brand.favicon, "/static/brand/favicon.svg");
    for (const url of [brand.logo.light, brand.mark.dark, brand.signin.light, brand.favicon]) {
      assert.equal(typeof await served(brand, url), "string", url);
    }
  });

  test("a deployment's images, each at a URL named for its part", async () => {
    const brand = Brand.of({
      name: "Kestrel",
      logo: { light: join(dir, "logo.svg"), dark: join(dir, "logo.svg") },
      mark: { light: join(dir, "mark-light.svg"), dark: join(dir, "mark-dark.svg") },
      signin: { light: join(dir, "signin.png"), dark: join(dir, "signin.png") },
      favicon: join(dir, "favicon.png"),
    });
    assert.equal(brand.name, "Kestrel");
    assert.deepEqual(brand.mark, { light: "/static/brand/mark-light.svg", dark: "/static/brand/mark-dark.svg" });
    assert.equal(brand.favicon, "/static/brand/favicon.png");
    assert.equal(await served(brand, "/static/brand/mark-dark.svg"), "image/svg+xml <mark-dark.svg>");
    assert.equal(await served(brand, "/static/brand/signin-light.png"), "image/png <signin.png>");
    assert.equal(brand.faviconLink(), `<link rel="icon" href="/static/brand/favicon.png">`);
  });

  test("the sign-in logo is the logo, and the favicon the light mark, unless set", () => {
    const brand = Brand.of({
      name: "Kestrel",
      logo: { light: join(dir, "logo.svg"), dark: join(dir, "logo.svg") },
      mark: { light: join(dir, "mark-light.svg"), dark: join(dir, "mark-dark.svg") },
    });
    assert.deepEqual(brand.signin, { light: "/static/brand/signin-light.svg", dark: "/static/brand/signin-dark.svg" });
    assert.equal(brand.favicon, "/static/brand/favicon.svg");
  });

  test("a brand with just a name keeps Astra's artwork", async () => {
    const brand = Brand.of({ name: "Kestrel" });
    assert.equal(brand.name, "Kestrel");
    assert.deepEqual(brand.logo, Brand.of().logo);
    assert.equal(typeof await served(brand, brand.logo.light), "string");
  });

  test("only the brand's images are served", async () => {
    const brand = Brand.of();
    assert.equal(await served(brand, "/static/brand/astra-icon.png"), 404);
    assert.equal(await served(brand, "/static/brand/astra-logo-light.png"), 404);
  });

  test("the sign-in page shows the brand's name, logo, and favicon", () => {
    const brand = Brand.of({ name: "Kestrel & Co", logo: { light: join(dir, "logo.svg"), dark: join(dir, "logo.svg") },
      mark: { light: join(dir, "mark-light.svg"), dark: join(dir, "mark-dark.svg") } });
    const html = signinPage(brand, { next: "/" });
    assert.match(html, /<title>Sign in - Kestrel &amp; Co<\/title>/);
    assert.match(html, /<link rel="icon" href="\/static\/brand\/favicon.svg">/);
    assert.match(html, /<img src="\/static\/brand\/signin-light.svg" alt="Kestrel &amp; Co">/);
  });
});
