<h1 align="center">Old Bazaar 3D</h1>

<p align="center">
  <b>Walk through a Persian courtyard market and shop from the stalls.</b><br>
  A custom Selldone Layout built on the official <a href="https://github.com/selldone/storefront">selldone/storefront</a>.
</p>

<p align="center">
  <a href="https://bazaar.bigmart.me"><img src="https://img.shields.io/badge/live%20shop-bazaar.bigmart.me-1a8f9a?style=flat-square" alt="Live shop"></a>
  <a href="https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki"><img src="https://img.shields.io/badge/docs-wiki-C9A96E?style=flat-square" alt="Wiki"></a>
  <a href="https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Install-with-AI"><img src="https://img.shields.io/badge/set%20up-with%20AI-f39f37?style=flat-square" alt="Set up with AI"></a>
  <img src="https://img.shields.io/badge/Selldone-Layout-2B2F7A?style=flat-square" alt="Selldone Layout">
  <img src="https://img.shields.io/badge/Vue-3-1fc8a9?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3">
  <img src="https://img.shields.io/badge/three.js-r186-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="three.js">
  <br>
  <img src="https://img.shields.io/badge/built%20with-Claude%20Code-D97757?style=flat-square&logo=anthropic&logoColor=white" alt="Built with Claude Code">
  <img src="https://img.shields.io/badge/built%20with-Codex-111111?style=flat-square&logo=openai&logoColor=white" alt="Built with Codex">
  <img src="https://img.shields.io/badge/status-ongoing%20experiment-8a2a22?style=flat-square" alt="Ongoing experiment">
</p>

<p align="center">
  <a href="https://bazaar.bigmart.me"><b>Walk into the live bazaar</b></a> ·
  <a href="https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/The-AI-Experiment">The AI experiment</a> ·
  <a href="https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Install-with-AI">Set it up with AI</a> ·
  <a href="https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Manual-Setup">Manual setup</a> ·
  <a href="https://github.com/selldone-custom-layouts">All Selldone custom layouts</a>
</p>

<p align="center">
  <img src="docs/screenshots/hero.jpg" alt="An earlier in-browser bazaar render on the left and a photorealistic concept for the same view on the right" width="100%">
  <br><em>Left — an earlier milestone rendered in the browser. Right — an AI-generated image of the same view, our visual goal.</em>
</p>

[Fresh Bazaar](https://bazaar.bigmart.me/) is the live Selldone shop behind this experiment. On 13 December 2026 the shop switched to [Layout 1.1.0](https://github.com/selldone-custom-layouts/official-fresh-bazaar/commit/f22418b103af51fe5099c1a1fe001c01caa4e188). Try walking to **Orchard Fruits**, picking a **Red Apple** and switching between the 3D scan and the shop's photos.

## Walk through the market

Tap a clear spot on the paving to walk there. The route curves around the pool and planters and takes nearby people into account. To reach a particular merchant, choose a sign or a category in the strip along the bottom.

| Action | Controls |
| --- | --- |
| Look around | Drag across the scene. Turn with **Q / E** or **← / →**. |
| Walk | Use **W / S** or **↑ / ↓** to move forward or back, **A / D** to sidestep, or the touch joystick. Hold **Shift** to move faster. |
| Inspect an item | Choose a crate or its entry in the product strip. The strip stays available when someone walks in front of the counter. |
| See the details | Drag the 3D model to rotate it. Zoom with the wheel or a pinch. When a photo gallery is available, choose a photo and tap it again to return to 3D. |
| Go back | **Esc** dismisses the active photo, panel or verse card. At a stall, press **Esc** or select the stall name at the top to return to the courtyard. |
| Browse the classic shop | Select the shop name or open `/shop`. This is also the fallback when WebGL is unavailable. |

The controls support Persian and English, including right-to-left layouts. Keyboard users can move through the category and product buttons with **Tab**. The browser's reduced-motion setting skips camera journeys and disables automatic product rotation.

## From crate to basket

The storefront loads the shop's catalogue through the Selldone Storefront SDK. Top-level categories become stalls. Large categories can span adjacent counters. Each crate links to a product, with its price, unit and availability drawn from the shop.

1. Choose an available variant and quantity. The controls respect stock and order limits. For products sold by fractional weight, you can type up to three decimal places. Kilogram and pound buttons adjust by a quarter unit.
2. Add the item or update its existing basket line. The confirmation appears when the returned basket matches the product, variant and quantity. A second click while the request is pending does not submit another change.
3. Review quantities and variants in the basket drawer. Checkout opens the standard Selldone basket page. Products that need additional choices, including services, subscriptions and vendor offers, open the full product page.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/stall.jpg" alt="Earlier stall with wooden crates and chalkboard prices"></td>
<td width="50%"><img src="docs/screenshots/ui-product.jpg" alt="Earlier product inspection panel beside the 3D model"></td>
</tr>
</table>
<p align="center"><em>Earlier milestone — the stall and product inspection view before the new signs and product strip.</em></p>

## Inside the courtyard

**People.** A parent slows down when a child falls behind. Shoppers look over nearby crates, ask the merchant a question, then follow the reply back to the produce. As you approach a stall, customers make room at the counter. Motion capture drives the gait. Foot placement and contact shadows follow the paving, and the loaded canvas bags swing with each stride. Blinks, glances and small facial movements accompany the conversations.

**The stalls.** Striped cloth and scalloped awnings move in the breeze. Look for enamel merchant signs, a hanging two-pan balance and chased copper plates. The wooden crates hold varied piles of fruit, with smaller produce in punnets. Photo scans supply apples, lemons, limes, kiwis, pomegranates, avocados, onions, ginger and sweet potatoes. Other produce uses procedural models. Unmatched items use a package with the product photo.

**Architecture and light.** Recessed *orsi* windows catch the light behind wooden balustrades. A tiled *pishtaq* frames the gate, with a tiered *muqarnas* half-dome above the doors. Warm afternoon light crosses the herringbone brickwork and the octagonal pool. Look below the fountain for goldfish and shifting patterns of light on turquoise tiles.

**Sound and poetry.** Sound starts after you interact with the market. Turn beside the fountain to hear the water move across the stereo field. Footsteps follow the distance you walk, with a crowd murmur near the stalls and a santur melody in Shur. Select Khayyam seated at the pool, Avicenna by the herbs or Rhazes by the fruit to open a bilingual verse or saying. Where the browser has a suitable voice, the surrounding sound softens during narration.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/gate.jpg" alt="Tiled bazaar gate and shop name above the entrance"></td>
<td width="50%"><img src="docs/screenshots/pool.jpg" alt="Octagonal courtyard pool with a fountain and geraniums"></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/khayyam.jpg" alt="Earlier depiction of Khayyam standing in a felt hat"></td>
<td width="50%"><img src="docs/screenshots/avicenna.jpg" alt="Avicenna in green termeh beside the herbs stall"></td>
</tr>
</table>
<p align="center">
  <img src="docs/screenshots/ui-verse.jpg" alt="Bilingual quatrain on an earlier verse card" width="420">
  <br><em>Earlier milestone — the gate, pool, scholars and verse card. In this source Khayyam sits on the rim in a wrapped turban.</em>
</p>

## The AI experiment

How close can a browser-rendered market come to the image on the right while someone is walking through it and shopping? Each round with Claude Code and Codex explores part of that question. Earlier rounds built the courtyard, live shopping, characters, historical costumes and water. This round follows the interactions between them, from a shopper stepping aside to the sound of a foot landing on brick.

Rendering quality adapts to the device. Lower settings use a smaller cast and skip the pool's mirror pass. For the comparison method and project history, see [The AI experiment](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/The-AI-Experiment).

## Use it on your shop

| Wiki page | What it covers |
| --- | --- |
| [Install with AI](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Install-with-AI) | A prompt to paste into Claude Code or Codex, and the few steps only you do (CLI sign-in, 2FA) |
| [Manual Setup](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Manual-Setup) | Fork, install, `.env`, dev server, the manifest |
| [Shop Requirements](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Shop-Requirements) | What your categories and products need to make a good bazaar |
| [Build and Upload](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Build-and-Upload) | Releasing a version with the Selldone CLI |
| [Go Live](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Go-Live) | A domain on Cloudflare, attaching the version, verification |
| [Customize](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Customize) | Where each part of the bazaar lives in the code |
| [The AI experiment](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/The-AI-Experiment) | Why this project exists, and how each model round is run |
| [Troubleshooting](https://github.com/selldone-custom-layouts/official-fresh-bazaar/wiki/Troubleshooting) | Performance, a blank page, an old version showing |

## Run locally

Use Git with submodule support, Node.js 22.12 or newer and npm. Clone the pinned Selldone modules along with the project.

```bash
git clone --recurse-submodules https://github.com/selldone-custom-layouts/official-fresh-bazaar.git
cd official-fresh-bazaar
npm ci --force
npm run serve
```

Open [localhost:8080](http://localhost:8080/). The development shop comes from `VITE_APP_SAMPLE_SHOP_NAME` in `.env`. Use a test shop for basket changes. Vite exposes `VITE_*` values to the browser, so keep credentials out of these settings.

- [Skip the opening camera flight](http://localhost:8080/?market-nointro) to start in the courtyard.
- [Open the development model gallery](http://localhost:8080/?market-demo&market-nointro) to check produce models against the demo catalogue.
- [Open the classic catalogue](http://localhost:8080/shop) to compare the same shop's product details and prices.

## Check the changes

```bash
npx vitest run components/market3d
```

The [walking tests](components/market3d/engine/market/walkway.test.ts) sample paths around the pool, planters and people. The [product panel tests](components/market3d/MarketProductPanel.test.ts) simulate basket replies, including stock changes, duplicate clicks, variant selection and fractional quantities.

For a browser check, visit a stall on desktop and a narrow touch screen. Open an item with a gallery from a crate and from the strip, switch between the photo and model, then check a basket update in the test shop. Repeat in Persian with reduced motion enabled.

## Where things are

The market uses the existing Vue 3 router, store and Selldone SDKs. It replaces the home view for shop and landing homes. A configured landing page remains available at `/home`. Account, orders, checkout and payment use the standard Storefront routes.

| Area | Source |
| --- | --- |
| Market page, navigation strip, verse cards and loading states | [StorefrontPageMarket3D.vue](pages/market/StorefrontPageMarket3D.vue) |
| Product inspection, quantity rules and basket | [MarketProductPanel.vue](components/market3d/MarketProductPanel.vue), [quantity.ts](components/market3d/data/quantity.ts), [MarketCart.vue](components/market3d/MarketCart.vue) |
| Catalogue loading and product matching | [marketCatalog.ts](components/market3d/data/marketCatalog.ts), [produce/catalog.ts](components/market3d/engine/produce/catalog.ts) |
| Rendering, navigation and product rotation | [MarketEngine.ts](components/market3d/engine/MarketEngine.ts), [walkway.ts](components/market3d/engine/market/walkway.ts), [Showcase.ts](components/market3d/engine/Showcase.ts) |
| Architecture, courtyard, stalls and crates | [market/](components/market3d/engine/market/) |
| Rigging, facial animation, crowd behaviour and costumes | [people/](components/market3d/engine/people/), [figures.ts](components/market3d/data/figures.ts) |
| Positional sound and music | [ambience.ts](components/market3d/engine/audio/ambience.ts) |
| Asset conversion and demo photography | [people-pipeline/](catalog/people-pipeline/), [real-photos/](catalog/real-photos/README.md) |
| Engineering notes | [FRESH-MARKET-3D.md](FRESH-MARKET-3D.md) |

## Credits

- Old Bazaar 3D builds on [selldone/storefront](https://github.com/selldone/storefront). See the [licence](LICENSE.md) and [original README](README.selldone.md).
- [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) provides the avatars and motion capture under the [MIT licence](components/market3d/assets/people/LICENSE-Rocketbox.txt).
- [Poly Haven](https://polyhaven.com) provides the CC0 produce scans, props, materials and HDR sky. See the [asset credits](components/market3d/assets/env/CREDITS.txt).
- The demo-shop product and category photographs come from Wikimedia Commons and Openverse. The [photo credits](catalog/real-photos/CREDITS.md) list each source and licence, including CC0, public domain, CC BY and CC BY-SA.
- The classical Persian texts are in the public domain. The verse cards flag traditional attributions. The English renderings are our own.
- The market generates the architecture, tilework, gate, pool, fabrics, additional produce and soundscape in code at runtime.
- Built with [Claude Code](https://claude.com/claude-code) and [Codex](https://openai.com/codex).
