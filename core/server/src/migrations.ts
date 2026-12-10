// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra's database migrations. A step never changes
// once released: to change the schema, add a step.
//

import type { SqlMigration } from "./sql-db.ts";

export const migrations: readonly SqlMigration[] = [];
