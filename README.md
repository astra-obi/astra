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

You need Node 24 or later and a [Novant](https://novant.io) API key:

```sh
git clone https://github.com/astra-obi/astra.git
cd astra
npm install
cp .env.example .env      # then set NOVANT_API_KEY in .env
npm run astra user add    # add the first admin
npm run astra start
```

Then open http://127.0.0.1:8080.

`astra.json` sets where Astra listens and which apps to load. Adjust it
as needed:

```json
{
  "host": "127.0.0.1",
  "port": 8080,
  "apps": ["comfort", "equip", "energy", "findings", "trends"]
}
```

Set `host` to `0.0.0.0` to reach Astra from other machines. Add a
`brand` to show your own name and logos (see
[docs/guides/start/brand.md](docs/guides/start/brand.md)). Secrets go in
`.env`, never in `astra.json`.

## Commands

```sh
# run the server
npm run astra start

# user management
npm run astra user list                 # list users
npm run astra user add                  # add a user
npm run astra user delete {username}    # delete a user
npm run astra user password {username}  # set a new password

# show all commands
npm run astra help                      
```

## Develop

```sh
npm test
```

## License

MIT: see [LICENSE](LICENSE).
