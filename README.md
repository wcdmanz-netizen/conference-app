# ASCILITE 2026 programme (unofficial)

A fast, phone-first programme viewer for ASCILITE 2026 in Brisbane.

- Day timeline grouped by concurrent round, with **On now / Next** and your next starred session
- Room and theme filters, plus search across titles, authors, institutions and abstracts
- ★ My schedule, saved on your device, with clash warnings and **.ics export** to your calendar
- Session detail with abstract, authors, DOI link, and "also on at this time" for room-hopping
- Works offline once loaded (conference wifi…) and can be added to your home screen

## How it works

The official programme page has no API and blocks cross-site requests, so a GitHub Action
(`.github/workflows/update.yml`) runs `scripts/scrape.mjs` every 30 minutes. It reads the session
data embedded in the page and writes `data/programme.json`, then redeploys GitHub Pages.

Run it by hand: **Actions → Refresh programme & deploy → Run workflow**.

## One-time setup

Settings → Pages → Build and deployment → Source: **GitHub Actions**.

## Local dev

```sh
npm ci
npm run scrape        # needs internet access to open-publishing.org
python3 -m http.server 8080
```

Add `?now=2026-12-01T11:10` to the URL to preview the "On now" view at a given Brisbane time.

## Brisbane Lens

Moved to its own repo: https://github.com/wcdmanz-netizen/brisbane-lens (live at https://wcdmanz-netizen.github.io/brisbane-lens/). `/brisbane/` here just redirects.
