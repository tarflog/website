(() => {
  const form = document.querySelector('#case-search');
  if (!form) return;
  const query = document.querySelector('#case-query'), sort = document.querySelector('#case-sort');
  const results = document.querySelector('#case-results'), initial = document.querySelector('#case-default');
  const list = document.querySelector('#case-result-list'), status = document.querySelector('#case-status'), pages = document.querySelector('#case-pages');
  const normalize = window.TarfSearch.normalize;
  let pending, generation = 0;
  form.hidden = false;
  const load = () => pending || (pending = fetch(document.querySelector('[data-case-index]').dataset.caseIndex)
    .then(response => { if (!response.ok) throw Error('Unavailable'); return response.json(); })
    .catch(error => { pending = null; throw error; }));
  const element = (tag, value, className) => {
    const node = document.createElement(tag); node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  const render = async () => {
    const run = ++generation, params = new URLSearchParams(location.search), q = (params.get('q') || '').trim();
    const sorting = ['name', 'updated', 'entries'].includes(params.get('sort')) ? params.get('sort') : 'name';
    query.value = q; sort.value = sorting;
    const filtering = !!(q || sorting !== 'name' || params.has('page'));
    results.hidden = !filtering; initial.hidden = filtering; list.replaceChildren(); pages.replaceChildren();
    if (!filtering) { results.removeAttribute('aria-busy'); document.dispatchEvent(new Event('tarf:results-rendered')); return; }
    results.setAttribute('aria-busy', 'true');
    status.textContent = 'Finding case files…';
    try {
      const data = await load(); if (run !== generation) return;
      const words = normalize(q).split(/\s+/).filter(Boolean);
      const matches = data.filter(item => words.every(word => normalize(item.title + ' ' + item.subject + ' ' + item.note).includes(word)));
      if (sorting === 'updated') matches.sort((a, b) => b.date.localeCompare(a.date));
      if (sorting === 'entries') matches.sort((a, b) => b.count - a.count);
      const total = Math.max(1, Math.ceil(matches.length / 20));
      const current = Math.min(total, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
      status.textContent = matches.length ? `${matches.length} case ${matches.length === 1 ? 'file' : 'files'} · page ${current} of ${total}` : 'No matching case files. Try another name, or search all entries below.';
      for (const item of matches.slice((current - 1) * 20, current * 20)) {
        const link = element('a', '', 'case-row'), copy = element('div', ''), meta = element('span', '', 'case-row-meta');
        link.href = new URL('../../case/' + item.key + '/', form.action);
        copy.append(element('h2', item.title), element('p', item.note));
        meta.append(element('strong', `${item.count} ${item.count === 1 ? 'entry' : 'entries'}`), element('span', `Latest ${item.date}`));
        link.append(copy, meta); list.append(link);
      }
      for (const [label, number] of [['Previous page', current - 1], ['Next page', current + 1]]) {
        if (number < 1 || number > total) continue;
        const link = element('a', label, 'button secondary'), url = new URL(location.href); url.searchParams.set('page', number); link.href = url;
        link.addEventListener('click', async event => { event.preventDefault(); history.pushState(null, '', url); await render(); status.tabIndex = -1; status.focus({preventScroll:true}); results.scrollIntoView(); });
        pages.append(link);
      }
    } catch { if (run === generation) status.textContent = 'The catalogue could not load. Try Find again, or reset to browse the case files.'; }
    finally { if (run === generation) { results.removeAttribute('aria-busy'); document.dispatchEvent(new Event('tarf:results-rendered')); } }
  };
  const navigate = url => {
    if (location.pathname !== new URL(form.action).pathname) { location.href = url; return; }
    history.pushState(null, '', url); render();
  };
  form.addEventListener('submit', event => {
    event.preventDefault(); const url = new URL(form.action);
    if (query.value.trim()) url.searchParams.set('q', query.value.trim());
    if (sort.value !== 'name') url.searchParams.set('sort', sort.value);
    navigate(url);
  });
  sort.addEventListener('change', () => form.requestSubmit());
  document.querySelector('#reset-cases').addEventListener('click', () => { navigate(new URL(form.action)); query.focus(); });
  query.addEventListener('search', () => { if (!query.value.trim()) form.requestSubmit(); });
  window.addEventListener('popstate', render);
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
  render();
})();
