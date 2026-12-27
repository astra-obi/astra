// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//
// Shows temperatures in the unit used where the project is, its
// `ProjMeta.localeTempUnit`, whichever each was published in.
// The server sends everything as published; Session converts the
// project for pages, and AppContext the values it reads. Kept
// apart from both, with no DOM or network, so it can be tested.
//

import type { Point, PointVal, ProjMeta } from "@astra-obi/shared/model";
import { Proj } from "@astra-obi/shared/proj";
import { TrendFrame } from "@astra-obi/shared/trend-frame";
import { findPoint } from "./trend-source.ts";

//////////////////////////////////////////////////////////////////////////
// Projects and values
//////////////////////////////////////////////////////////////////////////

/**
 * Return `published`, a project as published, with the unit of
 * each temperature point changed to the project's own.
 */
export function localeProj(published: Proj): Proj {
  const fields = published.toJSON();
  const to = published.meta.localeTempUnit;
  return new Proj({
    ...fields,
    sourceMaps: fields.sourceMaps.map((map) => ({
      ...map,
      points: map.points.map((p) => {
        const conv = tempConv(p, to);
        return conv === undefined ? p : { ...p, unit: conv.unit };
      }),
    })),
  });
}

/**
 * Return current values `vals` with each temperature converted
 * to the unit its point has in `localeProj`. `published` is the
 * project as published.
 */
export function localeVals(published: Proj, vals: readonly PointVal[]): PointVal[] {
  return vals.map((v) => {
    if (typeof v.val !== "number") return v;
    const conv = convOf(published, v.id);
    return conv === undefined ? v : { ...v, val: convertTemp(v.val, conv) };
  });
}

/**
 * Return trend data `frame` with each temperature converted, as
 * `localeVals` does. A "diff" of a temperature is a change in
 * it, so is converted as one. A "sum" of temperatures can't be
 * converted, and means nothing, so its vals are `null`.
 */
export function localeFrame(published: Proj, frame: TrendFrame): TrendFrame {
  const vals = frame.pointIds.map((id) => {
    const conv = convOf(published, id);
    if (conv === undefined) return [id, frame.vals(id)] as const;
    const diff = conv.diff || frame.aggregate === "diff";
    const lost = frame.aggregate === "sum" && !diff;
    return [id, frame.vals(id).map((v) =>
      typeof v !== "number" ? v : lost ? null : convertTemp(v, { ...conv, diff }))] as const;
  });
  return new TrendFrame({ ...frame.toJSON(), vals: Object.fromEntries(vals) });
}

/**
 * Return how to convert the values of point `id`, or
 * `undefined` to leave them as published.
 */
function convOf(published: Proj, id: string): TempConv | undefined {
  const point = findPoint(published, id);
  return point === undefined ? undefined : tempConv(point, published.meta.localeTempUnit);
}

//////////////////////////////////////////////////////////////////////////
// Converting
//////////////////////////////////////////////////////////////////////////

/** How to convert a point's values. */
export interface TempConv {
  /** Unit they are converted to: "°F", "°C", "Δ°F", or "Δ°C". */
  unit: string;

  /**
   * Whether they are differences between temperatures, not
   * temperatures: 5 °C is 41 °F, but a difference of 5 °C is
   * one of 9 °F.
   */
  diff: boolean;
}

/**
 * Return how to convert the values of `p`, a point as published,
 * to `to`, or `undefined` if it is not a temperature, or is in
 * that unit already.
 */
export function tempConv(
  p: Pick<Point, "kind" | "type" | "unit" | "props">,
  to: ProjMeta["localeTempUnit"],
): TempConv | undefined {
  const [, delta, from] = /^(Δ?)°([CF])$/.exec(p.unit ?? "") ?? [];
  if (p.kind !== "num" || from === undefined || from === to) {
    return undefined;
  }
  const diff = delta !== "" || DIFF_TYPES.test(p.type) || DIFF_MODIFIERS.includes(p.props.modifier ?? "");
  return { unit: `${delta}°${to}`, diff };
}

/**
 * Return `val` converted by `conv`, to 3 decimals, which is as
 * many as trends have.
 */
export function convertTemp(val: number, conv: TempConv): number {
  const zero = conv.diff ? 0 : 32;
  const out = conv.unit.endsWith("F") ? val * 1.8 + zero : (val - zero) / 1.8;
  return Math.round(out * 1000) / 1000;
}

/**
 * Point types that are differences, even with a plain "°C" or
 * "°F" unit, such as "chilled_water_diff_temp_sensor" and
 * "air_temp_bias_sensor".
 */
const DIFF_TYPES = /_diff_temp_|_temp_(bias|offset)_|_(superheat|subcooling)_/;

/** Values of the "modifier" prop that make a point one. */
const DIFF_MODIFIERS = ["differential", "offset"];
