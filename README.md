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

`public/data/city.json` holds the whole city. `npm run map:build` makes it from one of two sources:

1. `data/osm-raw.json`, if it exists: real streets, building outlines, parks, water and tram lines from OpenStreetMap. Get it with `npm run map:fetch`, which needs access to `overpass-api.de`.
2. Otherwise `data/hand-map.json`: the main streets placed by hand. **These positions are approximate**, and the buildings between them are generated.

The credits page picks the right attribution for whichever source was used.

## How it is put together

| Folder | Holds |
| --- | --- |
| `src/core` | City lookups and bicycle physics, with no drawing code |
| `src/sim` | Traffic on the left, signals, trams, people on foot |
| `src/render` | Painted surfaces, city tiles, vehicles, trees, landmarks, sky |
| `src/ui`, `src/audio.ts` | Maps and synthesised sound |
| `scripts` | Map download, map builder, screenshot tool |

There are no downloaded models, textures or recordings. Everything is built in code when the page loads.

## Tests

`npm test` sends a robot cyclist down every street in both directions and reports anywhere it gets stuck. It also checks that the streets join up and that no building stands in the road.

## Deploy

`npm run build` writes a static site to `dist`. Security headers are set in `vercel.json` for Vercel and `public/_headers` for Netlify. Set `SITE_URL` when building so that share previews and the canonical link use your address (Vercel and Netlify fill this in themselves).

Inspired by [Ride a bike through New York](https://bikenyc.netlify.app/) by Anmol Tukrel.
