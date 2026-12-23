# Kolkata by bicycle

A first-person bicycle ride through central Kolkata, in the browser. Fly in over the Maidan, land on a black roadster in Park Street, and go where you like: Chowringhee, Red Road, New Market, Victoria Memorial.

![Riding down Park Street](public/share.jpg)

## Run it

```sh
npm install
npm run dev
```

| Key | Does |
| --- | --- |
| W, S | Pedal, brake (hold S when stopped to roll back) |
| A, D | Steer |
| Shift | Stand on the pedals |
| Space | Ring the bell |
| M | Map; jump to a place or street |
| T | Change the time of day |
| N | Sound on or off |
| R | Return to the nearest street |

Drag to look around. On a phone, use the on-screen stick and bell.

## The map

Streets, one-way directions, flyovers, footpaths and tram tracks are real OpenStreetMap data, cut from a Humanitarian OpenStreetMap Team export of September 2025 (`data/osm-streets.json`, Open Database License).

- **Building outlines are real**, from Overture Maps (`data/buildings.json`, Open Database License): OpenStreetMap, Google Open Buildings and Microsoft combined.
- **Most heights are estimated** from plot size and neighbourhood, because few are recorded. `KNOWN` in `scripts/build-map.mjs` sets storeys and finish for famous buildings, so add to it freely.
- **Most facades are invented.** Park Mansions, Queens Mansion, Stephen Court, the Metropolitan Building, both Asiatic Society buildings, Tata Centre, New Market and the Indian Museum are drawn after openly licensed photographs (listed in the credits). To add one, give it a finish in `KNOWN` or `UNNAMED` in `scripts/build-map.mjs`, a sheet in `src/render/paint.ts` and an entry in `OWN` in `src/render/tiles.ts`. Please don't trace Google Street View: its terms forbid it.
- **Streets** are narrowed where the real walls leave less room than their class suggests.
- The river bank and park edges (`data/areas.json`) are traced by hand, and landmark positions (`data/landmarks.json`) are placed by eye against the streets.

`npm run map:build` turns these into `public/data/city.json`. To cut a new export, run `npm run map:import <folder with kolkata_line.shp>` first. For newer buildings, follow the note at the top of `scripts/import-buildings.py`.

## Models

`public/models` holds the people, animals and vehicles in a compact format. `scripts/models` has the scripts that made them. Makers and licences are listed in `credits/assets.html` and on the credits page; keep that page if you publish the game, because the CC BY models require it.

## How it is put together

| Folder | Holds |
| --- | --- |
| `src/core` | City lookups and bicycle physics, with no drawing code |
| `src/sim` | Traffic on the left, signals, trams, people on foot |
| `src/render` | Painted surfaces, city tiles, vehicles, trees, landmarks, sky |
| `src/ui`, `src/audio.ts` | Maps and synthesised sound |
| `scripts` | Map download, map builder, screenshot tool |

Buildings, signs, taxis, trams, landmarks and sound are built in code when the page loads.

## Tests

`npm test` sends a robot cyclist down every street in both directions and reports anywhere it gets stuck. It also checks that the streets join up and that no building stands in the road.

## Deploy

`npm run build` writes a static site to `dist`. Security headers are set in `public/_headers` for Cloudflare and Netlify, and in `vercel.json` for Vercel. Set `SITE_URL` when building so that share previews and the canonical link use your address (Vercel and Netlify fill this in themselves).

On Cloudflare, `wrangler.jsonc` serves `dist` from Workers static assets. Connect the repository under **Workers & Pages** with the build command `npm run build`, the deploy command `npx wrangler deploy`, and a build variable `SITE_URL`. The live site is [bike.devgg.in](https://bike.devgg.in): change `routes` in `wrangler.jsonc` to use your own domain. Or deploy from your own machine with `npm run build && npx wrangler deploy`.

Inspired by [Ride a bike through New York](https://bikenyc.netlify.app/) by Anmol Tukrel.

## Licence

The code is under the MIT License (see `LICENSE`). These parts keep their own terms:

- **Map data** in `data/osm-streets.json`, `data/buildings.json` and `public/data/city.json`: Open Database License 1.0, © OpenStreetMap contributors and the Overture Maps sources.
- **Auto-rickshaw, bus and motorbike** in `public/models`: CC BY 4.0, so their makers must be credited.
- **People, goats and dogs**: MIT, © Microsoft. **Leaves**: MIT, © Daniel Greenheck. **Bark**: CC0.

Every maker is listed in `credits/assets.html`.
