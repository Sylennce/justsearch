# JustSearch

Search-only YouTube PWA. No feed, no recommendations, no shorts shelf —
videos appear only when you search.

- Live: https://sylennce.github.io/justsearch/
- Install: open in iPhone Safari → Share → Add to Home Screen.
- Needs a YouTube Data API v3 key (free): console.cloud.google.com →
  YouTube Data API v3 → API key, restricted to this site's origin.
  The app asks for it on first launch and stores it on-device only.
- Quota: ~99 searches/day on the free tier. Resets midnight Pacific.
- Dev: no build step. `python3 -m http.server 8123` and open
  http://localhost:8123/?mock=1 for offline mock mode
  (`&err=quota|bad-key|network|other` to preview error states).
- Tests: `node --test test/`
