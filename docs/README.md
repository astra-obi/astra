# Astra docs

Source for the Guides section of the Astra website. The API Reference is
not here: astradoc generates it from doc comments in the code (`npm run
doc`). The website loads this folder as Markdown; there is no build here.

The specs in `../spec/` are design notes; these docs say what ships. When
they differ, the docs win and the spec is updated.

## Layout

```
docs/
  guides/
    sidebar.json      order and groups of the sidebar
    index.md          /docs/guides/
    start/
      install.md      /docs/guides/start/install/
```

- The file path is the URL: `guides/start/install.md` is served at
  `/docs/guides/start/install/`.
- One folder per sidebar group, one level deep.
- Images go in an `img/` folder beside the pages that use them.
- A file whose name starts with `_` is a draft: it is not published.

## Sidebar

`guides/sidebar.json` lists every page, in order, by path without `.md`. A
string is a page; an object is a group with a label:

```json
[
  {
    "label": "Getting started",
    "items": ["index", "start/install"]
  }
]
```

Every page must be listed, and every entry must name a page.

## Pages

Plain Markdown (`.md`), no MDX. Frontmatter is `title` and `description`
only:

```md
---
title: Install
description: Install Astra and run it for the first time.
---
```

- `title` is the page's heading: the body starts at `##`.
- `description` is one sentence, used for search and link previews.
- Headings are sentence case: "Add a user", not "Add A User".
- File names are lowercase kebab-case: `ext-json.md`.
- Prose wraps at 78 columns. Code blocks and tables are exempt.
- Tables are padded so their columns line up as plain text.
- Code blocks name their language, and the file when they show one:
  ` ```json title="astra.json" `.

## Callouts

Callouts use Starlight's asides, sparingly: at most one per section, and
only for what a reader would regret missing.

```md
:::caution
Never commit `.env`: it holds your API key.
:::
```

| Kind      | For                                        |
| --------- | ------------------------------------------ |
| `note`    | Context worth knowing, not acted on        |
| `tip`     | A better or quicker way                    |
| `caution` | A mistake that's easy to make              |
| `danger`  | What can't be undone, like lost data       |

Not `>` quotes: those are only for quoting.

## Links

Link with `{@link}`, to guides and to the API Reference alike:

| Link                                     | To                               |
| ---------------------------------------- | -------------------------------- |
| `{@link guides/start/install}`           | A guide, titled by its `title`   |
| `{@link guides/start/install \| Setup}`  | A guide, with its own text       |
| `{@link guides/start/configure#host}`    | A heading on a guide             |
| `{@link Proj}`                           | An API type                      |
| `{@link shared/Proj.version}`            | A member, by package             |

Doc comments in the code can link to guides the same way. Use plain
Markdown links only for other sites.

## Terms

Write what users see in the UI; code names go in `backticks`:

- Equipment, not asset (`asset` in code).
- Project, not site (`proj` in code).
- Ext: "extension" the first time on a page, "ext" after. Not plugin,
  module, or add-on.
