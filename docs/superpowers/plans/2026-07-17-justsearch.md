# JustSearch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A search-only YouTube PWA on GitHub Pages that the user installs on their iPhone home screen — a search box, results only after searching, an embedded player, and nothing scrollable before a search.

**Architecture:** One static page, three files of code: `logic.js` (pure functions, unit-tested in node), `app.js` (DOM wiring + fetch, verified in a browser via a built-in mock mode `?mock=1`), `index.html`/`style.css` (markup + dark theme). YouTube Data API v3 does search; the API key lives only in `localStorage`, never in the repo.

**Tech Stack:** Plain HTML/CSS/JS (no framework, no build step), node 22 built-in test runner for unit tests, YouTube Data API v3, GitHub Pages.

## Global Constraints

- Working directory / repo root: `/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch` (git repo already initialized, branch `main`).
- Plain HTML/CSS/JS only. No framework, no build step, no npm dependencies, no package.json.
- **Nothing is displayed before the user searches.** No feed, no trending, no history. Shorts/short videos ARE allowed in search results (user explicitly wants raw results).
- The API key must never appear in any committed file. It is entered by the user at runtime and stored in `localStorage` under key `yt_api_key`.
- Player embeds use `https://www.youtube-nocookie.com/embed/<id>?rel=0&autoplay=1&playsinline=1`.
- Search: `maxResults=25` per page; a "More results" **button** (no infinite scroll).
- Before any `node` command, source nvm: `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"` (node v22.23.1; bare `node` is not on PATH otherwise).
- `python3` is 3.9 at `/usr/bin/python3`; Pillow is NOT installed yet (Task 2 installs it with `python3 -m pip install --user pillow`).
- No `gh` CLI and no Homebrew. GitHub work uses `curl` + the token already stored in the macOS keychain (retrieved via `git credential fill`).
- Local test server: `python3 -m http.server 8123` from the repo root; browser verification uses the Playwright browser tools (`mcp__plugin_playwright_playwright__browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_press_key`, `browser_evaluate`).
- Commit messages end with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Logic module (`logic.js`) — pure functions, TDD

**Files:**
- Create: `logic.js`
- Test: `test/logic.test.cjs`

**Interfaces:**
- Consumes: nothing.
- Produces (global `JS` object in the browser, `module.exports` in node):
  - `JS.parseISODuration(iso: string) -> number` seconds; `0` for unparsable input or live videos (`'P0D'`).
  - `JS.formatDuration(totalSeconds: number) -> string` — `'4:05'`, `'1:02:03'`.
  - `JS.formatViews(viewCount: string|number) -> string` — `'532 views'`, `'12K views'`, `'1.2M views'`, `'1B views'`.
  - `JS.formatAge(publishedAtISO: string, nowMs: number) -> string` — `'3 years ago'`, `'1 month ago'`, `'just now'`.
  - `JS.buildSearchUrl(query: string, key: string, pageToken: string|null) -> string`.
  - `JS.buildVideosUrl(ids: string[], key: string) -> string`.
  - `JS.mergeResults(searchJson, videosJson) -> Array<{id, title, channel, thumbnail, duration, views, publishedAt}>` — `searchJson`/`videosJson` are raw YouTube API response bodies; order follows `searchJson`; search items with no matching video entry are dropped.
  - `JS.classifyApiError(status: number, body: object|null) -> 'bad-key'|'quota'|'other'`.

- [ ] **Step 1: Write the failing tests**

Create `test/logic.test.cjs`:

```js
const test = require('node:test');
const assert = require('node:assert');
const JS = require('../logic.js');

test('parseISODuration', () => {
  assert.equal(JS.parseISODuration('PT4M5S'), 245);
  assert.equal(JS.parseISODuration('PT1H2M3S'), 3723);
  assert.equal(JS.parseISODuration('PT58S'), 58);
  assert.equal(JS.parseISODuration('P1DT2H'), 93600);
  assert.equal(JS.parseISODuration('P0D'), 0);       // live video
  assert.equal(JS.parseISODuration(''), 0);
  assert.equal(JS.parseISODuration(null), 0);
});

test('formatDuration', () => {
  assert.equal(JS.formatDuration(245), '4:05');
  assert.equal(JS.formatDuration(3723), '1:02:03');
  assert.equal(JS.formatDuration(58), '0:58');
  assert.equal(JS.formatDuration(0), '0:00');
});

test('formatViews', () => {
  assert.equal(JS.formatViews('532'), '532 views');
  assert.equal(JS.formatViews('12345'), '12K views');
  assert.equal(JS.formatViews('1234567'), '1.2M views');
  assert.equal(JS.formatViews('1000000000'), '1B views');
  assert.equal(JS.formatViews(0), '0 views');
});

test('formatAge', () => {
  const now = Date.parse('2026-07-17T00:00:00Z');
  assert.equal(JS.formatAge('2023-07-01T00:00:00Z', now), '3 years ago');
  assert.equal(JS.formatAge('2026-06-01T00:00:00Z', now), '1 month ago');
  assert.equal(JS.formatAge('2026-07-14T00:00:00Z', now), '3 days ago');
  assert.equal(JS.formatAge('2026-07-16T21:00:00Z', now), '3 hours ago');
  assert.equal(JS.formatAge('2026-07-16T23:59:40Z', now), 'just now');
});

test('buildSearchUrl', () => {
  const u = JS.buildSearchUrl('rust & go', 'KEY123', null);
  assert.ok(u.startsWith('https://www.googleapis.com/youtube/v3/search?'));
  assert.ok(u.includes('part=snippet'));
  assert.ok(u.includes('type=video'));
  assert.ok(u.includes('maxResults=25'));
  assert.ok(u.includes('q=rust%20%26%20go'));
  assert.ok(u.includes('key=KEY123'));
  assert.ok(!u.includes('pageToken'));
  assert.ok(JS.buildSearchUrl('x', 'K', 'TOK').includes('pageToken=TOK'));
});

test('buildVideosUrl', () => {
  const u = JS.buildVideosUrl(['a1', 'b2'], 'KEY123');
  assert.ok(u.startsWith('https://www.googleapis.com/youtube/v3/videos?'));
  assert.ok(u.includes('part=snippet%2CcontentDetails%2Cstatistics') || u.includes('part=snippet,contentDetails,statistics'));
  assert.ok(u.includes('id=a1%2Cb2') || u.includes('id=a1,b2'));
  assert.ok(u.includes('key=KEY123'));
});

function fakeVideo(id, title) {
  return {
    id: id,
    snippet: {
      title: title, channelTitle: 'Chan ' + id, publishedAt: '2024-01-01T00:00:00Z',
      thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } }
    },
    contentDetails: { duration: 'PT10M0S' },
    statistics: { viewCount: '1500' }
  };
}

test('mergeResults preserves search order and drops unmatched ids', () => {
  const searchJson = { items: [{ id: { videoId: 'b2' } }, { id: { videoId: 'a1' } }, { id: { videoId: 'zz' } }] };
  const videosJson = { items: [fakeVideo('a1', 'First'), fakeVideo('b2', 'Second')] };
  const out = JS.mergeResults(searchJson, videosJson);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, 'b2');
  assert.equal(out[1].id, 'a1');
  assert.equal(out[0].title, 'Second');
  assert.equal(out[0].duration, '10:00');
  assert.equal(out[0].views, '1.5K views');
  assert.equal(out[0].channel, 'Chan b2');
  assert.equal(out[0].thumbnail, 'https://i.ytimg.com/vi/b2/mqdefault.jpg');
  assert.equal(out[0].publishedAt, '2024-01-01T00:00:00Z');
});

test('classifyApiError', () => {
  const body = (reason, message) => ({ error: { message: message || '', errors: [{ reason: reason }] } });
  assert.equal(JS.classifyApiError(400, body('keyInvalid')), 'bad-key');
  assert.equal(JS.classifyApiError(400, body('badRequest', 'API key not valid. Please pass a valid API key.')), 'bad-key');
  assert.equal(JS.classifyApiError(403, body('quotaExceeded')), 'quota');
  assert.equal(JS.classifyApiError(403, body('dailyLimitExceeded')), 'quota');
  assert.equal(JS.classifyApiError(500, null), 'other');
  assert.equal(JS.classifyApiError(403, body('forbidden')), 'other');
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
node --test test/
```

Expected: FAIL — `Cannot find module '../logic.js'`.

- [ ] **Step 3: Write `logic.js`**

```js
/* Pure logic for JustSearch. Loaded as a plain script in the browser (global JS)
   and via require() in node tests. No DOM, no fetch. */
(function () {
  'use strict';

  function parseISODuration(iso) {
    var m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || '');
    if (!m) return 0;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  }

  function formatDuration(totalSeconds) {
    var t = Math.max(0, Math.floor(totalSeconds || 0));
    var h = Math.floor(t / 3600), mn = Math.floor((t % 3600) / 60), s = t % 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return h ? h + ':' + pad(mn) + ':' + pad(s) : mn + ':' + pad(s);
  }

  function formatViews(viewCount) {
    var n = Number(viewCount) || 0;
    var fmt = function (x) {
      var r = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
      return String(r);
    };
    var s;
    if (n >= 1e9) s = fmt(n / 1e9) + 'B';
    else if (n >= 1e6) s = fmt(n / 1e6) + 'M';
    else if (n >= 1e3) s = fmt(n / 1e3) + 'K';
    else s = String(n);
    return s + ' views';
  }

  function formatAge(publishedAtISO, nowMs) {
    var diff = Math.max(0, nowMs - Date.parse(publishedAtISO));
    var mins = diff / 60000;
    var units = [
      [525600, 'year'], [43800, 'month'], [10080, 'week'],
      [1440, 'day'], [60, 'hour'], [1, 'minute']
    ];
    for (var i = 0; i < units.length; i++) {
      var n = Math.floor(mins / units[i][0]);
      if (n >= 1) return n + ' ' + units[i][1] + (n > 1 ? 's' : '') + ' ago';
    }
    return 'just now';
  }

  function buildSearchUrl(query, key, pageToken) {
    var u = 'https://www.googleapis.com/youtube/v3/search' +
      '?part=snippet&type=video&maxResults=25' +
      '&q=' + encodeURIComponent(query) +
      '&key=' + encodeURIComponent(key);
    if (pageToken) u += '&pageToken=' + encodeURIComponent(pageToken);
    return u;
  }

  function buildVideosUrl(ids, key) {
    return 'https://www.googleapis.com/youtube/v3/videos' +
      '?part=' + encodeURIComponent('snippet,contentDetails,statistics') +
      '&id=' + encodeURIComponent(ids.join(',')) +
      '&key=' + encodeURIComponent(key);
  }

  function mergeResults(searchJson, videosJson) {
    var byId = {};
    ((videosJson && videosJson.items) || []).forEach(function (v) { byId[v.id] = v; });
    var out = [];
    ((searchJson && searchJson.items) || []).forEach(function (s) {
      var id = s.id && s.id.videoId;
      var v = id && byId[id];
      if (!v) return;
      var thumbs = v.snippet.thumbnails || {};
      out.push({
        id: id,
        title: v.snippet.title,
        channel: v.snippet.channelTitle,
        thumbnail: (thumbs.medium || thumbs.default || { url: '' }).url,
        duration: formatDuration(parseISODuration(v.contentDetails && v.contentDetails.duration)),
        views: formatViews(v.statistics && v.statistics.viewCount),
        publishedAt: v.snippet.publishedAt
      });
    });
    return out;
  }

  function classifyApiError(status, body) {
    var reason = '', message = '';
    try {
      message = body.error.message || '';
      reason = (body.error.errors && body.error.errors[0] && body.error.errors[0].reason) || '';
    } catch (e) { /* body missing or malformed */ }
    if (reason === 'keyInvalid' || /api key/i.test(message)) return 'bad-key';
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') return 'quota';
    return 'other';
  }

  var JS = {
    parseISODuration: parseISODuration,
    formatDuration: formatDuration,
    formatViews: formatViews,
    formatAge: formatAge,
    buildSearchUrl: buildSearchUrl,
    buildVideosUrl: buildVideosUrl,
    mergeResults: mergeResults,
    classifyApiError: classifyApiError
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = JS;
  else window.JS = JS;
})();
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
node --test test/
```

Expected: `# pass 8`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git add logic.js test/logic.test.cjs
git commit -m "feat: pure logic module with unit tests

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Static shell, styles, and PWA assets

**Files:**
- Create: `index.html`, `style.css`, `manifest.webmanifest`, `.gitignore`, `gen-icons.py`, `icon-512.png`, `icon-180.png`, and empty placeholders `app.js`, `mock-data.js` (filled in Task 3).

**Interfaces:**
- Consumes: `logic.js` from Task 1 (script tag only).
- Produces: the DOM contract Task 3 wires up. Exact element ids: `key-overlay`, `key-input`, `key-save`, `search-view`, `search-form`, `search-input`, `settings-btn`, `status`, `results-list`, `more-btn`, `player-view`, `back-btn`, `player-host`, `player-title`. Class `hidden` (display:none) toggles visibility; `player-view`, `more-btn`, `status`, `key-overlay` start hidden.

- [ ] **Step 1: Write `.gitignore`**

```
.DS_Store
```

- [ ] **Step 2: Write `index.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="JustSearch">
<meta name="theme-color" content="#0f0f0f">
<title>JustSearch</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-180.png">
<link rel="stylesheet" href="style.css">
</head>
<body>

<div id="key-overlay" class="overlay hidden">
  <div class="overlay-card">
    <h2>YouTube API key</h2>
    <p>Paste your YouTube Data API v3 key. It is stored only on this device.</p>
    <input id="key-input" type="text" autocapitalize="off" autocorrect="off"
           spellcheck="false" placeholder="AIza...">
    <button id="key-save" type="button">Save</button>
  </div>
</div>

<div id="search-view">
  <header>
    <form id="search-form">
      <input id="search-input" type="search" placeholder="Search YouTube"
             autocomplete="off" enterkeyhint="search">
    </form>
    <button id="settings-btn" type="button" aria-label="API key settings">&#9881;</button>
  </header>
  <div id="status" class="hidden"></div>
  <ul id="results-list"></ul>
  <button id="more-btn" class="hidden" type="button">More results</button>
</div>

<div id="player-view" class="hidden">
  <button id="back-btn" type="button">&#8249; Back to results</button>
  <div id="player-host"></div>
  <div id="player-title"></div>
</div>

<script src="logic.js"></script>
<script src="mock-data.js"></script>
<script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 3: Write `style.css`**

```css
:root { color-scheme: dark; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
body {
  background: #0f0f0f; color: #f1f1f1;
  font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
.hidden { display: none !important; }

header {
  display: flex; align-items: center; gap: 8px;
  padding: 14px 16px; position: sticky; top: 0; background: #0f0f0f; z-index: 5;
}
#search-form { flex: 1; }
#search-input {
  width: 100%; font-size: 17px; padding: 12px 16px;
  border-radius: 22px; border: 1px solid #333;
  background: #1c1c1c; color: #f1f1f1; -webkit-appearance: none; outline: none;
}
#settings-btn { background: none; border: none; color: #777; font-size: 22px; padding: 4px; }

#status { padding: 32px 16px; color: #aaa; text-align: center; font-size: 15px; }

#results-list { list-style: none; }
.result { display: flex; gap: 10px; padding: 8px 12px; align-items: flex-start; cursor: pointer; }
.thumb-wrap { position: relative; flex: 0 0 168px; }
.thumb-wrap img {
  width: 168px; height: 94px; object-fit: cover; border-radius: 8px;
  display: block; background: #222;
}
.duration {
  position: absolute; right: 4px; bottom: 4px;
  background: rgba(0, 0, 0, 0.85); color: #fff;
  font-size: 12px; padding: 1px 4px; border-radius: 4px;
}
.meta { min-width: 0; }
.meta .title {
  font-size: 14px; line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.meta .sub { color: #aaa; font-size: 12px; margin-top: 4px; }

#more-btn {
  display: block; margin: 16px auto 40px; padding: 10px 24px;
  border-radius: 20px; border: 1px solid #333;
  background: #1c1c1c; color: #f1f1f1; font-size: 15px;
}

#back-btn { background: none; border: none; color: #f1f1f1; font-size: 17px; padding: 14px 16px; }
#player-host { width: 100%; aspect-ratio: 16 / 9; background: #000; }
#player-host iframe { width: 100%; height: 100%; border: 0; display: block; }
#player-title { padding: 12px 16px; font-size: 16px; line-height: 1.35; }

.overlay {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.7);
  display: flex; align-items: center; justify-content: center; z-index: 10;
}
.overlay-card {
  background: #1c1c1c; border-radius: 12px; padding: 20px;
  width: min(90vw, 360px); display: grid; gap: 12px;
}
.overlay-card p { color: #aaa; font-size: 14px; }
.overlay-card input {
  font-size: 16px; padding: 10px; border-radius: 8px;
  border: 1px solid #333; background: #0f0f0f; color: #f1f1f1;
}
.overlay-card button {
  padding: 10px; border-radius: 8px; border: none;
  background: #ff0033; color: #fff; font-size: 16px;
}
```

- [ ] **Step 4: Write `manifest.webmanifest`**

```json
{
  "name": "JustSearch",
  "short_name": "JustSearch",
  "start_url": ".",
  "display": "standalone",
  "background_color": "#0f0f0f",
  "theme_color": "#0f0f0f",
  "icons": [
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "icon-180.png", "sizes": "180x180", "type": "image/png" }
  ]
}
```

- [ ] **Step 5: Create empty `app.js` and `mock-data.js`** (so the script tags resolve; Task 3 fills them)

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
touch app.js mock-data.js
```

- [ ] **Step 6: Generate icons**

Write `gen-icons.py`:

```python
from PIL import Image, ImageDraw

for size in (512, 180):
    img = Image.new("RGB", (size, size), "#0f0f0f")
    d = ImageDraw.Draw(img)
    m = size * 0.16
    d.rounded_rectangle(
        [m, size * 0.30, size - m, size * 0.70],
        radius=size * 0.09, fill="#ff0033",
    )
    cx, cy, w = size / 2, size / 2, size * 0.11
    d.polygon(
        [(cx - w * 0.6, cy - w), (cx - w * 0.6, cy + w), (cx + w, cy)],
        fill="white",
    )
    img.save(f"icon-{size}.png")
print("done")
```

Run:

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
python3 -m pip install --user pillow --quiet
python3 gen-icons.py
```

Expected: prints `done`; `icon-512.png` and `icon-180.png` exist. (If pip install fails on the network, re-run once; Pillow 3.9 wheels exist for macOS.)

- [ ] **Step 7: Verify the shell in a browser**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
python3 -m http.server 8123
```

(run in background). Then with the Playwright browser tools: `browser_navigate` to `http://localhost:8123`, `browser_snapshot`.

Expected: a dark page with a "Search YouTube" input and gear button, an empty results area, **no videos and no other content**; player view and key overlay not visible. Also `curl -s -o /dev/null -w "%{http_code}" http://localhost:8123/icon-180.png` → `200`, same for `manifest.webmanifest`.

- [ ] **Step 8: Commit**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git add .gitignore index.html style.css manifest.webmanifest gen-icons.py icon-512.png icon-180.png app.js mock-data.js
git commit -m "feat: static shell, dark theme, PWA manifest and icons

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: App behavior — key overlay, search, results, player, errors (mock-verified)

**Files:**
- Modify: `app.js` (was empty), `mock-data.js` (was empty)

**Interfaces:**
- Consumes: global `JS` from `logic.js` (Task 1 signatures) and the DOM ids from Task 2 (`key-overlay`, `key-input`, `key-save`, `search-view`, `search-form`, `search-input`, `settings-btn`, `status`, `results-list`, `more-btn`, `player-view`, `back-btn`, `player-host`, `player-title`; class `hidden`).
- Produces: the finished app. Mock mode: `?mock=1` serves canned results without a key or network; `?mock=1&err=quota|bad-key|network|other` makes search fail with that error type (for testing error UI).

- [ ] **Step 1: Write `mock-data.js`**

```js
/* Canned YouTube API response bodies for ?mock=1 (same shapes as the real API). */
var MOCK_DATA = (function () {
  function video(id, title, dur, views) {
    return {
      id: id,
      snippet: {
        title: title, channelTitle: 'Mock Channel', publishedAt: '2025-01-15T00:00:00Z',
        thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } }
      },
      contentDetails: { duration: dur },
      statistics: { viewCount: views }
    };
  }
  return {
    page1: {
      search: {
        nextPageToken: 'MOCK_PAGE_2',
        items: [
          { id: { videoId: 'dQw4w9WgXcQ' } },
          { id: { videoId: '9bZkp7q19f0' } },
          { id: { videoId: 'jNQXAC9IVRw' } }
        ]
      },
      videos: {
        items: [
          video('dQw4w9WgXcQ', 'Mock result one — long tutorial', 'PT1H2M3S', '1234567'),
          video('9bZkp7q19f0', 'Mock result two — a short', 'PT45S', '999'),
          video('jNQXAC9IVRw', 'Mock result three — me at the zoo', 'PT19S', '12345')
        ]
      }
    },
    page2: {
      search: {
        items: [{ id: { videoId: 'aqz-KE-bpKQ' } }]
      },
      videos: {
        items: [video('aqz-KE-bpKQ', 'Mock page-two result', 'PT3M33S', '55000')]
      }
    }
  };
})();
```

- [ ] **Step 2: Write `app.js`**

```js
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var MOCK = params.has('mock');
  var MOCK_ERR = params.get('err'); // quota | bad-key | network | other
  function $(id) { return document.getElementById(id); }

  var state = {
    key: localStorage.getItem('yt_api_key') || '',
    query: '',
    items: [],
    nextPageToken: null,
    scrollY: 0
  };

  var ERROR_MESSAGES = {
    'bad-key': 'Your API key was rejected. Tap ⚙ to re-enter it.',
    'quota': 'Daily search quota used up. It resets at midnight Pacific time.',
    'network': 'No connection. Check your internet and try again.',
    'other': 'YouTube returned an error. Try again in a minute.'
  };

  /* ---------- key overlay ---------- */
  function requireKey() {
    if (MOCK || state.key) return true;
    $('key-overlay').classList.remove('hidden');
    return false;
  }
  $('key-save').addEventListener('click', function () {
    var v = $('key-input').value.trim();
    if (!v) return;
    state.key = v;
    localStorage.setItem('yt_api_key', v);
    $('key-overlay').classList.add('hidden');
  });
  $('settings-btn').addEventListener('click', function () {
    $('key-input').value = state.key;
    $('key-overlay').classList.remove('hidden');
  });

  /* ---------- status line ---------- */
  function setStatus(msg) {
    var el = $('status');
    if (msg) { el.textContent = msg; el.classList.remove('hidden'); }
    else { el.classList.add('hidden'); }
  }

  /* ---------- search ---------- */
  function apiFetch(url) {
    return fetch(url).then(function (res) {
      if (res.ok) return res.json();
      return res.json().catch(function () { return null; }).then(function (body) {
        throw { type: JS.classifyApiError(res.status, body) };
      });
    }, function () {
      throw { type: 'network' };
    });
  }

  function searchYouTube(query, pageToken) {
    if (MOCK) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (MOCK_ERR) return reject({ type: MOCK_ERR });
          var page = pageToken ? MOCK_DATA.page2 : MOCK_DATA.page1;
          resolve({
            items: JS.mergeResults(page.search, page.videos),
            nextPageToken: page.search.nextPageToken || null
          });
        }, 150);
      });
    }
    return apiFetch(JS.buildSearchUrl(query, state.key, pageToken)).then(function (sJson) {
      var ids = (sJson.items || []).map(function (i) { return i.id && i.id.videoId; }).filter(Boolean);
      if (!ids.length) return { items: [], nextPageToken: null };
      return apiFetch(JS.buildVideosUrl(ids, state.key)).then(function (vJson) {
        return { items: JS.mergeResults(sJson, vJson), nextPageToken: sJson.nextPageToken || null };
      });
    });
  }

  function renderResults(append) {
    var list = $('results-list');
    if (!append) list.innerHTML = '';
    var start = list.children.length;
    state.items.slice(start).forEach(function (item) {
      var li = document.createElement('li');
      li.className = 'result';
      li.innerHTML =
        '<div class="thumb-wrap"><img loading="lazy" alt=""><span class="duration"></span></div>' +
        '<div class="meta"><div class="title"></div><div class="sub"></div></div>';
      li.querySelector('img').src = item.thumbnail;
      li.querySelector('.duration').textContent = item.duration;
      li.querySelector('.title').textContent = item.title;
      li.querySelector('.sub').textContent =
        item.channel + ' · ' + item.views + ' · ' + JS.formatAge(item.publishedAt, Date.now());
      li.addEventListener('click', function () { openPlayer(item); });
      list.appendChild(li);
    });
    $('more-btn').classList.toggle('hidden', !state.nextPageToken);
  }

  function runSearch(query, pageToken) {
    if (!requireKey()) return;
    setStatus(pageToken ? 'Loading more…' : 'Searching…');
    if (!pageToken) { $('results-list').innerHTML = ''; $('more-btn').classList.add('hidden'); }
    $('more-btn').disabled = true;
    searchYouTube(query, pageToken).then(function (r) {
      state.items = pageToken ? state.items.concat(r.items) : r.items;
      state.nextPageToken = r.nextPageToken;
      setStatus(state.items.length ? '' : 'No results.');
      renderResults(!!pageToken);
    }, function (err) {
      setStatus(ERROR_MESSAGES[err.type] || ERROR_MESSAGES.other);
      if (err.type === 'bad-key') $('key-overlay').classList.remove('hidden');
    }).then(function () {
      $('more-btn').disabled = false;
    });
  }

  $('search-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('search-input').value.trim();
    if (!q) return;
    state.query = q;
    $('search-input').blur();
    runSearch(q, null);
  });

  $('more-btn').addEventListener('click', function () {
    runSearch(state.query, state.nextPageToken);
  });

  /* ---------- player ---------- */
  function openPlayer(item) {
    state.scrollY = window.scrollY;
    var iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube-nocookie.com/embed/' + item.id +
      '?rel=0&autoplay=1&playsinline=1';
    iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    iframe.setAttribute('allowfullscreen', '');
    $('player-host').replaceChildren(iframe);
    $('player-title').textContent = item.title;
    $('search-view').classList.add('hidden');
    $('player-view').classList.remove('hidden');
    window.scrollTo(0, 0);
  }

  $('back-btn').addEventListener('click', function () {
    $('player-host').replaceChildren(); // stops playback
    $('player-view').classList.add('hidden');
    $('search-view').classList.remove('hidden');
    window.scrollTo(0, state.scrollY);
  });
})();
```

- [ ] **Step 3: Verify in the browser (mock mode)**

Serve as in Task 2 Step 7 (`python3 -m http.server 8123` from the repo root, background). Playwright checks, in order:

1. `browser_navigate` → `http://localhost:8123/?mock=1`; snapshot: search box, empty list, nothing else.
2. `browser_type` into the search input: `test`, then `browser_press_key` Enter. Expected: 3 results appear ("Mock result one/two/three"), each with thumbnail, duration badge (`1:02:03`, `0:45`, `0:19`), channel/views/age line; "More results" button visible.
3. `browser_click` first result. Expected: player view with an iframe whose `src` starts `https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0` and title "Mock result one — long tutorial"; search view hidden. Verify via `browser_evaluate`: `document.querySelector('#player-host iframe').src`.
4. `browser_click` "‹ Back to results". Expected: results still listed; iframe removed (`document.querySelectorAll('#player-host iframe').length === 0`).
5. `browser_click` "More results". Expected: 4th result "Mock page-two result" appended; "More results" button now hidden (page2 has no nextPageToken).
6. `browser_navigate` → `http://localhost:8123/?mock=1&err=quota`, search `x`. Expected status text: "Daily search quota used up. It resets at midnight Pacific time."
7. `browser_navigate` → `http://localhost:8123/?mock=1&err=network`, search `x`. Expected: "No connection. Check your internet and try again."
8. Key overlay: `browser_evaluate` `localStorage.removeItem('yt_api_key')`, `browser_navigate` → `http://localhost:8123/` (no mock), search `x`. Expected: key overlay appears, no fetch attempted. Type `FAKEKEY` in the key input, click Save → overlay closes. Search `x` again → real fetch fires and fails → expected status: "Your API key was rejected. Tap ⚙ to re-enter it." and the overlay reopens. Then `browser_evaluate` `localStorage.removeItem('yt_api_key')` to clean up.

- [ ] **Step 4: Run unit tests again (regression)**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
node --test test/
```

Expected: `# pass 8`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git add app.js mock-data.js
git commit -m "feat: search flow, results, player, key overlay, error states

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Deploy to GitHub Pages

**Files:** none created (repo/remote operations only).

**Interfaces:**
- Consumes: the committed site from Tasks 1–3; GitHub token already in the macOS keychain (`git credential fill`).
- Produces: public repo `justsearch` under the user's GitHub account; live site at `https://<login>.github.io/justsearch/`.

- [ ] **Step 1: Resolve token and GitHub login**

```bash
TOKEN=$(printf "protocol=https\nhost=github.com\n\n" | git credential fill | sed -n 's/^password=//p')
LOGIN=$(curl -s -H "Authorization: token $TOKEN" https://api.github.com/user | python3 -c "import sys,json;print(json.load(sys.stdin).get('login',''))")
echo "login: $LOGIN"
```

Expected: a non-empty GitHub username. **Never echo the token itself.** If `LOGIN` is empty, the keychain token is dead or scope-less — STOP and ask the user to create a classic personal access token with `repo` scope (github.com → Settings → Developer settings), then store it via one manual `git push`.

- [ ] **Step 2: Create the public repo**

```bash
curl -s -X POST -H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json" \
  https://api.github.com/user/repos \
  -d '{"name":"justsearch","description":"Search-only YouTube PWA - no feed, no brain rot","private":false,"has_wiki":false,"has_projects":false}' \
  | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('full_name') or d.get('errors') or d.get('message'))"
```

Expected: `<login>/justsearch`. If "name already exists", that's fine — continue.

- [ ] **Step 3: Push**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git remote add origin "https://github.com/$LOGIN/justsearch.git"
git push -u origin main
```

Expected: `main -> main` push success (credential helper supplies the keychain token).

- [ ] **Step 4: Enable GitHub Pages on main branch root**

```bash
curl -s -X POST -H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$LOGIN/justsearch/pages" \
  -d '{"source":{"branch":"main","path":"/"}}' \
  | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('html_url') or d.get('message'))"
```

Expected: `https://<login>.github.io/justsearch/`. If the API refuses (fine-grained token without Pages permission), fall back to the browser: open `https://github.com/<login>/justsearch/settings/pages` in Chrome (user is logged in) and set Source = `main` / `/ (root)`.

- [ ] **Step 5: Wait for the site to go live**

```bash
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "https://$LOGIN.github.io/justsearch/")
  echo "attempt $i: $code"
  [ "$code" = "200" ] && break
  sleep 20
done
```

Expected: `200` within ~5 minutes (first Pages build can be slow).

- [ ] **Step 6: Smoke-test the live URL in mock mode**

Playwright: `browser_navigate` → `https://<login>.github.io/justsearch/?mock=1`, search `test`. Expected: same 3 mock results as local; click one → player loads (YouTube embed actually plays here since it's a real https origin).

- [ ] **Step 7: Commit nothing — verify clean tree**

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git status --short
```

Expected: empty output.

---

### Task 5: Real API key + iPhone install (REQUIRES THE USER — do not run from a subagent)

This task is interactive: the main session walks the user through it in their browser and on their phone.

**Interfaces:**
- Consumes: live site `https://<login>.github.io/justsearch/` from Task 4.
- Produces: a working installed app with a referrer-restricted API key.

- [ ] **Step 1: Create the API key together (Chrome, user's Google account)**

Using claude-in-chrome with the user present, at `https://console.cloud.google.com`:
1. Create project `justsearch` (or reuse an existing personal project).
2. APIs & Services → Library → enable **YouTube Data API v3**.
3. APIs & Services → Credentials → Create credentials → **API key**.
4. Edit the key → Application restrictions = **Websites** → add `https://<login>.github.io/*` → API restrictions = **YouTube Data API v3** only → Save.

- [ ] **Step 2: Verify the key works from the live origin**

In Chrome (not curl — the key is referrer-restricted), open `https://<login>.github.io/justsearch/`, paste the key when prompted, search something real (e.g. "how to sharpen a knife"). Expected: real results render; tapping one plays.

- [ ] **Step 3: Install on the iPhone (user does this on the phone)**

Tell the user: open the URL in **Safari** on the iPhone → Share → **Add to Home Screen** → open from the icon → paste the API key once when prompted → run one real search to confirm. Note for the user: if the app ever asks for the key again (iOS occasionally clears site storage), just paste the same key — it's in their Google Cloud console.

- [ ] **Step 4: Record the key location for the user**

Add a `README.md` to the repo root:

```markdown
# JustSearch

Search-only YouTube PWA. No feed, no recommendations, no shorts shelf —
videos appear only when you search.

- Live: https://<login>.github.io/justsearch/  (replace <login> at deploy time)
- Install: open in iPhone Safari → Share → Add to Home Screen.
- Needs a YouTube Data API v3 key (free): console.cloud.google.com →
  YouTube Data API v3 → API key, restricted to this site's origin.
  The app asks for it on first launch and stores it on-device only.
- Quota: ~99 searches/day on the free tier. Resets midnight Pacific.
- Dev: no build step. `python3 -m http.server 8123` and open
  http://localhost:8123/?mock=1 for offline mock mode
  (`&err=quota|bad-key|network|other` to preview error states).
- Tests: `node --test test/`
```

(Fill in the real `<login>`.) Commit and push:

```bash
cd "/Users/keen_mac/Desktop/Claude Projects/Assistant/JustSearch"
git add README.md
git commit -m "docs: README with install and key instructions

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
git push
```

Expected: pushed; live site updates within a minute or two.
