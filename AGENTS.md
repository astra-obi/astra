# Astra

Astra is an open source app for building operations, on Novant's data,
and a framework to build your own apps for it. It is TypeScript on Node
24 or later, with no build step: Node runs the server as it is, and the
browser is sent the client with its types taken out. So every import
names its file, `.ts` and all.

## Where things are

| Folder         | What                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------- |
| `core/astra`   | The command line: `npm run astra start`, `user add`                                             |
| `core/server`  | The HTTP server, and the server side of apps                                                    |
| `core/client`  | The browser UI, and the client side of apps                                                     |
| `core/shared`  | Code both use: the project model, types, systems, trends                                        |
| `dx/dx-novant` | Reads projects and their data from Novant                                                       |
| `apps/`        | The built-in apps, each in `app-{id}/`                                                          |
| `docs/guides/` | The guides, as on the website                                                                   |
| `spec/`        | Design notes; where they differ from the guides, the guides win                                 |
| `tools/`       | `astradoc`, `icons`, and `schematics`, which make the API reference, icons, and schematic tiles |

## Build an app

Read the Build apps guides first, in order: `docs/guides/apps/anatomy.md`,
`client.md`, `server.md`, `projects.md`, and `live.md`. Then use the
built-in apps in `apps/` as whole examples; `anatomy.md` says what each
shows best.

- A new app goes in `apps/app-{id}/`, and is turned on by adding its id to
  `apps` in `astra.json`.
- Import only Astra's public modules, which the guides list. Anything
  under an `internal/` folder, such as `@astra-obi/client/internal/`, is not
  for apps.
- Keep logic worth testing in plain functions, apart from pages, with tests
  in the app's `test/` folder.

## Check your work

- `npm test` checks the types of everything, then runs every test.
- `npm run typecheck` checks only the types.
- To run Astra, `.env` needs a Novant API key; see
  `docs/guides/start/install.md`. Without one, tests are the way to check.

Never commit `.env`: it holds private API keys.

## Astra's own code

Code in `core/`, `dx/`, and the built-in apps follows these:

- Each file starts with the copyright and license lines, then its imports,
  then its primary type under a `////` banner, as in
  `core/client/src/tree.ts`.
- Comments wrap at column 65, counting indent.
- Doc comments are plain English: a function's says "Return ..." or
  "Throw ...", a field's is a noun phrase, and code names go in
  backticks.
- Novant's terms: a project is `proj` in code, equipment is `Asset`.
