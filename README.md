# Carl's 3D-verkstad

A Swedish website for 3D-print quotes and orders, lithophane lamps with personal photos, and Minecraft torches. Built with Next.js 15 Pages Router, React 18, TypeScript, Tailwind CSS, Prisma 5 with SQLite, Formidable, and Three.js.

## Features

- Upload STL/OBJ files, choose material and color per file, set copies, and calculate a detailed price before ordering.
- Open an optional 3D preview in the browser with rotation, zoom, dimensions, and the selected color. Previewing does not upload the file.
- Order a lithophane lamp with four photo previews, or choose the number of Minecraft torches.
- Choose PostNord delivery or pickup, apply a discount code, and keep the order number and total visible after submission.
- Manage orders, searchable filters, available material colors, coupons, and travel notices at `/admin`.
- Create and edit filament swatches under **Lager & färger**. Select the initial materials for a new color, then adjust stock on each material tab. Renaming a color or editing its finish keeps the same inventory ID.
- Use **Sidinnehåll** at `/admin/innehall` to edit the slideshow, page copy, material guide, product images and shared site details. Preview the selected page before publishing all changed sections together. Changes stay in the tab until publication.
- Optionally notify Discord about new orders. Payment remains via Swish after order confirmation.
- Preserve the deployed customer/owner email confirmations and durable print-package queue, including functional-part selection and admin delivery states. See `deployment/order-workflow.md` for configuration and recovery.

## Upload limits

| Use | Formats | Limits |
| --- | --- | --- |
| Standard order / quote | STL, OBJ | 90 MB per file, 20 files and 90 MB per request |
| Browser 3D preview | STL, OBJ | 20 MB per file; very detailed models may be skipped while ordering remains available |
| Lithophane lamp | JPEG (`.jpg`/`.jpeg`), PNG, WebP | Exactly 4 images, 20 MB per image |
| Admin site images | JPEG, PNG, WebP | 20 MB and 60 megapixels per image, 90 MB of new uploads per publication, up to 40 slides |

Additional copies do not count as extra files. Duplicate cart rows do count toward the file count and total upload size. Temporary uploads are isolated under `uploads/tmp/`; successful orders keep their final files and text receipts under `uploads/`. These directories and the local database are excluded from Git.

## Published site data

Back up `data/site/` with the private runtime data. It contains palette additions and overrides in `colors.json`, the published page revision in `content.json` and normalized WebP files in `images/`. The deploy script leaves this directory in place. Stock decisions are still in SQLite. Orders retain their selected color name and RGB value. Update the desktop worker's `scripts/build_order_3mf.py` along with the site when enabling custom colors.

The site starts with the original content when these files are absent. A single Next server writes revisions by atomic file replacement. A stale editor must reload before saving again. The media route serves only files referenced by the published revision. Replaced files are retained privately on disk. Include them when planning storage and backups.

## Local development

Use a separate checkout or worktree for development. Do not copy production customer files, databases, environment files, or notification credentials into it. Run the commands below from that checkout's root.

```powershell
npm ci
Copy-Item .env.example .env.local
npx prisma generate
# Initialize only this fresh local checkout's SQLite database:
if (-not (Test-Path -LiteralPath prisma/dev.db)) {
  New-Item -ItemType File -Path prisma/dev.db | Out-Null
}
npx prisma db push
npm run dev -- --hostname 127.0.0.1 --port 3100
```

Edit `.env.local` to set a local `ADMIN_PASSWORD` and a random `ADMIN_SECRET`. Keep `DISCORD_WEBHOOK`, `RESEND_API_KEY` and `ORDER_WORKFLOW_TOKEN` empty during local testing. Use the checkout's own workflow directory and never point it at production. The development site is available at [http://127.0.0.1:3100](http://127.0.0.1:3100).

The current Prisma schema uses `provider = "sqlite"` and the literal URL `file:./dev.db`, which resolves to `prisma/dev.db`. **`DATABASE_URL` is not read by this schema.** Changing database configuration requires an explicit schema change and separate migration planning. The setup above initializes a local database; it is not a production migration.

The guarded file creation handles Prisma 5 on Windows reporting `Schema engine error` when the SQLite file does not exist. It leaves an existing database untouched; do not force creation or reset an existing file.

## Environment settings

Start from `.env.example`; do not commit `.env.local` or real credentials.

| Variable | Purpose / code default |
| --- | --- |
| `ADMIN_PASSWORD` | Password for the admin login; required to use admin features |
| `ADMIN_SECRET` | Secret used to sign the admin cookie; required to use admin features |
| `DISCORD_WEBHOOK` | Optional Discord webhook; leave empty for local verification |
| `START_FEE` | Standard-order start fee; default `50` kr |
| `FILL_FACTOR` | Fill factor for the volume-based fallback estimate; default `0.25` |
| `MIN_GRAMS_PER_FILE` | Minimum billable weight per copy (default `5` g), applied to the combined model and support filament. A model with no measurable volume falls back to this minimum. |

The `QUOTE_*` settings in `src/lib/estimation.ts` control the detailed estimator. The table lists code defaults, not a production site's configured overrides. Preserve existing business pricing when changing or deploying configuration.

Each STL or OBJ gets its own support estimate. The calculator tests both ends of the three file axes and up to eight face directions ranked by surface area. It prefers placements that fit the P1S, have a stable first layer and use the least support. It measures the clearance under shallow overhangs (up to 30° from horizontal) and tips that start in midair, stopping at the plate or the model below. Sparse support and two denser layers at each model contact approximate the workshop's automatic support profile. When a mesh has insufficient readable cross-sections, the quote identifies its support estimate as unavailable.

Material charges and the seller's filament and electricity estimates include supports for every copy. Parcel weight uses the finished models and packaging.

Postage uses PostNord's online prices effective 4 May 2026. Within Sweden, packed orders up to 2 kg use Home Small Prio and heavier parcels up to 20 kg use Service Point. Other Schengen countries use Tracked Letter up to 2 kg, with separate EU and non-EU rates. PostNord's size limits and domestic handling surcharges apply. The customer pays shipping rounded to the nearest whole krona. Pickup is free. [PostNord price lists](https://www.postnord.se/privat/priser-och-villkor/prislistor-privatkunder/)

The parcel estimate uses each model's bounding box, its quantity, 10 mm of padding on each side, 450 g/m² for folded cardboard, 8 g/litre of cushioning in the remaining space and 12 g for tape and label. The product profiles use roughly 232 g of PLA for the lithophane cube and 257 g for the torch, plus an estimated 200 g and 165 g respectively for the light, cable and fittings.

The published 2027 prices take effect at Swedish midnight on 1 January. Tracked Letter becomes available to Liechtenstein, Åland and the Canary Islands on that date. [PostNord parcel rates](https://api2.postnord.com/rest/customer/v2/ptm/file/download/0000.30263?disposition=inline) · [International letter rates](https://api2.postnord.com/rest/customer/v2/ptm/file/download/0000.30312?disposition=inline) · [Tracked Letter terms](https://api2.postnord.com/rest/customer/v2/ptm/file/download/5355.30317?disposition=inline)

### Seller's order estimate

The private `order.json` manifest records `sellerEstimate.estimatedProfitSek` alongside filament, electricity and exact postage costs, packed weight and estimated print time. Profit uses the customer's total after discounts. The owner email and Discord notification show the estimate for new orders.

PLA Basic and PETG Basic use the four-roll, 1 kg refill tier (€12.74 and €11.99 per kg). The 1 December 2026 snapshot also uses Bambu ABS (€16.99), ASA (€14.99) and TPU 95A HF (€20.99). The conversion adjusts the displayed German VAT to Swedish VAT and uses 11.232 SEK/EUR. Each material's invoiced SEK/kg can override its estimate in `.env.local`. [Bambu PLA Basic](https://eu.store.bambulab.com/products/pla-basic-filament) · [PETG Basic](https://eu.store.bambulab.com/products/petg-basic) · [ABS](https://eu.store.bambulab.com/products/abs-filament) · [ASA](https://eu.store.bambulab.com/products/asa-filament) · [TPU 95A HF](https://eu.store.bambulab.com/products/tpu-95a-hf) · [ECB reference rate](https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2026/11/20261130.pdf)

Electricity defaults to an estimated 20 g of filament per print hour, 120 W average power and 2 kr/kWh. Set `PRINT_GRAMS_PER_HOUR`, `PRINTER_AVERAGE_WATTS` and `ELECTRICITY_SEK_PER_KWH` to measured workshop values.

## Verification before review

```powershell
# TypeScript and all regression tests:
npm run check

# Individual checks when investigating a failure:
npm run typecheck
npm test -- --runInBand
npm test -- --runInBand tests/checkoutPage.test.tsx

# Compile an optimized local build; prebuild regenerates Prisma Client:
npm run build
# Check the compiled pages, lazy viewer chunks, and real admin middleware:
node scripts/smoke-built-site.cjs
npm start -- --hostname 127.0.0.1 --port 3100
```

Stop the development server before starting the optimized server on the same port. Building and running locally do not deploy the site.

The built-site smoke check starts and stops its own loopback server on an available port with random disposable login settings and a blank notification webhook. It checks public pages, the compiled admin guard, cookie compatibility, unauthenticated API access, and route metadata without creating orders, reading customer data, or writing the database. Results are saved to `.cache/built-site-smoke/report.json`.

Tests use mocked HTTP/database boundaries and generated temporary fixtures. They cover pricing and estimator equivalence, upload limits and cleanup, multipart file ordering, transactional file persistence, input validation, inventory defaults, stale requests, order submission, and admin recovery. Browser component tests use Jest's jsdom environment; they do not replace a real browser check of WebGL, image layout, or native mobile controls.

For changed customer flows, check the homepage, standard order, lamp, and torch pages at narrow mobile and desktop widths. Verify keyboard navigation, menu/Escape behavior, inline errors, pickup versus shipping, coupon invalidation, and order confirmation using synthetic files and test contact details. Check admin search, filters, and action feedback against the local database. Confirm failed quotes leave no request directories in `uploads/tmp/` and successful test orders retain their final files. Do not run these checks against production.

## Estimator benchmark

```powershell
# Current estimator only:
node scripts/benchmark-estimation.cjs

# Compare with the original estimator in this repository:
node scripts/benchmark-estimation.cjs --baseline=6ef4919
```

The benchmark generates synthetic small, dense, tall, and large STL fixtures, runs each three times, and writes results to `.cache/estimation-benchmark/report.json`. Comparison reports the median runtime, process RSS, and whether the complete estimate is unchanged; mismatched results cause a nonzero exit. Timing varies with the machine and load. The harness does not load `.env.local`, access customer uploads or the database, or send notifications. Its generated cache is ignored by Git.

For optional extended numerical validation, run:

```powershell
node scripts/validate-estimation.cjs --baseline=6ef4919 --cases=100 --seed=20261106
```

This deterministic check compares model estimates and charges across 100 generated models with varied geometry, materials, and STL/OBJ encodings. For baselines predating support estimation it compares the model material on its own and checks the new combined charge separately. It writes parameters and per-case results to `.cache/estimation-validation/report.json` and exits nonzero on a mismatch. Shipping tariffs have separate boundary tests.

These commands are for local implementation and verification. Production deployment is a separate, explicitly authorized operation.

---

## 📄 License

Sharing this code with other 3D print providers will of course hurt my business by increased competition, though the open source community beats louder in my heart! Please show graitude by contributing with your own features to this repo, help me market [https://carls3d.se](https://carls3d.se) or include a link to this GitHub page on your own derivative of this web app! None of this is however required by the MIT License.

MIT License © 2025 Carl's 3D-verkstad

