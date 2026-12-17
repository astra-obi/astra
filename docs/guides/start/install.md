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

## Add a user and start

```sh
npm run astra user add
npm run astra start
```

Then open http://127.0.0.1:8080 and sign in.
