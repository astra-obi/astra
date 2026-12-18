// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { IconError, isIconName, readIconSvg } from "../src/icons.ts";

/** Return the problems `readIconSvg` finds in `text`. */
function problems(text: string): string[] {
  try {
    readIconSvg(text);
    return [];
  } catch (err) {
    assert.ok(err instanceof IconError);
    return err.problems;
  }
}

describe("readIconSvg", () => {
  test("a clean icon is its shapes, Tabler's style dropped", () => {
    const nodes = readIconSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 6l6 6l-6 6"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>`);
    assert.deepEqual(nodes, [
      ["path", { d: "M9 6l6 6l-6 6" }],
      ["circle", { cx: "12", cy: "12", r: "1", fill: "currentColor" }],
    ]);
  });

  test("a design tool's export is cleaned: ids, groups, colors, metadata", () => {
    const nodes = readIconSvg(`<?xml version="1.0" encoding="UTF-8"?>
      <svg width="24px" height="24px" viewBox="0 0 24 24" version="1.1" xmlns="http://www.w3.org/2000/svg"
           xmlns:xlink="http://www.w3.org/1999/xlink">
        <!-- Generator: Sketch -->
        <title>vav-box</title>
        <defs></defs>
        <g id="Page-1" stroke="#000000" stroke-width="2" fill="none" fill-rule="evenodd" stroke-linecap="round">
          <rect id="box" x="3" y="6" width="18" height="12" rx="2"></rect>
          <line id="accent" x1="7" y1="12" x2="17" y2="12"/>
        </g>
      </svg>`);
    assert.deepEqual(nodes, [
      ["rect", { x: "3", y: "6", width: "18", height: "12", rx: "2" }],
      ["line", { x1: "7", y1: "12", x2: "17", y2: "12", style: "stroke: var(--icon-accent, currentColor)" }],
    ]);
  });

  test("a fill of any color fills in the icon's color", () => {
    const nodes = readIconSvg(`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="1" fill="#123456"/></svg>`);
    assert.deepEqual(nodes, [["circle", { cx: "12", cy: "12", r: "1", fill: "currentColor" }]]);
  });

  test("what does not fit Tabler's style is a problem, each named", () => {
    const found = problems(`<svg viewBox="0 0 48 48">
      <g transform="translate(2 2)"><path d="M1 1" stroke-width="1.5"/></g>
      <text>hi</text>
      <path d="M2 2" filter="url(#f)"/>
    </svg>`);
    assert.equal(found.length, 5);
    assert.match(found[0], /viewBox must be "0 0 24 24"/);
    assert.match(found[1], /transform/);
    assert.match(found[2], /stroke-width must be "2"/);
    assert.match(found[3], /<text> is not a shape/);
    assert.match(found[4], /filter/);
  });

  test("a fill on the svg, a shape missing geometry, or nothing drawn is a problem", () => {
    assert.match(problems(`<svg viewBox="0 0 24 24" fill="#000"><path d="M1 1"/></svg>`)[0], /fill every shape/);
    assert.match(problems(`<svg viewBox="0 0 24 24"><circle cx="1" cy="1"/></svg>`)[0], /<circle> has no r/);
    assert.match(problems(`<svg viewBox="0 0 24 24"></svg>`)[0], /draws nothing/);
  });

  test("XML that is not well formed is a problem", () => {
    assert.match(problems(`<svg viewBox="0 0 24 24"><path d="M1 1"></svg>`)[0], /not well formed/);
    assert.match(problems(`<path d="M1 1"/>`)[0], /not <svg>/);
  });

  test("character references are decoded", () => {
    const nodes = readIconSvg(`<svg viewBox="0 0 24 24"><path d="M1&#32;1&#x20;2"/></svg>`);
    assert.deepEqual(nodes, [["path", { d: "M1 1 2" }]]);
  });
});

describe("names", () => {
  test("an icon name is lowercase words joined by dashes", () => {
    assert.ok(isIconName("vav-box"));
    assert.ok(isIconName("24-hours"));
    assert.ok(!isIconName("VAV-box"));
    assert.ok(!isIconName("vav--box"));
    assert.ok(!isIconName("vav_box"));
  });
});
