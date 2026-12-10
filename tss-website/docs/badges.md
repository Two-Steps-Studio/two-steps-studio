# Badges "Made by / Powered by Two Steps Studio"

For our other products and sites. The files live on the main site, so every
product shows the same, current version:

| Badge | Light background | Dark background |
| --- | --- | --- |
| Made by | `https://twostepsstudio.gg/badges/made-by-light.svg` | `https://twostepsstudio.gg/badges/made-by-dark.svg` |
| Powered by | `https://twostepsstudio.gg/badges/powered-by-light.svg` | `https://twostepsstudio.gg/badges/powered-by-dark.svg` |

**Made by** - we made the whole product (a game, Guidon, ZEANO).
**Powered by** - the product runs on something of ours (our engine, API, Guidon
under the hood), but its face is someone else's or a client's.

## Paste it in

Follows the visitor's light/dark setting:

```html
<a href="https://twostepsstudio.gg" target="_blank" rel="noopener" aria-label="Made by Two Steps Studio">
  <picture>
    <source srcset="https://twostepsstudio.gg/badges/made-by-dark.svg" media="(prefers-color-scheme: dark)">
    <img src="https://twostepsstudio.gg/badges/made-by-light.svg" alt="Made by Two Steps Studio" width="191" height="44">
  </picture>
</a>
```

For Powered by, swap `made-by` for `powered-by` (same size).
Inside a GitHub README: `[![Made by Two Steps Studio](https://twostepsstudio.gg/badges/made-by-light.svg)](https://twostepsstudio.gg)`.

## Rules

- Do not recolour, stretch or redraw it. Scale it as a whole; no smaller than 32 px high.
- Keep at least 8 px of space around it.
- Usually in the footer or on the "About" screen, once per page.

## Changing the badge

Edit `scripts/brand/build-badges.py` (colours, labels, sizes) and run it - see the top of the file.
The text is turned into paths, so the badges look the same without the Metropolis font.
