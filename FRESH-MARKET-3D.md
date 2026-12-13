# Fresh Market 3D — a walkable Persian bazaar layout for Selldone

A custom Selldone **Layout** built on the official [`selldone/storefront`](https://github.com/selldone/storefront).
The shop home becomes a real-time 3D open-air bazaar: every top-level category is a market stall, every
product is a crate piled with procedurally modelled produce. Shoppers walk around, inspect a product on a
studio turntable and add it to the real Selldone basket. Checkout, account, product pages, blog and all other
routes stay the standard storefront.

The produce, stalls and architecture are procedural (Three.js). For realism the market also streams real
assets, all free for commercial use. The procedural fallbacks keep it working if any asset fails:

- **People** — realistic rigged humans and motion capture from Microsoft Rocketbox (MIT): vendors,
  shoppers, families and chatting locals. Foot placement, contact shadows, footsteps and bag motion
  follow the gait. Shoppers browse crates, take turns talking to vendors and step aside at the counter.
- **Historical figures** — Omar Khayyam (seated on the pool rim), Avicenna (by the herbs) and Rhazes
  (by the fruit) in period costume (robe, cloak, turban) generated on top of their skeletons. Click one:
  he turns to you and recites (verse card, read aloud when the browser has a Persian or English voice).
  Data and verses: `components/market3d/data/figures.ts`.
- **The pool** (`engine/market/fountain.ts`) — planar-mirror water (half-resolution reflection, once
  per frame; off on low quality) with Fresnel, ripple layers, sun glints, analytic ring waves and foam
  where the streams land; ~3,600 droplets on ballistic arcs over glassy cores; procedural caustics on
  the tile; goldfish; geraniums in scanned clay pots; a wet line on the marble and damp stone around it.
- **Catalog** — every product of every category is loaded from the shop (paged); a big category spreads
  over neighbouring stalls under the same sign. The inspection panel shows everything the shop has
  (description, gallery, specs, pros/cons, brand, warranty, SKU, rating, stock, variants).
- **Photo-scanned produce & props** — Poly Haven (CC0) scans for apple, lemon, lime, kiwi, pomegranate,
  avocado, onion, ginger and sweet potato (≈700-triangle pile LOD with seams locked, full scan on the
  turntable; `engine/produce/scans.ts`), plus copper pots, brass trays, wicker baskets, clay pots and
  brass vases around the stalls. Other kinds stay procedural.
- **Materials & sky** — photo-scanned PBR sets and an HDR afternoon sky from Poly Haven (CC0):
  herringbone brick paving, tan brick facades with real tile relief, straw-mud plaster, weathered
  planks, marble pool rim; card-based cypress trees with wind sway.

Asset weight: people ≈ 9 MB (19 avatars, 28 clips), materials + sky ≈ 2.9 MB, loaded after the
bazaar appears (low quality loads a smaller cast).

## Run it locally

```bash
npm run serve        # http://localhost:8080  (shop from .env → VITE_APP_SAMPLE_SHOP_NAME)
```

Dev-only helpers: `?market-demo` shows every 3D model with a demo catalog, `?market-nointro` skips the drone intro.

## Exploring and shopping

- Drag to look around. Click or tap the paving to walk around the pool and planters, or use WASD,
  the arrow keys or the touch joystick. The browser's reduced-motion preference skips camera journeys.
- Pick a stall sign or a category along the bottom. Select a crate or a product in the strip to inspect it.
  Drag the model, zoom with a wheel or pinch, or choose a shop photo. Tap the photo to return to 3D.
- Quantity controls use product and variant limits. Weight products with fractional ordering enabled
  accept up to three decimal places. The full product page handles custom options and subscriptions.
- Press Escape to return from a photo, close a panel or leave a stall. Sound starts after interaction.

Run `npx vitest run components/market3d` for the walking routes and simulated basket responses.

## What is where

| Area | Path |
|---|---|
| Page (HUD, loader, inspection, basket drawer wiring) | `pages/market/StorefrontPageMarket3D.vue` |
| Product panel / basket drawer / joystick | `components/market3d/MarketProductPanel.vue`, `MarketCart.vue`, `MarketJoystick.vue` |
| Catalog loader (categories → stalls, Storefront SDK only) | `components/market3d/data/marketCatalog.ts` |
| Engine: renderer, post (GTAO, bloom), walk controls, picking, dynamic resolution | `components/market3d/engine/MarketEngine.ts` |
| Studio turntable for inspected products | `components/market3d/engine/Showcase.ts` |
| ~50 procedural fruit / vegetable / herb models | `components/market3d/engine/produce/{fruits,veggies,parts}.ts` |
| Product → model matching (English + Persian keywords, `3d:kind-variant` tag override) | `components/market3d/engine/produce/catalog.ts` |
| Stalls, crates, textile motion, brasswork and signs | `components/market3d/engine/market/{stall,crate,stallCloth,stallBrass,stallSigns}.ts` |
| Paths around the pool, planters and people | `components/market3d/engine/market/walkway.ts` |
| Sky, sun, plaza, festoon lights | `components/market3d/engine/market/environment.ts` |
| Arcades, orsi windows, tiles, windcatchers, pool, cypresses, carpets and lanterns | `components/market3d/engine/market/{persian,gallery}.ts` |
| Rigged people, expressions, period costume, shopping bags and shadows | `components/market3d/engine/people/{library,person,expression,costume,groceryBag,contactShadows}.ts` |
| Crowd behaviour (paths, avoidance, browsing, conversations, historical figures) | `components/market3d/engine/people/crowd.ts` |
| Procedural fallback people | `components/market3d/engine/people/characters.ts` |
| Historical figures and their verses | `components/market3d/data/figures.ts` |
| Photo materials + HDR sky loader | `components/market3d/engine/market/realism.ts` |
| Cypress trees | `components/market3d/engine/market/cypress.ts` |
| Converted assets (+ licences/credits) | `components/market3d/assets/{people,env}/` |
| Avatar / animation converter | `catalog/people-pipeline/` |
| Soundscape (fountain, murmur, santur in Shur) | `components/market3d/engine/audio/ambience.ts` |
| Real product & category photos (real photographs → cutout → shared cream studio backdrop; credits) | `catalog/real-photos/` |
| Legacy photo studio (renders catalog photos from the 3D models) | `catalog/studio/` |
| Fresh Bazaar catalog plan (7 categories, 53 products, EN + FA) | `catalog/catalog-plan.json` |

Routing: `/` renders the market for shop / landing homes (blog, community, map homes are unchanged),
`/shop` is the classic listing, a landing home stays reachable at `/home`.

## Products that are not produce

Unknown products are shown as a package printed with the product photo. To force a model, add a product
tag such as `3d:apple-green`, `3d:herbs-mint` or `3d:pumpkin`.

## Deploy as a Selldone Layout

For this repository, `layout.identity.json` pins `fresh-market-3d-storefront` to Layout 35.
Choose a new `manifest.json` version before building. A fork for a different shop should have its
own package identity. The build emits `dist/app/shop.js`, `dist/app/shop.css` and relative chunks.

```bash
npm run layout:release  # production build, post-build checks and validated dist.zip
# Review, commit and push the matching source before the interactive upload.
npm run layout:deploy  # default safe-json mode with the installed selldone-cli 1.0.16
```

The upload endpoint expects the manifest as a JSON string. Verify the release in the developer
panel, then check **Settings → Domain/Home** in the shop. A custom domain can pin a version
independently of the store default. For `bazaar.bigmart.me`, open the layout on that domain's
row, select the intended version and choose **Save domain layout**. Check the release URLs
served by the shop against the local JavaScript, CSS and a lazy chunk. A pinned release can be
live on the shop while the developer panel still labels it beta.
