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
