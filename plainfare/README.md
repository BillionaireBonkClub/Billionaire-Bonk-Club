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

Donations stay closed until `timetable/donate.js` names who receives the money and has a wallet address with its network, or an https card donation link. Only put public details there, never a private key or recovery phrase.
