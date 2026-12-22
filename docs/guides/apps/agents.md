---
title: Build with an AI agent
description: Have an AI coding agent build an app from these guides.
---

An AI coding agent can build an app for Astra from a sentence saying what
it should show. It learns how from these guides, and from Astra's own apps,
which are whole apps in its source.

## Start it in your copy

Start the agent in your copy of Astra, the folder
{@link guides/start/install} cloned. Its `AGENTS.md` tells the agent where
the guides and the built-in apps are, where a new app goes, and how to
check it, and most agents read it as they start. Then say what the app
should show:

```text
Create an app that shows which equipment ran outside business hours
last week.
```

Say what the app is for, and leave how to the agent: which points to read,
whether it needs a server side, and how the page looks. A few to try:

- Which rooms were too warm or too cold this week, worst first
- Each floor's CO₂, room by room, now and over the last day
- Equipment that heated and cooled at the same time
- Meters that stopped reporting, and since when

## Check its work

An app runs inside Astra, with your API key, so read what the agent wrote
before you turn it on, as you would any code. Then:

1. Run `npm test`: it checks the app's types, and runs its tests.
2. Restart Astra, and open the app with a real project.
3. Tell the agent what's wrong, or what to change, as you would anyone.

An agent's first try is a start, not a finished app. It can't see your
building's data until you run it, so it may guess wrong about which points
your equipment has; showing it a page, or what a point is called, helps.
