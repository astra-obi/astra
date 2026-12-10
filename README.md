<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="core/client/brand/astra-logo-dark.png">
    <img src="core/client/brand/astra-logo-light.png" alt="Astra" width="240">
  </picture>
</p>

Astra Open Building Interface (OBI): an open source application for building
operations, and a framework to build your own. Ready to run, yours to brand,
and built to extend.

> Astra is in early development, so expect things to change quickly.

## Run it

You need Node 24 or later and a Novant API key. From a clone of this repo:

```sh
npm install
cp .env.example .env      # then set NOVANT_API_KEY in .env
npm run astra user add    # add the first admin
npm run dev
```

Then open http://127.0.0.1:8080.

`astra.json` sets the host, the port, and which exts to load. Secrets go in
`.env`, never in `astra.json`.

## License

MIT: see [LICENSE](LICENSE).
