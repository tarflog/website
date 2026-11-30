// Static archive pages are indexable. User-specific search/filter states are not.
// GitHub Pages serves the same HTML for every query string, so this is set at render time.
(() => {
  const update = () => {
    const params = new URLSearchParams(location.search);
    const filtered = ['q', 'topic', 'sort', 'page'].some(key => params.has(key));
    let meta = document.head.querySelector('meta[data-archive-robots]');
    if (filtered && !meta) {
      meta = document.createElement('meta');
      meta.name = 'robots'; meta.content = 'noindex,follow';
      meta.dataset.archiveRobots = '';
      document.head.append(meta);
    } else if (!filtered && meta) meta.remove();
  };
  update();
  addEventListener('popstate', update);
  addEventListener('pageshow', update);
  document.addEventListener('tarf:results-rendered', update);
})();
