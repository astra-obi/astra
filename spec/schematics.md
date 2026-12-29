# Schematics

How Astra draws equipment: a schematic, a diagram of an asset with its
live values in place, its parts moving and coloured by state. Status:
being built. A VAV, CAV, AHU, RTU, DOAS, or MAU shows a live schematic
on its asset page, a boiler, chiller, dry cooler, cooling tower, heat
exchanger, water heater, or pump shows its plant, and every other type
shows a board until its own layout is built.

A schematic is not drawn by hand for each asset. Astra assembles it from
tiles, small SVG drawings of parts, such as a damper, a fan, a coil, or a
length of duct, laid out on one grid by general rules from what the block
model says: the asset's type, its points, and what feeds it. A schematic
is a representation of the model, not an as-built drawing: its order of
parts follows rules that are usually right, not the asset's real one, and
it draws only what the model has, so a filter with no point is not drawn.

Assembled, one set of tiles draws every variant of a kind, such as an AHU
with or without an economizer, preheat, or return fan; and swapping a
tile, such as the fan, restyles every schematic that has one (see
[Customizing](#customizing)). Tiles are all that can be swapped: how
they are laid out is Astra's alone, one layout for everyone, so what
users tell us of it improves it for all.

## The grid

Every schematic is laid out on one grid, of one kind of tile:

| What      | Rule                                                                         |
|-----------|------------------------------------------------------------------------------|
| Cell      | 40 x 40 units                                                                |
| Tile      | a whole number of cells: a damper 1 x 1, a mixing box 1 x 4, a chiller 3 x 1 |
| Ports     | where a tile joins the next: on a cell's edge, at a lane's centre line       |
| Tag bands | rows beside each lane that hold the tags, so no tag covers another or a part |

Each tile has a spec, of its name, in Astra's code (`TILE_SPECS`): its
size in cells, its kind, its ports, and the roles it must have. The specs
are the contract for Astra's tiles, and for any an ext draws to replace
them. A tile has no place for value tags: the layout puts each tag in a
band, beside the tile it belongs to.

Connectors are tiles too: duct, pipe, and bus, each with straight, elbow,
tee, and header pieces, and a board's wire. What a connector carries sets its tone, not its
artwork: air (supply, return, outside, exhaust), water (chilled, hot,
condenser), or power.

A schematic scales to fill the width of its stage, up to twice its own
size, but its text never scales: it is always the page's size, 12px
captions and 13px values. Outlines thicken only up to 1.25 times, so a
large schematic isn't heavy. Since the text stays small, the tag bands
are cut to the text in them, so a large schematic has no empty band
above or below it. The drawing shrinks to fit too, but never below 0.8
of its size, where tags three cells apart would crowd; a narrower stage
scrolls.

A schematic has a title, which says what it shows, such as "Airflow and
reheat". The layout writes it from the parts it drew, and a page can use
it as the heading over the drawing.

## Layouts

An asset type has one of four layouts, each a way of laying tiles out on
the grid:

| Layout   | For                                                              | Lays out                                                |
|----------|------------------------------------------------------------------|---------------------------------------------------------|
| Air      | VAV, CAV, AHU, RTU, DOAS, MAU, FCU, heat pump, ERV, HRV          | sections along a duct, left to right                    |
| Water    | chiller, boiler, pump, cooler, heat exchanger, water heater      | a plant's loop: supply and return pipes                 |
| One-line | switchboard, panel, meter, breaker, ATS, generator, PV, UPS      | a bus from its source, down                             |
| Board    | lighting, sensors, IAQ, fire, security, and every other type     | a row of tiles: the device, then each output or reading |

### Air

An air layout is a train of sections along a duct, in one general order:

```
outside air → OA damper → mixing box → filter → preheat → heat wheel
  → cooling coil → heating coil → supply fan → humidifier → discharge → space
```

- A section is drawn if the asset has points for it: an outside air
  damper's point draws the OA damper; a preheat valve's, the preheat coil.
- A return fan, return or exhaust damper, or return air temperature adds
  a second lane above, the return duct, which runs right to left: in
  from the space past the return air probe and the return fan, then out
  past the exhaust damper, above the OA damper. The mixing box is the one
  tile across both lanes, with the return damper in it.
- A sensor is a probe, a dot on the duct between sections, with its tag:
  outside air temperature at the inlet; mixed air temperature after the
  mixing box; discharge temperature and duct static pressure after the
  fan.
- Parts on the supply duct are tagged above it, and sensors below it.
  Everything on the return duct is tagged above it, so its probes are
  turned to point up at their tags.
- Tags in a row are three cells apart, so that at the smallest the
  drawing goes, their text still has room. The return damper's tag sits
  beside the mixing box, a little nearer.
- The air in each length of duct takes the temperature measured there:
  outside air up to the mixing box, return air in it, mixed air after it,
  and discharge air from the first coil that changes it.
- A terminal unit's train ends in the space it serves, by name after an
  icon of its type, such as a door for a room, with the space's
  temperature and setpoint, if it has points for them. An air handler's
  shows no space, as it feeds terminal units, not a space.
- What feeds the asset is drawn where it joins. What feeds it air, such
  as its AHU, is named before its inlet, a link to its page, or for
  outside air, to its system's. Each system of water that feeds it is
  one link, named for the system, such as "Hot Water", under the coil
  the water serves, on a line down from it: hot water the heating coil,
  or else the preheat coil, and chilled or condenser water the cooling
  coil, as the system's `fluid_loop` says. What feeds it but is in no
  system could carry anything, so it isn't drawn.
- A system's link is one however many pumps it has, as which pump runs
  is the plant's concern, and pump state alone can mislead in a plant of
  any size. It goes to the system's page, or in an app with none, to
  the first by name of what makes the water. While any of its pumps
  runs, its line takes the colour of its water and its icon fills. What
  has nowhere to join, such as a pump feeding a VAV with no coil, is
  only in the asset page's list of its connections, as are the pumps.

An AHU, RTU, DOAS, and MAU are laid out this way. Heat wheels,
humidifiers, and exhaust fans aren't drawn yet, and the return fan is
drawn facing the way the supply fan does.

A VAV is a short train: inlet, damper, a fan if it has one, reheat coil,
space.

### Water

A water layout draws a plant, not only one asset: a system of water, as
set up in Novant. The schematic of each boiler, chiller, dry cooler,
cooling tower, heat exchanger, water heater, or pump that makes or moves
its water shows the whole system, the asset itself marked. One in no
system gets a board.

```
     B-1          HWP-1      Supply   Differential pressure
     0 %          65 %       160 °F         8.1 psi
 ┌───[▣]───┬─┬────(✣)────┬──────┴──────────────┴─────┐
 │         │ │   HWP-2   │                           │  Serves
 ├───[▣]───┘ └────(✣)────┘                           │  AHU-1 and 26 more
 │   B-2                                             │
 └──────────────────────┬────────────────────────────┘
                     Return
                     141 °F
```

- What makes the water is each boiler, chiller, or the like in the
  system that nothing else in it feeds. A heat exchanger is in two
  systems: it makes the water of the one it heats, and is one of the
  things the other serves.
- What makes the water is one bank, and the pumps another, each its
  assets side by side between two headers, in the order the water
  goes. A bank of one needs no headers, so it sits right on the
  supply. The return comes up into the first bank's inlet.
- It is as short as it can be, so it is drawn as large as it can be: one
  length of pipe comes between a pump or a probe and what is next to it,
  and more only where tags need the room. The supply turns down one
  length past its last probe.
- A boiler, chiller, cooler, heat exchanger, or water heater is three
  cells wide and spans its branch; a pump is an inline pump on its branch. Each is
  named above it, a link to its page, with a boiler's firing rate or a
  chiller's load, or a pump's speed. It lights while it runs, and takes
  its first alarm or fault as a badge. The page's own asset is drawn
  on a box, as a link is while hovered.
- The supply has its temperature and differential pressure on it, the
  return its temperature. A loop's own supply and return temperatures
  are used, or else those leaving and entering its one boiler or
  chiller. A loop with several, and only their own temperatures,
  shows each one's leaving temperature in its tag, if it has no
  firing rate or load.
- Its pipes flow, in the colour of their water, while any of its pumps
  runs. With no pumps, they flow while a pump that what makes the water
  has a point for runs, but not a cooling tower's, which may only spray
  it; or else while any of what makes the water runs. In a
  bank of pumps, a pump's branch flows only while it runs, and a length
  of header only for the branches it feeds. A boiler or chiller that is
  off may still pass water, so its branch flows while the loop does.
- What the loop serves is one tile past the end of the supply, said
  briefly: "Serves (27)", which opens a list of it all. It is all that
  the system feeds, its own unit heaters and valves too.

Not yet drawn: a water-cooled chiller joining its chilled water loop to
its condenser water loop and cooling tower; flow; bypass valves; a lead
pump; and folding a large plant.

### One-line

A one-line layout draws power: the grid turned on its side, a bus down
from its source, with what it feeds branching off, from what feeds what.

```
  Utility ── [ Main Meter ] ── [ MSB ] ─┬─ [ Panel A ]
                                        ├─ [ Panel B ]
                                        └─ [ ATS ] ── [ Generator ]
```

A meter's tile shows its power, demand, and energy, as totals; a powered
tile takes the power tone; a breaker shows its state by its handle.

### Board

A board is for what has no flow to follow: one row of tiles on the grid,
the device first, then a wire from it past a tile for each of its
readings.

```
              Enable              Discharge Air              Fan Speed
                On                   94.6 °F                   62 %
 [▣]───────────(●)───────[−]────────────[−]───────(●)─────────[▯]
   Status              Space Temp               Compressor
     On                 71.8 °F                     On
```

- The device takes the asset's run status, so it lights while the asset
  runs, and its status is tagged below it. Its first alarm or fault
  badges it.
- A point that is on or off is a lamp, lit while on. A percent is a
  gauge, filled to its value. Any other value is a reading.
- Readings are three cells apart, and their tags take turns above and
  below the wire, so tags in a row are six cells apart and a point's
  own name fits as its caption. A name too long even for that is cut
  short.
- It shows one point of each kind the asset has, picked by the rules of
  [Points](#points), in the asset's order, up to six; the rest are in
  the list of every point under it.

A board is the layout of every asset type without another, so each asset
has a schematic, and of every type whose own layout isn't built yet, such
as a switchboard until the one-line layout is.

Later, a board may know some kinds better, as these:

| Kind                       | Tiles                                                                                      |
|----------------------------|--------------------------------------------------------------------------------------------|
| Lighting controller, panel | one per output: on or off, its level, its scene                                            |
| Luminaire                  | the fixture: its level, colour temperature, emergency test                                 |
| IAQ, sensor, thermostat    | one per reading: CO2, PM2.5, TVOC, temperature, humidity; with a setpoint where it has one |
| Fire, security, leak, gas  | the device, and its state: normal, alarm, or fault                                         |

## Points

A section or tile shows points, each in a slot: a place one point fills,
such as the space temperature, or the damper. A slot lists Novant point
types in order of preference: the first type the asset has a point of
fills it, so a damper shows its position, or else its command. A slot may
also take only points of a mode ("heating", "cooling") or a stage.

Of the points of a type, a slot takes the one that says how the asset is
running now. Controllers often hold several copies of one value: the one
in control, a local one, one from the BAS, and limits and alarms around
it. A slot never takes an alarm, a limit, an offset, a runtime, a
simulation, or a setpoint for when a space is empty or on standby. Of the
rest, it prefers the point whose `modifier` is "effective", then a plain
one, then one for the occupied schedule, then a local one; and a meter's
total or average over a single phase. These rules are `pickPoint`, used
by every layout.

A section draws if any of its slots is filled; a slot no point fills
leaves its tag out.

## Tiles

A tile is one SVG, drawn on the grid. Its layers' names, which design
tools export as ids, say what each part does; a tile names no point, as
the layout binds its slots when it places it.

```svg
<svg viewBox="0 0 40 40">              a damper: 1 x 1 cell
  <rect ... />                         the duct and housing: always drawn
  <line id="flow" ... />               air moving, while on
  <line id="turn" ... />               the blade: turns 0 to 90° with position
</svg>
```

| Role    | On      | Does                                                           |
|---------|---------|----------------------------------------------------------------|
| `val`   | text    | the value and its unit                                         |
| `label` | text    | the name of what it draws: a space's                           |
| `spin`  | a rotor | turns about its centre while on: a fan, a pump                 |
| `flow`  | a path  | dashes move along it, in its direction, while on or above zero |
| `turn`  | a blade | turns 0 to 90° by percent: a damper, a breaker's handle        |
| `fill`  | a shape | fills by percent: a valve, a dim level, a load                 |
| `alarm` | a badge | shown while an alarm point of its slot's types is on           |
| `if`    | a group | drawn only if its slot has a point: a setpoint and its caption |

A role, then a dash and a slot, names one of several: `val-sp`, a space's
setpoint beside its temperature, `val`. A value shown inside a tile, such
as a space's temperature, is `val` text; a value beside one is its tag.

An alarm point never fills a slot, but `alarm` shows it where it belongs:
"Diagnostic: Flow Sensor Failure" as a badge on the flow sensor.

### Style

Flat line art: quiet greys, with colour kept for state, as in the rest of
Astra's chrome. No 3D, gradients, shadows, or photos. Text is drawn in the
page's font, so tiles never embed one.

| Rule    | What                                                     |
|---------|----------------------------------------------------------|
| Size    | its spec's cells; a duct 24 wide, centred on its cell    |
| Strokes | 1, 1.5, or 2 wide, drawn with round caps and joins       |
| Text    | 12 or 13 units, the page's `text-xs` and `text-sm`       |
| Colours | only the swatches: line, body, conduit, label, bg, state |

The cleaner maps each swatch to a CSS token, so light and dark, and a
theme later, come free; any other colour fails the build. The `state`
swatch draws in the colour of the tile's state: grey while off, its
tone's colour while on. The style guide, for whoever draws tiles, is
[core/schematics/README.md](../core/schematics/README.md).

### Building

`npm run schematics` builds the tiles, as `npm run icons` does icons:

- cleans what design tools add
- removes what a tile must not do: scripts, `on*` handlers,
  `foreignObject`, links outside the file, `@import`
- checks each tile against its spec: its size, and the roles it must
  have; and its colours against the swatches
- writes `var/schematics-preview.html`: each tile, and sample schematics
  of each layout, in light and dark, with made-up values, in every state

It fails, writing nothing, on a problem. `npm test` fails if what it
builds is not up to date with the sources.

`npm run schematics -- preview {dir}` checks the tiles of an ext, in
folder `dir`, and shows them in the preview beside Astra's, so whoever
draws them sees them in place before Astra loads them.

## What says what

| What                                       | Where                                                           |
|--------------------------------------------|-----------------------------------------------------------------|
| How a part looks                           | its tile: `damper.svg`, `fan.svg`, `pipe-tee.svg`, `boiler.svg` |
| Which points make a section, and its slots | the sections table                                              |
| The order of sections                      | one order for air, one for water                                |
| Which layout an asset type has             | the layouts table: `mech.vav` air, `mech.boiler` water          |
| How tiles are laid out                     | the four layouts, in code                                       |

Tiles are SVG, and can come from an ext. The rest is the tile layout's
own: its tables are data, so they are easy to read and change, but only
in Astra, never from an ext.

## The tile layout

Laying out and drawing are apart, joined by plain data, a `Schematic`:

```
 model ──▶ TileLayout ──▶ Schematic ──▶ schematic(), with the tiles ──▶ SVG
```

Both happen in the browser, which already has the project from
`cx.proj()` and the tiles as JSON. A `TileLayout` takes an asset and its
project, and returns its schematic: the tiles, where each goes on the
grid, and which point fills each slot. `drawSchematic` turns that into
SVG. Both are plain functions of their inputs, with no I/O, so both are
tested in Node.

```ts
/** What lays out the schematic of an asset. */
interface TileLayout {
  /** Return the schematic of `asset` in `proj`; undefined if none. */
  layout(proj: Proj, asset: Asset): Schematic | undefined;
}

/** A schematic laid out: plain data. */
interface Schematic {
  /** What it shows: "Airflow and reheat". */
  title: string;

  /** Size of the grid, in cells. */
  cols: number;
  rows: number;

  /** The tiles placed on it. */
  tiles: PlacedTile[];

  /** The value tags placed in its bands. */
  tags: PlacedTag[];

  /** Links to what feeds it, where each joins it. */
  links: PlacedLink[];
}

/** A tile, where it goes, and what fills it. */
interface PlacedTile {
  /** Name of the tile: "damper". */
  tile: string;

  /** Its top left cell, and its turn: 0, 90, 180, or 270. */
  col: number;
  row: number;
  turn: 0 | 90 | 180 | 270;

  /** The tone it takes while on: "supply", "run", "heat". */
  tone?: SchematicTone;

  /** Whether air or water runs against the way it is drawn. */
  reverse?: boolean;

  /** Text for its `label` layer: a space's name. */
  label?: string;

  /** Icon before its `label` layer: "door" for a room. */
  labelIcon?: string;

  /**
   * The point filling each of its slots, by slot: "main" for a
   * role without one, "sp" for `val-sp`. The main point also
   * sets its state.
   */
  slots: Record<string, string>;
}

/** A value tag, where it goes, and whose value it shows. */
interface PlacedTag {
  /** The cell it is centred in, in a tag band. */
  col: number;
  row: number;

  /** The point whose value it shows. */
  pointId: string;

  /** Its caption, from the layout's tables: "Damper". */
  label: string;
}
```

Laying out one asset takes no time worth saving, so nothing caches it,
and there is no route for it.

Astra has one `TileLayout`, `BlockTileLayout`, named for the block model
it reads: the four layouts, and their tables. It is internal, in
`@astra-obi/shared/internal/tile-layout`. The interface is there so
another could replace it one day, in code, but never from astra.json or
an ext.

An ext can only replace tiles, never remove them, so every tile a layout
places always exists. A test lays out sample assets and draws them with
Astra's tiles, so a layout that places a tile Astra doesn't have fails
`npm test`.

The `Schematic` is the contract between laying out and drawing: the
browser draws whatever one it is given, from any `TileLayout`. Its
shape has no version, as the layout and the drawing always ship
together.

## Showing a schematic

`schematic(cx, asset, opts)`, in core's client, returns the asset's
schematic. It lays the asset out from `cx.proj()`, loads the tiles once,
and draws the schematic inline in the page, so CSS can style it and code
can update it. Then it keeps its values live through `cx.watchVals()`,
as the value list does now. Being core, any app can show one: a VAV's in
a comfort app's popup. An app that has a page for each asset passes
`opts.href`, so the links to what feeds the asset go to their pages.

The links in the drawing are for the mouse only, out of the tab order,
so the asset page lists what feeds the asset, and what it feeds, under
Connections, beside its Points.

| What    | How                                                                                         |
|---------|---------------------------------------------------------------------------------------------|
| A value | its tag: the value and unit, a state's name, "On" or "Off"                                  |
| Change  | the value flashes briefly                                                                   |
| Fault   | the value reads "Fault", in the fault colour, with its error code on hover                  |
| Stale   | while its source cannot be read, its tiles dim, keeping what they show                      |
| Click   | a tile or tag opens a popup, never a link: name, value, status, a chart of today, and links |

The asset page charts the points of its schematic, a sensor beside its
setpoint: each section's slots of one unit together.

### The list

The value list stays, as the schematic's other view, a "List" beside it:
its points, by name, with their values. It is what a screen reader reads,
and it shows in place of the drawing on a screen too narrow for its text,
about 600px. The SVG itself has a label naming the asset, and each tag
takes focus.

## State, colour, and motion

Colour is decided in three places, each owned by someone
different, so any one can change without the others:

| Who        | Decides                        | How                                                     |
|------------|--------------------------------|---------------------------------------------------------|
| The tile   | where colour goes              | the shapes it draws in the `state` swatch               |
| The layout | what kind of colour            | the tone it gives each placed tile, such as "supply"    |
| The theme  | what that colour looks like    | one token for each tone, `--astra-schematic-{tone}`     |

So a designer never picks a hue, the layout never names one, and a
user who wants hot water drawn in red changes one token.

### The rules

1. A tile is on while the point in its main slot is on: true, a
   number above zero, or a named state other than one that means off,
   such as "Off", "Stopped", "Idle", or "Closed". A tile with no main
   point is always off.
2. While a tile is on, its `state` swatch takes its tone's colour.
   While it is off, or if it has no tone, it takes the off colour.
3. A fault on its main point turns its `state` swatch the fault
   colour, whatever its tone.
4. An `alarm` layer shows only while one of the tile's alarms is on,
   always in the alarm colour.
5. A tile whose points can't be read dims and holds still, still
   showing what it last read.
6. Things move only while on: `spin` turns, and `flow` dashes run the
   way the air or water does. `turn` and `fill` follow the main
   value as a percent, on or off. With reduced motion, nothing moves,
   and colour and values still show the state.

Ducts and pipes have no point of their own, so the layout gives them
the point that says whether anything is moving through them: the fan's
status, or else the airflow. A duct then flows while the fan runs.

### Air temperature

Airflow, the moving `flow` dashes, takes the colour of its air's own
temperature, so the air's temperature shows at a glance: blue at 12 °C
and below, neutral at 21 °C, and red at 32 °C and above, blending
between them (`airWarmth`, `AIR_TEMPS`). It is the air's temperature,
not how far it is from a setpoint, so air of one temperature always
looks the same; showing spaces out of bounds is the Comfort app's job.
The colours are tokens: `--astra-schematic-air-cold`, `-air-mild`, and
`-air-hot`.

The layout gives each tile in a duct an "air" slot: the temperature of
the air in it. Air takes its inlet temperature until a part that changes
it, such as a reheat coil, and its discharge temperature from that part
on. With no such part, it is the same air all the way through. Until a
temperature is read, or while it is in fault, the flow keeps its tone's
colour.

State is never shown by colour alone: a tag says "On" or "Off", and a
fault has its icon.

### Tones

A tone names what a tile carries or does, never a colour
(`SCHEMATIC_TONES`). Some start as another's colour, so a theme that
changes "hot" changes "heat" too, unless it sets both.

| Tone        | For                                       | Starts as        |
|-------------|-------------------------------------------|------------------|
| `supply`    | supply air                                | blue             |
| `outside`   | outside air                               | `supply`         |
| `return`    | return air                                | a greyer blue    |
| `exhaust`   | exhaust air                               | `return`         |
| `chilled`   | chilled water                             | blue             |
| `hot`       | hot water                                 | orange           |
| `condenser` | condenser water                           | green            |
| `power`     | electrical power                          | violet           |
| `run`       | a motor running: a fan, pump, compressor  | teal             |
| `heat`      | heating: a reheat coil, a boiler's burner | `hot`            |
| `cool`      | cooling: a cooling coil, a chiller        | `chilled`        |

The layout picks a tile's tone by these rules:

| Tile                             | Tone                                                |
|----------------------------------|-----------------------------------------------------|
| A duct, or a damper in one       | the air it carries: every duct of a VAV is `supply` |
| A pipe                           | the water it carries: `chilled`, `hot`, `condenser` |
| A bus                            | `power`                                             |
| A fan, pump, or compressor       | `run`                                               |
| A boiler, chiller, or cooler     | the water it makes: `hot`, `chilled`, `condenser`   |
| An exchanger, or water heater    | the water it makes: `hot`, `condenser`              |
| A coil                           | `heat` or `cool`, by the type of its valve's point  |
| A board's device, lamp, or gauge | `run`                                               |
| A board's wire, or a reading     | none                                                |
| An overlay: a probe, space       | none                                                |

### Marks

Code only marks each tile, and CSS (`schematic.css`) does the rest:

| Mark           | What                                                        |
|----------------|-------------------------------------------------------------|
| `data-tile`    | the tile's name                                             |
| `data-state`   | "on", "off", or "fault"                                     |
| `data-tone`    | its tone, if it has one                                     |
| `data-turn`    | its turn, if not 0                                          |
| `data-reverse` | set if air or water runs against the way it is drawn        |
| `data-alarm`   | set while one of its alarms is on                           |
| `data-stale`   | set while its points can't be read                          |
| `data-point`   | the point behind its state; on a role layer, behind that    |
| `--pct`        | its main value as a fraction from 0 to 1, for turn and fill |

The other colours are tokens too: the five swatches tiles are drawn in
(`--astra-schematic-line` and so on), and `off`, `alarm`, and `fault`.
They live in core's `tokens.css` beside the chart colours. A theme,
once Astra has them, overrides them, and an ext's tiles are coloured
by them as Astra's are.

## Customizing

Schematics are the first ext point. An ext, unlike an app, plugs into a
point core leaves open, and never has a tab of its own. An ext of
schematics is a set of tiles: SVG, with no code. It replaces some or all
of Astra's: an ext's `fan.svg`, and every fan is drawn by it.

An ext is a folder, named by its path, relative to astra.json:

```json
{
  "exts": ["./exts/acme-tiles"]
}
```

```
exts/acme-tiles/
  ext.json
  tiles/
    fan.svg
    damper.svg
```

```json
{
  "id": "acme-tiles",
  "name": "Acme tiles",
  "version": "1.0.0",
  "astra": "^1.0",
  "tiles": "./tiles"
}
```

| Field     | What                                                  |
|-----------|-------------------------------------------------------|
| `id`      | the ext's id, unique among those loaded: "acme-tiles" |
| `name`    | what it is, for the startup log: "Acme tiles"         |
| `version` | its version                                           |
| `astra`   | the versions of Astra it works with, as an npm range  |
| `tiles`   | its folder of tiles, relative to ext.json             |

Exts load once, at startup: a change needs a restart. Astra loads its own
tiles, built as the icons are; then each ext's, in the order astra.json
lists them, each cleaned and checked as `npm run schematics` does
Astra's, so an integrator's tiles are as safe as Astra's own. Each
replaces Astra's tile of its name.

Astra's tile of a name is the contract for that name: an ext's must fit
the same cells, with the same ports and roles, so the layout never
knows who drew a tile. Astra does not start if:

- an ext's tile has a name no tile of Astra's has, as nothing would draw
  it
- an ext's tile does not fit Astra's of its name
- two exts replace one tile
- an ext's `astra` range does not hold Astra's version

The startup log lists each tile an ext replaces.

The browser gets the tiles as one file,
`/static/schematics/tiles-{hash}.json`: every tile, Astra's or an ext's,
as one set. It never knows which drew a tile. The hash is of the set, so
the file is cached for good, and a change, at a restart, is a new file.

Later, perhaps: an ext named by its npm package, `"@acme/astra-tiles"`,
for a set of tiles shared by many sites.

## Code

| Where              | What                                                                                          |
|--------------------|-----------------------------------------------------------------------------------------------|
| `core/shared`      | `TileLayout`, `BlockTileLayout`, its tables, `pickPoint`; `Schematic`; `drawSchematic`        |
| `core/server`      | serves the tiles, Astra's and any ext's, as one file                                          |
| `core/client`      | `schematic(cx, asset, opts)`, which keeps a drawn schematic live; `schematic.css`; the tokens |
| `core/schematics/` | Astra's tiles, the grid template, a style guide README                                        |
| `tools/schematics` | cleans, checks, builds, previews; shares the XML parser of `tools/icons`                      |
| `apps/app-equip`   | shows `schematic()` on the asset page                                                         |

Laying out and drawing are plain functions in shared code, so both are
tested in Node, without a browser.

## Order

1. The grid, the tile format, the build and checks, the preview, the
   `TileLayout` and `Schematic`, and the air layout, for a VAV: all that
   the layouts share.
2. The AHU: the return lane, the mixing box, probes.
3. The board: cheap, and every type without another layout gets it.
4. The water layout: banks, headers, a plant from what feeds what, tried
   on Lumon's and STM's. One loop is built; a chiller's two loops wait
   for a project with one.
5. One-line, later: few projects have the data yet.
6. Exts of tiles, once exts are built.

## Open questions

1. Who draws the tiles: Claude by hand, as SVG, to start, or a designer
   from the grid template?
2. Heat: Astra keeps warm colours for status. Is a coil tinted warm for
   heat read as a warning? If so, heat takes another colour, such as rose.
3. The list: only the schematic's points, or every point of the asset,
   for a technician?
