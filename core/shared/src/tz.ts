// Copyright (c) Novant, LLC
// SPDX-License-Identifier: MIT

//////////////////////////////////////////////////////////////////////////
// ianaTz
//////////////////////////////////////////////////////////////////////////

/**
 * Return the full IANA name for time zone `tz`, which is what
 * `Intl` expects. Novant uses short names like "New_York" (see
 * `ProjMeta.tz`), which map to "America/New_York". Full names
 * like "America/Chicago" or "UTC" are returned unchanged.
 * Throw `RangeError` if `tz` is not a known time zone.
 *
 *     new Intl.DateTimeFormat("en", { timeZone: ianaTz(proj.meta.tz) });
 */
export function ianaTz(tz: string): string {
  if (isTz(tz)) {
    return tz;
  }
  byLast ??= new Map(Intl.supportedValuesOf("timeZone").map((z) => [z.slice(z.lastIndexOf("/") + 1), z]));
  const full = byLast.get(tz);
  if (full === undefined) {
    throw new RangeError(`no time zone "${tz}"`);
  }
  return full;
}

//////////////////////////////////////////////////////////////////////////
// Support
//////////////////////////////////////////////////////////////////////////

/** Full IANA names keyed by short name, built on first use. */
let byLast: Map<string, string> | undefined;

/** Return true if `Intl` recognizes time zone `tz`. */
function isTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
