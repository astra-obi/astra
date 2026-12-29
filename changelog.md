# Changelog

## Version 0.3.0 (working)
* Show temperatures in the unit used where the project is, °F or °C,
  whichever they were published in
* Group equipment by the systems set up in Novant, such as Hot Water, in
  place of ones worked out from what feeds what
* Group the Trends sidebar the same way
* Draw heat exchangers and water heaters in schematics
* Add systems to the project model: `proj.systems()`, `systemParts()`, and
  `systemSchematic()`

## Version 0.2.0 (22-Dec-2026)
* Add the Equipment app: equipment by system, with live values and trends
* Add the Comfort app: how comfortable each room is, and a building's score
* Add the Energy app: meters, their submeters, and what they used
* Add the Findings app: each month's findings, ranked by what they cost
* Add the Trends app: chart the history of any points
* Add support for more than one project: a `NOVANT_API_KEY_{NAME}` for
  each, and a project menu to move between them
* Add `brand` to `astra.json`, for your own name, logo, and icon
* New look: an apps rail with full-color app icons, the Inter typeface,
  and light and dark modes
* Add client APIs for apps: `App.sidebar()`, `Tree`, `Chart`, `icon()`,
  `cx.watchVals()`, `cx.trends()`, and `cx.findings()`
* Add `vals()` and `trends()` to `AppServerContext`
* Add guides to building apps, an API reference, and `AGENTS.md` for AI
  coding agents
* **Breaking:** remove the Hello sample app

## Version 0.1.0 (17-Dec-2026)
* Initial release
