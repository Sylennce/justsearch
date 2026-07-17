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
