---
title: Configure
description: Set where Astra listens and which apps it loads.
---

`astra.json`, in the folder you run Astra from, sets where Astra listens and
which apps to load:

```json title="astra.json"
{
  "host": "127.0.0.1",
  "port": 8080,
  "apps": ["comfort", "equip", "energy", "findings", "trends"]
}
```

Secrets go in `.env`, never in `astra.json`. Restart Astra after a change.

## host

The address to listen on: `127.0.0.1` for this machine only, `0.0.0.0` to
reach Astra from other machines. Defaults to `127.0.0.1`.

## port

The port to listen on for HTTP. Defaults to `8080`.

## apps

The ids of the apps to load, in the order they appear in the apps bar.
Defaults to none. Astra comes with these:

| Id         | App                         |
| ---------- | --------------------------- |
| `comfort`  | {@link guides/use/comfort}  |
| `equip`    | {@link guides/use/equip}    |
| `energy`   | {@link guides/use/energy}   |
| `findings` | {@link guides/use/findings} |
| `trends`   | {@link guides/use/trends}   |

## brand

Your name and artwork, in place of Astra's own; the Brand guide has the
details. Defaults to none, for Astra's own.
