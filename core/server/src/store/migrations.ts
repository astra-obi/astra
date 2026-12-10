// Copyright (c) The Astra-OBI Authors
// SPDX-License-Identifier: MIT

//
// Astra's database migrations. A step never changes
// once released: to change the schema, add a step.
//

import type { SqlMigration } from "./sql-db.ts";

export const migrations: readonly SqlMigration[] = [
  // 1: users, and their grants
  [
    `create table user (
      id            integer primary key,
      username      text    not null unique collate nocase,
      name          text    not null,
      email         text    collate nocase,
      password      text    not null,
      admin         integer not null check (admin in (0, 1)),
      default_level text    not null default 'read' check (default_level in ('read', 'edit', 'control')),
      created       integer not null
    )`,
    "create unique index user_email on user (email) where email is not null",
    `create table user_grant (
      user_id integer not null references user (id) on delete cascade,
      app     text    not null,
      level   text    not null check (level in ('deny', 'read', 'edit', 'control')),
      primary key (user_id, app)
    )`,
  ],

  // 2: user sessions
  [
    `create table user_session (
      id        integer primary key,
      token     text    not null unique,
      user_id   integer not null references user (id) on delete cascade,
      created   integer not null,
      last_used integer not null
    )`,
    "create index user_session_user on user_session (user_id)",
  ],
];
