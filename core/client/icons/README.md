# Icons

Astra's icons: every one of [Tabler's](https://tabler.io/icons) outline
icons, and Astra's own, drawn in Tabler's style. Code names one with
`icon("name")` (`@astra-obi/client/icon`), the same for either kind.

| Path                               | What                                           |
|------------------------------------|------------------------------------------------|
| `tabler/tabler-nodes-outline.json` | Tabler's icons, as Tabler ships them: no edits |
| `tabler/LICENSE`, `tabler/VERSION` | Tabler's MIT license, and its version          |
| `astra/*.svg`                      | Astra's own icons, one file each: the source   |
| `astra/astra-nodes.json`           | Astra's, built from the SVGs: do not edit      |

The server reads both JSON files at startup, and sends each icon at
`/static/icons/{name}.svg`. All of these are in git: run
`npm run icons` (below), then commit what it changed.

## Add an icon

1. Draw it on Tabler's grid, in Tabler's style:
   - a 24 x 24 canvas, with the drawing inside its 2px padding
   - strokes 2 wide, with round caps and joins
   - outlines; fill only a small solid part, such as a dot
2. Export it as `astra/{name}.svg`: lowercase words joined by
   dashes, such as `vav-box.svg`. Flatten transforms on export.
3. Run `npm run icons`, and look at `var/icons-preview.html`, where
   it shows beside some of Tabler's.

Colors in the file do not matter: an icon is drawn in the color of
the text it is in. A part to draw in a second color, name `accent`
(the layer's name, which exports as its id): it is drawn in
`--icon-accent`, if set, else as the rest.

`npm run icons` fails, writing nothing, if a file does not fit the
style, or uses what an icon cannot keep, such as a gradient.
`npm test` fails if you forget to run it: if what it builds is not
up to date with the SVG files.

## Name an icon

`icon()` takes any name as a string, so a name can come from a table
or from data. A name that is no icon shows nothing, so `npm test`
checks each name core and the apps write as a literal, such as
`icon("bolt")`, and fails on one that is no icon. A name made at
run time, such as from a table, it cannot see: test those where they
are made.

## Override one of Tabler's

An Astra icon named as one of Tabler's replaces it everywhere, so
it can fix one that does not suit, with no change to code that
names it. Name the file as Tabler's: `air-conditioning.svg`.
`npm run icons` lists each override, and the preview shows it
beside Tabler's.

## Update Tabler

1. `npm install -D -E @tabler/icons@latest`
2. `npm run icons -- update`, which copies its icons in, then builds.
   It lists any of Astra's icons that override one of Tabler's
   only now, Tabler having added its name: keep each, if meant;
   else rename it, or delete it to use Tabler's.
3. Run `npm test`: it catches an icon Tabler dropped that code
   still names.
