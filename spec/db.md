# Database

How Astra stores its own data: users, sessions, and the rest of what Astra
keeps itself. Building data is not here: it comes from the dx.

## SQLite

Astra's database is SQLite, through Node's built-in `node:sqlite`: no
dependency, no setup, one file. Every Astra has a database; nothing that
needs one checks whether it exists.

The file is `{homeDir}/var/astra.db`. Astra creates `var/` and the database
at startup if they are missing.

`var/` holds what Astra writes as it runs: the database now, and later such
things as logs and caches. It is never edited by hand, and never committed.
To back up a site, stop Astra and copy `var/`.

## Layers

```
┌─────────────────┐
│   Astra code    │   calls the stores
└────────┬────────┘
┌────────┴────────┐
│     stores      │   UserStore, SessionStore, ...: typed methods, the only SQL
└────────┬────────┘
┌────────┴────────┐
│    Database     │   opens the database, runs migrations and transactions
└────────┬────────┘
┌────────┴────────┐
│   node:sqlite   │   SQLite, built into Node
└─────────────────┘
```

- **Stores** are the only code that contains SQL. Each one is a class with
  typed, async methods (`users.get(id)`), and the rest of Astra uses them,
  never `Database` or SQL directly.
- **`Database`** opens the database, applies its settings, runs the
  migrations, and runs transactions.

So moving to another database would mean rewriting `Database` and the
stores, and nothing that calls them.

Exts have no access to the database.

## Settings

`Database` opens the database with:

| Setting               | Why                                              |
|-----------------------|--------------------------------------------------|
| `journal_mode = WAL`  | reads do not wait for writes                     |
| `foreign_keys = ON`   | SQLite leaves foreign keys off unless asked      |
| `busy_timeout = 5000` | a write waits for a lock, rather than failing    |

## Migrations

The schema is built by migrations: numbered steps, each a list of SQL
statements, kept in order in the server's code.

```ts
const migrations = [
  // 1: users
  ["create table user (...)"],
  // 2: sessions
  ["create table session (...)"],
];
```

At startup `Database` compares the database's version (SQLite's
`user_version`) with the number of steps, and applies each step it has not
yet applied, in order. Each step runs in its own transaction, and sets
`user_version` to its number when it commits, so a step that fails leaves the
database at the step before it.

The rules:

- **A step never changes once released.** To change the schema, add a step.
- **Steps only go forward.** There are no down steps; a mistake is fixed by a
  later step.
- **A newer database stops Astra.** If the database's version is above the
  number of steps, it was written by a newer Astra, and Astra will not start
  rather than risk it.
