# Plainfare

A UK train planner. Live departures are real once an API key is set. The journey planner's times and all fares are samples.

## Run

    RAIL_API_KEY=your-key npm start

Then open http://localhost:3000. It needs Node 20 or later and has no packages to install. Without a key the site still runs, with live trains shown as not connected.

## Get the key

Register at raildata.org.uk, subscribe to the "Live Departure Board" product and copy its consumer key. Set it as a secret on your host and never commit it.

## Hosting

Live trains need a host that runs Node. GitHub Pages can only show the sample planner.

## Test

    npm test

## Private timetable test

`timetable/` plans trips on the real National Rail timetable. Prices there are samples.

    python3 timetable/build.py gtfs-national-rail-only.zip 2026-12-29 28
    python3 -m http.server --directory timetable

`build_map.py` makes the map background from Natural Earth data; its header says which files it needs.

The zip comes from the releases of github.com/planarnetwork/gb-transit. The source is under the Rail Settlement Plan data licence, so don't publish or commit `timetable/data/` until its terms have been confirmed. `server.js` doesn't serve this folder.

## Donations

The donation box stays hidden until `timetable/donate.js` names who receives the money and has a wallet address with its network, or an https card donation link. Only put public details there, never a private key or recovery phrase.

## Map

`build_tracks.py` traces the real track between stations and `build_map.py` makes the coast, towns, water and hills. Each file's header lists its inputs: Overture Maps extracts (ODbL, from OpenStreetMap) and AWS terrain tiles. Run `build.py` first. Keep the credits in the page footer.

## Journey IDs

`track.js` packs the day, trains and stops of a trip into a short ID with a check number, so nothing is stored and no names are involved. An ID only works with the timetable it was made from: rebuilding `timetable.bin` breaks old ones, so a public site should save journeys on a server instead. Following a trip shows where the timetable says it should be. Live delays need the Live Departure Board key and a link from the tracker to `server.js`. Alerts pop up while the page is open, or go into a calendar file.

## The £804 million comparison

`costs.js` holds every figure. `known` marks published fees; the rest are our estimates. The £804 million is the maximum including VAT, over up to ten years with extensions. We've only read the tender through search results, so check it at the source before launch.

## Buffer, the assistant

`chat.js` is the window and `ask.js` turns a message into a search. The AI only fills in the search (places, times, things to avoid). `engine.js` finds the trains, so replies can't contain invented ones. As a claude.ai page it uses each visitor's own Claude account. Anywhere else, or if they decline, `basic()` handles plainly worded trips without AI. A public site would need a server endpoint with an API key, plus rate limits and a spending cap.

## Showcase features

- **Night:** `sky.js` works out dusk and dawn, and the map darkens to match its clock.
- **Tap a train, ride along:** `map.js` draws a patch of map once and slides it past the train, so the ride stays smooth.
- **Check-ins:** `checkin.js`. A traveller's code is the journey ID, a dot and six private characters. Check-ins are saved under a hash of the code, with step numbers and times only. They're shared through the page's `db` where it has one, otherwise they stay on the device. This is a demonstration, not a safety service.
