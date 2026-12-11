// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Props
//

/**
 * The props set on a space or asset, by prop id, as Novant sends
 * them. How to read a value is up to its PropDef's type (see
 * type-defs.ts): "text" is a string; "number" a number, as a
 * string ("12"); "quantity" a number and unit, as a string
 * ("1200 ft²"); "date" an ISO date ("2024-03-09"); "currency" a
 * whole number of the project's currency's minor unit (cents);
 * and "duration" an ISO 8601 duration ("P15Y").
 */
export type Props = Record<string, string | number | boolean>;
