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
