---
title: Configure
description: Set where Astra listens and which exts it loads.
---

`astra.json`, in the folder you run Astra from, sets where Astra listens and
which exts to load:

```json title="astra.json"
{
  "host": "127.0.0.1",
  "port": 8080,
  "exts": ["hello"]
}
```

Secrets go in `.env`, never in `astra.json`. Restart Astra after a change.

## host

The address to listen on: `127.0.0.1` for this machine only, `0.0.0.0` to
reach Astra from other machines. Defaults to `127.0.0.1`.

## port

The port to listen on for HTTP. Defaults to `8080`.

## exts

The ids of the exts to load, in order. Defaults to none.
