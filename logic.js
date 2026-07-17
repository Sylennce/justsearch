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
