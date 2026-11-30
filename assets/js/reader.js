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
    const chips = document.querySelector('#active-filters'); chips.replaceChildren();
    for (const [key, label] of [['q', q ? `Search: ${q}` : ''], ['topic', selectedTopic ? topic.selectedOptions[0].textContent : ''], ['sort', sorting !== (q ? 'relevance' : 'newest') ? order.selectedOptions[0].textContent : '']]) {
      if (!label) continue;
      const button = text('button', '', 'filter-chip'); button.type = 'button';
      button.setAttribute('aria-label', `Remove ${label}`);
      const cross = text('span', '×'); cross.setAttribute('aria-hidden', 'true'); button.append(text('span', label), cross);
      button.addEventListener('click', () => {
        const url = new URL(location.href); url.searchParams.delete(key); url.searchParams.delete('page');
        if (key === 'q' && url.searchParams.get('sort') === 'relevance') url.searchParams.delete('sort');
        navigate(url); (key === 'q' ? query : filterPanel.open ? (key === 'topic' ? topic : order) : filterPanel.querySelector('summary')).focus();
      }); chips.append(button);
    }
    chips.hidden = !chips.children.length;
    list.replaceChildren(); pages.replaceChildren();
    const filtering = !!(q || selectedTopic || sorting !== 'newest' || params.has('page'));
    results.hidden = !filtering; defaultView.hidden = filtering;
    if (!filtering) { results.removeAttribute('aria-busy'); document.dispatchEvent(new Event('tarf:results-rendered')); return; }
    results.setAttribute('aria-busy', 'true');
    status.textContent = 'Searching the log…';
    try {
      const data = await load(); if (run !== generation) return;
      const terms = normalize(q).match(/[\p{L}\p{N}]+/gu) || [];
      const matches = sortEntries(find(data, q, selectedTopic), sorting);
      const count = matches.length, total = Math.max(1, Math.ceil(count / 20));
      const current = Math.min(total, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
      const label = q ? ` for “${q}”` : selectedTopic ? ` · ${topic.selectedOptions[0].textContent}` : '';
      status.textContent = count ? `${(current - 1) * 20 + 1}–${Math.min(current * 20, count)} of ${count} ${count === 1 ? 'entry' : 'entries'}${label} · page ${current} of ${total}.`
        : `No entries found${label}. Try fewer words, another case file, or reset the filters.`;
      for (const entry of matches.slice((current - 1) * 20, current * 20)) {
        const article = text('article', '', 'result archive-entry');
        const link = text('a', '', 'archive-entry-link'); link.href = entry.url;
        const meta = text('div', '', 'entry-meta'), date = text('time', new Date(entry.date).toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}));
        date.dateTime = entry.date; meta.append(text('span', entry.file), date);
        const copy = text('div', '', 'entry-copy'), heading = text('h2', entry.title);
        heading.id = 'filtered-entry-' + entry.file; link.setAttribute('aria-labelledby', heading.id);
        const first = normalize(entry.text).indexOf(terms[0] || ''), start = Math.max(0, first - 65);
        const excerpt = (start ? '…' : '') + entry.text.slice(start, start + 160) + (entry.text.length > start + 160 ? '…' : '');
        const description = text('p', excerpt);
        // Render matches as text nodes: a pasted query can never become markup.
        if (q) {
          const tokens = normalize(q).match(/[\p{L}\p{N}]+/gu) || [];
          for (const element of [heading, description]) {
            const value = element.textContent; element.replaceChildren();
            for (const part of value.split(/([\p{L}\p{N}]+)/gu)) {
              element.append(tokens.includes(normalize(part)) ? text('mark', part) : document.createTextNode(part));
            }
          }
        }
        copy.append(heading, description); link.append(meta, copy);
        if (entry.thumbnail) {
          const image = document.createElement('img'); image.className = 'entry-thumbnail'; image.src = entry.thumbnail;
          image.alt = ''; image.width = 120; image.height = 90; image.loading = 'lazy'; image.decoding = 'async'; link.append(image);
        }
        const arrow = text('span', '→', 'entry-arrow'); arrow.setAttribute('aria-hidden', 'true'); link.append(arrow);
        article.append(link);
        for (const key of entry.cases) {
          const option = [...topic.options].find(option => option.value === key);
          if (!option) continue;
          const caseLink = text('a', option.textContent.replace(/ \(\d+\)$/, '') + ' →', 'result-case');
          caseLink.href = new URL('../case/' + key + '/', form.action); article.append(caseLink);
        }
        list.append(article);
      }
      const pageLink = (label, number, cls) => {
        const link = text('a', label, cls), url = new URL(location.href);
        url.searchParams.set('page', number); link.href = url;
        link.addEventListener('click', async event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault(); history.pushState(null, '', url); await render();
          status.tabIndex = -1; status.focus({preventScroll:true}); results.scrollIntoView();
        });
        return link;
      };
      if (count && total > 1) {
        if (current > 1) pages.append(pageLink('Previous page', current - 1, 'button secondary page-direction'));
        const numbers = text('div', '', 'page-numbers');
        for (let n = 1; n <= total; n++) {
          if (n === 1 || n === total || Math.abs(n - current) <= 1) {
            const item = n === current ? text('span', String(n)) : pageLink(String(n), n);
            item.setAttribute('aria-label', `Page ${n}`);
            if (n === current) item.setAttribute('aria-current', 'page');
            numbers.append(item);
          } else if (Math.abs(n - current) === 2) {
            const gap = text('span', '…', 'page-gap'); gap.setAttribute('aria-hidden', 'true'); numbers.append(gap);
          }
        }
        pages.append(numbers);
        if (current < total) pages.append(pageLink('Next page', current + 1, 'button secondary page-direction'));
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
  query.addEventListener('input', () => {
    const hasQuery = !!query.value.trim();
    order.querySelector('[value="relevance"]').disabled = !hasQuery;
    if (!hasQuery && order.value === 'relevance') order.value = 'newest';
    else if (hasQuery && !new URLSearchParams(location.search).has('q') && !new URLSearchParams(location.search).has('sort')) order.value = 'relevance';
  });
  topic.addEventListener('change', () => form.requestSubmit());
  order.addEventListener('change', () => form.requestSubmit());
  document.querySelector('#clear-search').addEventListener('click', () => { navigate(new URL(form.action)); query.focus(); });
  query.addEventListener('search', () => { if (!query.value.trim()) form.requestSubmit(); });
  window.addEventListener('popstate', render);
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
  render();
})();
