# JustSearch — search-only YouTube PWA

**Date:** 2026-07-17
**Status:** Approved design

## Purpose

A YouTube wrapper for the user's iPhone that removes everything scrollable. It exists so the user can look things up (typically educational) without being exposed to a feed. When the user is not actively searching, the app shows **no videos at all** — no recommendations, no trending, no shorts shelf, no history. Videos appear only as direct results of a search the user typed.

## Delivery

- **Form:** Progressive Web App — one static page, added to the iPhone home screen via Safari's "Add to Home Screen". Opens standalone (full-screen, own icon, no browser chrome).
- **Hosting:** GitHub Pages, public repo, deployed by `git push`. Local source of truth: `Assistant/JustSearch/`.
- **Stack:** Plain HTML/CSS/JS in a single page. No framework, no build step. A `manifest.webmanifest` + apple-touch-icon for app-like install. No service worker (online-only app; offline YouTube search is meaningless).

## Screens (one page, three states)

1. **Home** — a search box and nothing else. Deliberately blank; nothing to scroll.
2. **Results** — rendered only after the user submits a search. Each result: thumbnail, title, channel name, duration, upload date. Results are **exactly what YouTube search returns** — shorts and sub-65-second videos are included; the anti-brain-rot rule is only that nothing appears unprompted. Tapping a result opens the player. No infinite scroll: one page of results (up to 25), with an explicit "More results" button to load the next page if needed.
3. **Player** — standard YouTube iframe embed:
   - `youtube-nocookie.com` host, `rel=0` (end-screen suggestions restricted to same channel), `playsinline=1`.
   - Back button returns to the previous results list (state preserved in memory).
   - No comments, no sidebar, no description feed.

## Search backend

- **YouTube Data API v3** `search.list` (`type=video`), then `videos.list` for durations/metadata of the returned IDs.
- Cost: ~101 units per search against the free 10,000/day quota → ~99 searches/day. Ample for look-up usage.
- **API key handling:** the key is never committed to the (public) repo. On first launch the app prompts the user to paste their key once and stores it in `localStorage`. The key is additionally restricted in Google Cloud Console to the GitHub Pages origin (HTTP referrer restriction), so it is useless elsewhere.

## Error handling

Distinct, plainly worded messages for:
- Missing/invalid API key (with a way to re-enter the key).
- Quota exceeded (tells the user it resets at midnight Pacific).
- Network failure / API unreachable.
A settings affordance (small gear) allows replacing the stored key.

## Testing

- Local: open the page in desktop Chrome, exercise search → results → player → back, plus each error path (bad key, simulated network failure).
- Post-deploy: same smoke test on the live GitHub Pages URL, then install on the iPhone and verify standalone launch and playback inline.

## Out of scope (deliberately)

- Watch history, subscriptions, sign-in, recommendations of any kind.
- Shorts filtering (user explicitly wants raw search results).
- Any feed or content visible before a search is typed.

## Setup steps after implementation

1. Create free Google Cloud project + YouTube Data API v3 key (Claude drives in browser with user).
2. Restrict key to the GitHub Pages origin.
3. Create GitHub repo, push, enable Pages.
4. User opens the URL on iPhone, pastes key, adds to home screen.
