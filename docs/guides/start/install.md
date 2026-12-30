---
title: Install
description: Install Astra and run it for the first time.
---

You need Node 24 or later and a [Novant](https://novant.io) API key.

## Get Astra

```sh
git clone https://github.com/astra-obi/astra.git
cd astra
npm install
```

## Add your API key

Copy `.env.example` to `.env` and set your key:

```sh title=".env"
NOVANT_API_KEY=ak_xxx
```

:::caution
Never commit `.env`: it holds your private API key.
:::

## More than one project

An API key reads one project. To serve more, add a key for each, named
`NOVANT_API_KEY_` and a name of your own:

```sh title=".env"
NOVANT_API_KEY=ak_xxx
NOVANT_API_KEY_HQ=ak_yyy
NOVANT_API_KEY_WAREHOUSE=ak_zzz
```

The name is only a label for you, in capital letters, digits, and
underscores; `NOVANT_API_KEY` on its own is optional. Astra opens the first
project in `.env` that it can read, and the project menu, at the top of
each page, moves between them. If two keys read the same project, Astra
uses the first, and warns of the second in its log. Restart Astra after a
change to `.env`.

## Add a user and start

```sh
npm run astra user add
npm run astra start
```

Then open http://127.0.0.1:8080 and sign in. To add more users, see
{@link guides/start/users}.
