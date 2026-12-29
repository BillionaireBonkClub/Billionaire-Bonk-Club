# Plainfare handover

Read this first, then `README.md`.

## What this is

A showcase, not a live product. It shows how good a UK train site can be, how quickly and cheaply it was built, and how that compares with the £804 million maximum for the government's rail website and app. It doesn't sell tickets, and the owner doesn't plan to run it as a real service unless people want it. There is no crypto coin. It should look and feel like an £800 million website: smooth, modern, striking.

## Where things are

- Branch: `claude/gallant-hamilton-i377y9`. Work in `plainfare/timetable/`. It's plain HTML, CSS and ES modules, with no build step and no packages.
- `plainfare/index.html` and `server.js` are the older prototype. The repository root is a separate site, Billionaire Bonk Club. Leave both alone.
- `timetable/data/` is ignored by git and comes from `plainfare-data.zip` (seven files). The site can't start without it. **The repository is public, so never commit it.**

Run: `python3 -m http.server 8000 --directory plainfare/timetable`, then open http://localhost:8000. Test: `cd plainfare && npm test` (Node 20 or later).

## Putting it on Vercel

1. Make a new Vercel project. Don't change any project already serving Billionaire Bonk Club.
2. Deploy from the computer with the Vercel CLI, run inside `plainfare/timetable`, with framework "Other", no build command and output directory `.`. A Git-connected deploy won't contain `data/`, so the site would not load. If Git deploys are wanted later, use a private repository or private storage for the data.
3. Make a preview first. Check that `/data/network.json` and `/data/timetable.bin` load, then try a search, a tapped train, ride along, a journey ID and the £804m scroll on desktop and phone.
4. Go to production and add the domain only when the owner says so.

## What changes away from claude.ai

These use `window.claude`, which only exists on claude.ai. The page falls back without errors:

| Feature | Off claude.ai today | To restore it |
|---|---|---|
| Check-ins (`checkin.js`, `openCheckins`) | Saved only on the traveller's device, so **followers see nothing**. The page says so | A small serverless endpoint and a key-value store. Keep the hashed ID, accept only step numbers and times, expire entries after the trip, limit request rates |
| Buffer's AI (`chat.js`, `ask.js`) | `basic()` handles plainly worded trips | A serverless endpoint calling the Claude API. Key in an environment variable only, with rate limits and a spending cap |

Calendar downloads use a normal browser download.

## Check before going public

- **Timetable licence, unresolved.** The data comes from the Rail Delivery Group under its own licence. We have not confirmed that a public site may use it. The owner needs to decide, ideally after asking them.
- **£804 million sources.** Read only through search results. Open the three links in the cost section and confirm the figure, the "up to ten years" and the "under 5%".
- **Timetable end date.** The data covers travel up to 25 January 2027. `build.py` makes a newer set, which breaks old journey IDs.
- **Prices are invented** and labelled as samples. Removing them has been suggested but not decided.
- **Build time claim.** The page says how long the build took, from the first saved version. Update it if work continues.
- Add a social sharing image, a favicon and a short privacy note.

## Rules to keep

- Never present timetable positions as live. The tracker must keep saying "Not a live position".
- Check-ins are a demonstration, not a safety service.
- Don't use government, Great British Railways or National Rail logos.
- Keep the map and data credits in the footer.
- No secrets in the code or the repository.
