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
