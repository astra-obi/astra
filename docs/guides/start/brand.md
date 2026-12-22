---
title: Brand
description: Put your own name, logo, and icon on Astra.
---

Astra can carry your name and artwork in place of its own: your name in
each browser tab, your logo at the top of the apps bar and on the sign-in
page, and your icon in the tab. Add a `brand` to `astra.json`, and put the
images next to it:

```
astra/
  astra.json
  brand/
    logo-light.svg
    logo-dark.svg
    mark.svg
```

```json title="astra.json"
{
  "apps": ["comfort", "equip", "energy", "findings", "trends"],
  "brand": {
    "name": "Kestrel",
    "logo": {
      "light": "brand/logo-light.svg",
      "dark": "brand/logo-dark.svg"
    },
    "mark": "brand/mark.svg"
  }
}
```

Restart Astra after a change. It checks the brand as it starts, and stops
with a message naming the setting if a file is missing or is not an image.

## name

Your name, in each page's title, such as "Comfort - Kestrel", and as the
logo's text for screen readers. Required.

## logo and mark

The logo sits at the top of the apps bar, 28px tall and at most about
160px wide. When the bar is collapsed to its icons, the mark takes its
place: a square version, such as the logo's symbol without its name, also
28px tall. Set both, or neither.

## signin

The logo on the sign-in page, 32px tall, if it should differ from `logo`:
a full-color version, say, where the apps bar has a quieter one. Optional;
`logo` if not set.

## favicon

The icon in the browser tab. Optional; the light `mark` if not set.

## Light and dark

Each image is one path, used for both color schemes, or one for each:

```json
"logo": { "light": "brand/logo-light.svg", "dark": "brand/logo-dark.svg" }
```

Give a dark version when the light one would not stand out on a dark
background: dark lettering, say.

## Images

Paths are from the folder `astra.json` is in. Images may be SVG, PNG,
WebP, JPEG, or ICO. SVG is best: it stays sharp at every size and on every
screen. Give PNGs at least twice the size they show at, and a transparent
background.

Anything the brand leaves out is Astra's own, so a brand with just a `name`
keeps Astra's artwork. Colors are not part of a brand.
