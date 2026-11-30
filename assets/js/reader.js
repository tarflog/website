(() => {
  document.documentElement.classList.add('js');
  const theme = document.querySelector('.theme-button');
  const updateTheme = () => {
    const dark = document.documentElement.dataset.theme === 'night';
    theme.textContent = dark ? 'Paper mode' : 'Night mode';
    theme.setAttribute('aria-label', `${dark ? 'Paper mode' : 'Night mode'} — switch to ${dark ? 'light' : 'dark'} reading theme`);
    document.querySelector('meta[name="theme-color"]').content = dark ? '#0b1016' : '#eeece5';
  };
  theme.hidden = false; updateTheme();
  theme.addEventListener('click', () => {
    document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'night' ? 'paper' : 'night';
    try { localStorage.setItem('tarf-reading-mode', document.documentElement.dataset.theme); } catch {}
    updateTheme();
  });
  const form = document.querySelector('#archive-search');
  if (!form) return;
  const topic = document.querySelector('#topic-filter'), query = document.querySelector('#query'), order = document.querySelector('#sort-order');
  const results = document.querySelector('#search-results'), defaultView = document.querySelector('#archive-default');
  const status = document.querySelector('#result-status'), list = document.querySelector('#results-list'), pages = document.querySelector('#result-pages');
  const { load, normalize, find, sortEntries } = window.TarfSearch;
  let generation = 0;
  form.hidden = false;
  const filterPanel = form.querySelector('.registry-options'), wideFilters = matchMedia('(min-width:761px)');
  const sizeFilters = () => { filterPanel.open = wideFilters.matches; };
  sizeFilters(); wideFilters.addEventListener('change', sizeFilters);
  const text = (tag, content, cls) => {
    const element = document.createElement(tag); element.textContent = content;
    if (cls) element.className = cls;
    return element;
  };
  const render = async () => {
    const run = ++generation, params = new URLSearchParams(location.search), q = (params.get('q') || '').trim();
    const selectedTopic = [...topic.options].some(option => option.value === params.get('topic')) ? params.get('topic') : '';
    const requestedSort = params.get('sort') || (q ? 'relevance' : 'newest');
    const sorting = [...order.options].some(option => option.value === requestedSort) ? requestedSort : 'newest';
    topic.value = selectedTopic; query.value = q; order.value = sorting;
    const activeFilters = Number(!!selectedTopic) + Number(sorting !== (q ? 'relevance' : 'newest'));
    form.querySelector('.active-filter-count').textContent = activeFilters ? ` · ${activeFilters} active` : '';
    order.querySelector('[value="relevance"]').disabled = !q;
    list.replaceChildren(); pages.replaceChildren();
    const filtering = !!(q || selectedTopic || sorting !== 'newest' || params.has('page'));
    results.hidden = !filtering; defaultView.hidden = filtering;
    if (!filtering) { results.removeAttribute('aria-busy'); document.dispatchEvent(new Event('tarf:results-rendered')); return; }
    results.setAttribute('aria-busy', 'true');
    status.textContent = 'Searching the log…';
    try {
      const data = await load(); if (run !== generation) return;
      const terms = normalize(q).split(/\s+/).filter(Boolean);
      const matches = sortEntries(find(data, q, selectedTopic), sorting);
      const count = matches.length, total = Math.max(1, Math.ceil(count / 20));
      const current = Math.min(total, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
      const label = q ? ` for “${q}”` : selectedTopic ? ` · ${topic.selectedOptions[0].textContent}` : '';
      status.textContent = count ? `${count} ${count === 1 ? 'entry' : 'entries'}${label} · ${order.selectedOptions[0].textContent.toLowerCase()} · page ${current} of ${total}.`
        : `No entries found${label}. Try fewer words, another case file, or reset the filters.`;
      for (const entry of matches.slice((current - 1) * 20, current * 20)) {
        const article = text('article', '', 'result'), meta = text('p', `${entry.file} · Published ${entry.date}`, 'eyebrow');
        const heading = text('h2', ''), link = text('a', entry.title); link.href = entry.url; heading.append(link);
        const first = normalize(entry.text).indexOf(terms[0] || ''), start = Math.max(0, first - 65);
        const excerpt = (start ? '…' : '') + entry.text.slice(start, start + 220) + (entry.text.length > start + 220 ? '…' : '');
        article.append(meta, heading, text('p', excerpt));
        for (const key of entry.cases) {
          const option = [...topic.options].find(option => option.value === key);
          if (!option) continue;
          const caseLink = text('a', `Case file · ${option.textContent.replace(/ \(\d+\)$/, '')}`, 'result-case');
          caseLink.href = new URL('../case/' + key + '/', form.action); article.append(caseLink);
        }
        list.append(article);
      }
      for (const [label, number] of [['Previous page', current - 1], ['Next page', current + 1]]) {
        if (number < 1 || number > total) continue;
        const link = text('a', label, 'button secondary'), url = new URL(location.href); url.searchParams.set('page', number); link.href = url;
        link.addEventListener('click', async event => { event.preventDefault(); history.pushState(null, '', url); await render(); status.tabIndex = -1; status.focus({preventScroll:true}); results.scrollIntoView(); });
        pages.append(link);
      }
    } catch {
      if (run === generation) status.textContent = 'Search could not load. Submit again to retry, or reset the filters to browse the published entries.';
    } finally {
      if (run === generation) { results.removeAttribute('aria-busy'); document.dispatchEvent(new Event('tarf:results-rendered')); }
    }
  };
  const navigate = url => {
    if (location.pathname !== new URL(form.action).pathname) { location.href = url; return; }
    history.pushState(null, '', url); render();
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = new URL(form.action), q = query.value.trim();
    if (q) url.searchParams.set('q', q);
    if (topic.value) url.searchParams.set('topic', topic.value);
    if (order.value !== (q ? 'relevance' : 'newest')) url.searchParams.set('sort', order.value);
    navigate(url);
  });
  query.addEventListener('input', () => { order.querySelector('[value="relevance"]').disabled = !query.value.trim(); order.value = query.value.trim() ? 'relevance' : 'newest'; });
  topic.addEventListener('change', () => form.requestSubmit());
  order.addEventListener('change', () => form.requestSubmit());
  document.querySelector('#clear-search').addEventListener('click', () => { navigate(new URL(form.action)); query.focus(); });
  query.addEventListener('search', () => { if (!query.value.trim()) form.requestSubmit(); });
  window.addEventListener('popstate', render);
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
  render();
})();
