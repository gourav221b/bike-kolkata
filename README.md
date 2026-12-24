# Dada, Side!

It is what all of Kolkata shouts to get past: "brother, give me some room". This is a ride through Kolkata, in the browser, on a black roadster or one of four scooters: a TVS Jupiter, a Yamaha Vino, a Vespa LX 125 or an Ola electric. Start in Park Street, at Victoria Memorial, up on the Maa flyover, or out in Sector V, New Town or Eco Park. It is one map, so you can ride from any of them to any other.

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

- **Building outlines are real**, from Overture Maps (`data/buildings.json.gz`, Open Database License): OpenStreetMap, Google Open Buildings and Microsoft combined.
- **Heights are measured** from space for about 19 buildings in 20 (`data/heights.json`, from Google's Open Buildings 2.5D Temporal, 2023, CC BY 4.0). The same data shows which outlines have nothing standing on them, and adds buildings the outlines miss. The rest are estimated from plot size and neighbourhood. `KNOWN` in `scripts/build-map.mjs` sets storeys and finish for famous buildings, so add to it freely.
- **What each area and main road is like** is written down in `data/survey.json`: road widths, building styles, trees, railings, walls, hoardings, stalls, parked cars, and how busy it is with people and traffic. The map builder and the game both read it. To correct a street, change its line there. Park Street, Chowringhee, the Maa and AJC Bose flyovers, the Bypass and New Town were read off open street photographs on Mapillary; the other areas are general knowledge and could use checking.
- **Lane counts, mapped trees and bus stops** (`data/street-facts.json`) are from OpenStreetMap.
- **Most facades are invented.** Park Mansions, Queens Mansion, Stephen Court, the Metropolitan Building, both Asiatic Society buildings, Tata Centre, New Market and the Indian Museum are drawn after openly licensed photographs (listed in the credits). To add one, give it a finish in `KNOWN` or `UNNAMED` in `scripts/build-map.mjs`, a sheet in `src/render/paint.ts` and an entry in `OWN` in `src/render/tiles.ts`. Please don't trace Google Street View: its terms forbid it.
- **Streets** are narrowed where the real walls leave less room than their class suggests, except that roads with a known width keep nearly all of it.
- The river bank and park edges (`data/areas.json`) are traced by hand, and landmark positions (`data/landmarks.json`) are placed by eye against the streets.

The area covered is drawn in `scripts/area.py`. To add a neighbourhood, add a shape there, run both importers and build the map again.

**Flyovers can be ridden.** `scripts/build-map.mjs` works out a height for every point of a raised street: it climbs from where it meets the ground no faster than a real ramp does, and arches over anything it crosses. Streets are moved out from under the solid part of a ramp. `City.height`, `City.deck` and `City.keep` in `src/core/city.ts` then hold a rider at the right level and behind the parapets.

**The city loads as you ride.** Streets, water and parks are one file, `public/data/city.json`. Ground and buildings are split into 189 squares in `public/data/blocks`, which `src/core/blocks.ts` fetches as you get near. A square is only drawn once the ones around it have arrived, so nothing is built without knowing its neighbours.

`npm run map:build` turns the source files into all of these. It takes about half a minute; add `-- --look` to check the streets and flyovers alone. To refresh the measured heights and street details, run `scripts/fetch-real.py` on your own machine, then `scripts/real-heights.py` and `scripts/real-streets.py` on the folder it makes. `scripts/compare.mjs` photographs the game from a driver's eye at real places, to hold beside street photographs. To cut a new export, run `npm run map:import <folder with kolkata_line.shp>` first. For newer buildings, follow the note at the top of `scripts/import-buildings.py`.

## Models

`public/models` holds the people, animals and vehicles in a compact format. `scripts/models` has the scripts that made them. The `.binz` files are gzipped, because hosts do not compress binary files in transit. Makers and licences are listed in `credits/assets.html` and on the credits page; keep that page if you publish the game, because the CC BY models require it.

## How it is put together

| Folder | Holds |
| --- | --- |
| `src/core` | City lookups and bicycle physics, with no drawing code |
| `src/sim` | Traffic on the left, signals, trams, people on foot |
| `src/render` | Painted surfaces, city tiles, vehicles, trees, landmarks, sky |
| `src/ui`, `src/audio.ts` | Maps and synthesised sound |
| `scripts` | Map download, map builder, screenshot tool |

Buildings, signs, taxis, trams, landmarks and sound are built in code when the page loads.

## Collisions

`src/core/bike.ts` handles every hit through one momentum exchange (`knock`), so a wall, a bus, a goat and a pedestrian each push back according to weight. Hit something hard enough and you fall off, slide, and get up again. People who are hit go down, swear at you in Bengali and stand back up. Children always get out of the way and can't be hit. `scripts/audio/voices.py` makes the voices, and `scripts/stage.mjs` photographs staged crashes.

## Parcels, petrol and money

The rules live in `src/sim/errands.ts`, with no drawing code. Stop in a red ring to take a parcel, follow the blue line, and stop in the yellow ring to be paid. Good deliveries in a row raise the tip; falls and lateness cut the pay; knocking someone down costs up to ₹50 for the doctor. Three of the scooters burn petrol and the Ola uses its battery; pumps sell both. If you are broke, the first litre is free. Money, petrol and charge are kept in the browser. The pumps, their name and the price are invented: change `PUMPS` and `PRICE` to suit. `scripts/errand.mjs` plays and photographs a run.

## What you ride

Press V, or use the button on the title screen, to choose. `KINDS` in `src/core/bike.ts` holds how each one rides and what it is good at, and `src/ui/garage.ts` puts that into words. A scooter's model is only downloaded when somebody picks it.

| | Good at | Weak at |
|---|---|---|
| Cycle | Free to run, and can stop for food | Slow, and sprinting tires you |
| TVS Jupiter | Parcels pay 25% more, and survive one knock | |
| Yamaha Vino | Half the petrol, tight turns, and the police give up at 48 m instead of 80 | Lowest top speed of the scooters |
| Vespa LX 125 | Passengers pay 50% more and frighten half as easily | Slow to pull away |
| Ola electric | Fastest, faster than the police, and cheap to charge | Nobody hears it coming |

To add one, put its unzipped glTF through `scripts/models/rides.mjs`, measure its seat for `SEATS` in `scripts/models/poses.mjs`, add it to `KINDS`, and take its picture with `scripts/portraits.mjs`. `scripts/models/vespa.py` tidies the scanned Vespa first. `scripts/rides.mjs` photographs all of this.

## The horn

Hold Space and the horn sounds until you let go. Anyone in front within 24 m runs to the side (12 m for the bicycle bell), people standing close step back, others turn to look, goats and dogs scatter, and cars going your way pull over. The sounds are made in `src/audio.ts`, and the reactions are in `src/sim/traffic.ts`.

## Police, passengers, food and special days

- **Police** (`src/sim/patrol.ts`): about half the signals have a constable directing traffic, with his motorbike beside him. Jump a red light, ride the wrong way or knock someone down within sight of one and he whistles, gets on, and comes after you along the road and then your own trail. A panel shows how far back he is and whether he is gaining, with a mirror above it on computers, and the siren gets louder as he nears. Let him stay within 7 m for about three seconds, or stop, and you are fined; say sorry and the fine may fall or rise. Get 80 m ahead, or last 50 seconds, and he gives up.
- **Passengers** (`src/sim/errands.ts`): on any scooter, stop in a light blue ring. They call out the turns, and hard braking, bumps and speed cut the pay.
- **Energy**: sprinting on the cycle tires you. Stop at a tea stall or food cart to eat.
- **Special days** (`src/sim/days.ts`, `src/render/festive.ts`): Durga Puja, monsoon and match day, each with its own traffic, crowds, sounds and pay.

`scripts/play.mjs` plays and photographs all of these.

## Directions, options and cheats

Pick anywhere on the map and choose "Show me the way" for a route, a blue trail on the road and a banner with the next turn, or "Start from here" to begin there. Options (O) has sound, the headlight, safe mode, which swaps every rude line for a polite one, and a box for cheat words. The words are listed there and in `src/sim/loot.ts`. If the police catch you and you cannot pay, the game is over and you start again with ₹200. `scripts/town.mjs` photographs all of this.

The blue and yellow bus is modelled in code (`bluebus` in `src/render/vehicles.ts`) after photographs of Kolkata's private buses, with no maker's badge.

## The daily race

`src/sim/race.ts` turns the date in Kolkata into a course, so everyone gets the same one without a server. Best times go to `worker/index.ts`, a small Cloudflare Worker that keeps each day's board in its own Durable Object and deletes it three days later. It stores a name, a time and a random number made in the player's browser, and nothing else. It refuses times too quick to be possible, but the race runs in the browser, so a determined cheat could still post a false time. Names are public and are not moderated. On hosts without the Worker, races still work and only your own best is kept. To try the scoreboard on your own machine, run `npm run build && npx wrangler dev`.

## How a frame is drawn

| File | Does |
| --- | --- |
| `src/core/smooth.ts` | Draws between the 60 steps a second of the ride, eases the camera the same at any frame rate, and draws less finely only while the machine needs it |
| `src/render/view.ts` | Leaves out people, vehicles and trees that nobody can see, but keeps their shadows |
| `src/render/light.ts` | Two ranges of sun shadow, haze that glows towards the sun, and street lamps painted into a small map that every material reads |
| `src/render/film.ts` | Contact shading, light spilling from bright places, sun rays, an eye that adjusts, and film colour |
| `src/render/bake.ts` | Tar, paving, grass, earth and plaster, worked out on the graphics chip while the game loads |

New streets are built a few milliseconds at a time, so riding into them does not stop the ride. `node scripts/looks.mjs <tag>` photographs the same thirteen places every time, for comparing before and after.

## Tests

`npm test` sends a robot cyclist down every street in both directions and reports anywhere it gets stuck. A second set rides into walls, vehicles and people on purpose, a third plays the parcel runs and petrol stops, and a fourth covers police, passengers, food and race courses. The tests also check that the streets join up and that no building stands in the road.

## Deploy

`npm run build` writes a static site to `dist`. Security headers are set in `public/_headers` for Cloudflare and Netlify, and in `vercel.json` for Vercel. Set `SITE_URL` when building so that share previews and the canonical link use your address (Vercel and Netlify fill this in themselves).

On Cloudflare, `wrangler.jsonc` serves `dist` from Workers static assets. Connect the repository under **Workers & Pages** with the build command `npm run build`, the deploy command `npx wrangler deploy`, and a build variable `SITE_URL`. The live site is [bike.devgg.in](https://bike.devgg.in): change `routes` in `wrangler.jsonc` to use your own domain. Or deploy from your own machine with `npm run build && npx wrangler deploy`.

Inspired by [Ride a bike through New York](https://bikenyc.netlify.app/) by Anmol Tukrel.

## Licence

The code is under the MIT License (see `LICENSE`). These parts keep their own terms:

- **Map data** in `data/osm-streets.json`, `data/street-facts.json`, `data/buildings.json.gz`, `data/nature.json` and `public/data`: Open Database License 1.0, © OpenStreetMap contributors and the Overture Maps sources.
- **Building heights** in `data/heights.json`: CC BY 4.0, Open Buildings 2.5D Temporal, Google.
- **All the vehicles, the bhelpuri cart, the saree wearer and the man in a dhoti** in `public/models`: CC BY 4.0, so their makers must be credited.
- **Voices** in `public/audio`: CC BY-SA 4.0.
- **People, goats and dogs**: MIT, © Microsoft. **Leaves**: MIT, © Daniel Greenheck. **Bark**: CC0.

Every maker is listed in `credits/assets.html`.
