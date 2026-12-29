# Schematics

Schematics are drawn from tiles: small SVG drawings of parts like a
damper, a fan, or a length of duct. Astra lays the tiles out on a grid
to build a diagram of each piece of equipment. For the full design, see
[spec/schematics.md](../../spec/schematics.md).

| Path          | What                                             |
|---------------|--------------------------------------------------|
| `tiles/*.svg` | Astra's tiles, one file each. Edit these.        |
| `tiles.json`  | Built from the SVG files. Don't edit it by hand. |

Every tile has a spec in `TILE_SPECS`
(`core/shared/src/internal/tile.ts`). The spec sets the tile's size, how
it connects to its neighbours, and which roles it must have. Tiles are
checked against their specs, including any tile an ext provides to
replace one of Astra's. After changing a tile, run `npm run schematics`
and commit the result.

To see how a schematic lines up on its grid, add `?debug` to the page's
URL. The cells are drawn in blue with their column and row numbers, each
tile's outline in orange, and each tag's place as a pink dot.

## Precision style

Use thin slate duct walls and a single dashed flow line. The
open end extends the flow past the duct wall. A flow line is
dashed "8 12" from its start, and Astra centres its dashes on
the tile's edges and middle, so it meets its neighbours however
either is turned. Give a curved flow line, as an elbow's,
`pathLength="40"` for each cell it crosses, so its dashes fit it
as a straight line's do. A tee's arms are each half a cell.

Keep the rotor circular and the discharge housing stationary.
A heat wheel spans two ducts, as the mixing box does: 1 × 4,
with outside air through its bottom cell and the building's air
through its top. Its housing crosses both, with its media in
each duct and its rotor face on between them, its spokes in
`state`, turning while it runs.
Probes point down to their readings. On a return duct, whose
readings are above it, Astra turns them to point up.

Pipes are drawn as ducts are, thinner: 10 units wide, centred
in their cell, from 15 to 25, with one dashed flow line. A pump
is an inline pump on its pipe: flanges either side, its casing
with the impeller that spins, and its motor on top. A boiler,
chiller, cooler, heat exchanger, or water heater is 3 × 1, its
pipe ending either side of it, with what makes it one inside: a
burner window and its flame, two shells and a compressor, two
fans, plates with what crosses them, or a coil in a tank. Astra
draws the asset a plant's page is of on a box just larger than
its cells, so leave its edges clear.

A pipe tee's flow is three lines, one per arm, each from the
centre: `flow-left`, `flow-right`, and `flow-down`. Astra runs
each apart, so an arm to a pump that is off stays still while
the rest flow.

The load is what a loop serves, drawn as one coil on the pipe on
its way down from the supply: the pipe from top to bottom, its
`flow` line behind a box a little wider than the coil's, tinted
in `state`, with the coil's wave across the flow, as the coil
tile draws it turned. It is 1 × 1 with ports at its top and
bottom, so it is never turned.

The loads tile says how many things a loop serves, beside the
load, or an air handler or outside air serves, past the duct's
end: its `label` layer, such as "Serves (27)", at a link's size
and weight, as it refers to other equipment as a link does.
Astra puts a chevron after the label, and opens a list of all of
it from there, so leave room after it. Like the space summary,
it is a 4 × 1 overlay with `viewBox="0 0 160 40"` and no ports.

A board's wire is a single 2 wide line in `conduit`, along the
middle of its cells. The device, lamps, gauges, and readings sit
on it, centred, with the wire running into each from its sides.

The space summary comes after the outlet, where the air goes:
three lines, stacked and centred on the duct. The space's name,
quiet, above its temperature, in bold, then "Set" and its
setpoint, quiet, below. Astra puts an icon of the space's type,
such as a door for a room, before the name, and moves the name
past it, so leave room for neither. It is a 4 × 1
overlay with `viewBox="0 0 160 40"` and no ports, with `label`,
`val` and `val-sp` layers. Its lines are stacked with `dy` in
`em`, so they keep together at any size, and run above and below
its own row.

## Drawing a tile

1. Draw it on the grid:
   - The canvas is a whole number of 40 unit cells, matching the spec.
     A 1 x 1 tile has a `viewBox` of "0 0 40 40".
   - Ducts are 24 units wide and centred in their cell, from 8 to 32.
   - Strokes are 1, 1.5, or 2 wide. Astra rounds their caps and joins.
     A large schematic thickens them only a little, so they stay fine.
   - Text is 12 or 13 units, the page's own text sizes. A schematic
     scales to fill its space, but its text always stays the page's
     size, so leave room around text for it to be relatively larger
     when the drawing is small. Use placeholder text about as wide as
     the real value will be. Astra draws it in the page's font.
   - A line that shows more than one value, or mixes styles, is one
     `<text>` made of `<tspan>`s, each of which can be a layer. Put
     every word in a `<tspan>`, and give only the first an `x` and `y`,
     so the line flows as one and can be anchored at either end.
   - Use only the swatch colours below.
2. Name each layer that moves or shows data after its role (below).
3. Save it as `tiles/{name}.svg`, using the name from its spec.
4. Run `npm run schematics` and open `var/schematics-preview.html`. It
   shows a sample VAV, AHU, board, and plant drawn as the app draws
   them, off, running, and with a fault. Below that is each tile off
   and on, rotated if it rotates, with its ports marked.

Connectors, like duct elbows, are drawn once and rotated to fit, so
draw them starting from the left. Parts, like fans, are never rotated,
so draw them with air flowing left to right. Run a connector's edges
right to the edge of its cells, without caps, so copies placed side by
side join without a seam.

## Swatches

Tiles may only use these colours. Each one is replaced by a CSS token
when the tile is built, so the same artwork works in light and dark
mode.

| Swatch    | Colour    | Use it for                                                 |
|-----------|-----------|------------------------------------------------------------|
| `line`    | `#2b2f37` | outlines, and details drawn in the line colour             |
| `body`    | `#e6e9ee` | the body of a part                                         |
| `conduit` | `#cfd6df` | the inside of a duct, pipe, or bus                         |
| `label`   | `#6b7280` | secondary text                                             |
| `bg`      | `#ffffff` | the background, to cut one shape out of another            |
| `state`   | `#5b4bd6` | anything that shows state: grey when off, coloured when on |

Draw everything that shows state in `state`, and never pick its
colour yourself. A `flow` layer takes the colour of its air's
temperature, blue for cold through red for hot, whenever that is
known. The layout gives each tile a tone, such as "supply"
for a duct, "run" for a fan, or "heat" for a reheat coil, and the
`state` swatch takes that tone's colour while the tile is on. So one
fan tile is teal while it runs, and a coil is orange while it heats or
blue while it cools. The colours are tokens a theme can change; see
[State, colour, and motion](../../spec/schematics.md#state-colour-and-motion).

Give every shape a fill, even if it's `fill="none"`. Without one, SVG
fills it black, which isn't a swatch.

## Roles

A layer named after a role comes to life when Astra draws the tile.
Most design tools export a layer's name as its id, and Inkscape's
labels work too. When a tile has more than one layer with the same
role, add a slot name after a dash, like `val-sp` for a setpoint.

| Role    | What it does                                              |
|---------|-----------------------------------------------------------|
| `val`   | Text showing a point's value and unit                     |
| `label` | Text showing a name, such as the space's                  |
| `spin`  | Spins while on, like a fan's rotor                        |
| `flow`  | Dashes that move along it while on, like air in a duct    |
| `turn`  | Rotates from 0 to 90° with the value, like a damper blade |
| `fill`  | Fills from the bottom with the value, like a coil's tint  |
| `alarm` | Only visible while its alarm is on, like a badge          |
| `if`    | Only drawn if its slot has a point, like a caption        |

Layers that spin or turn rotate around the centre of their own bounding
box. If a rotor's parts aren't centred, add an invisible circle around
them to centre the box. A role layer can't have its own transform,
because the role sets one; wrap it in a group instead.

Space `flow` dashes so they repeat every 20 units, such as "8 12", so
the motion lines up from one tile to the next. A flow path drawn right
to left, like the top of the mixing box, takes the pattern backwards,
such as "0 12 8 0", to line up with the duct beside it.

## What a tile can't contain

`npm run schematics` rebuilds each tile from scratch, keeping only
shapes, groups, and text, with the attributes needed to draw them. It
fails on anything else, such as scripts, event handlers, links, images,
styles, gradients, filters, or colours that aren't swatches. It also
fails on a tile that doesn't match its spec. If you forget to run it,
`npm test` will fail.
