(() => {
  const motion = document.querySelector('.motion-button');
  const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const updateMotion = () => {
    motion.hidden = reduceMotion.matches || !document.querySelector('.caret,.star-dot');
    motion.textContent = document.documentElement.dataset.motion === 'paused' ? 'Resume animation' : 'Pause animation';
  };
  updateMotion(); reduceMotion.addEventListener('change', updateMotion);
  motion.addEventListener('click', () => {
    const state = document.documentElement.dataset.motion === 'paused' ? 'auto' : 'paused';
    document.documentElement.dataset.motion = state;
    try { localStorage.setItem('tarf-motion', state); } catch {}
    updateMotion();
  });
  const header = document.querySelector('.site-header');
  new ResizeObserver(() => { document.documentElement.style.setProperty('--header-height', header.getBoundingClientRect().height + 'px'); }).observe(header);
  const menu = document.querySelector('.menu-button');
  const nav = document.querySelector('#site-nav');
  const narrow = matchMedia('(max-width:1050px)');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'Close' : 'Menu';
  };
  const sizeMenu = () => { menu.hidden = !narrow.matches; setMenu(false); };
  sizeMenu();
  narrow.addEventListener('change', sizeMenu);
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true'; setMenu(open);
    if (open) nav.querySelector('a').focus();
  });
  nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
  document.addEventListener('click', event => { if (!header.contains(event.target)) setMenu(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); }
  });

  const dialog = document.querySelector('#site-search');
  const query = dialog.querySelector('input');
  const results = dialog.querySelector('.quick-results');
  const list = dialog.querySelector('.quick-result-list');
  const status = dialog.querySelector('.quick-status');
  const suggestions = dialog.querySelector('.search-suggestions');
  const allResults = dialog.querySelector('.all-results');
  const form = dialog.querySelector('form');
  let opener, timer, generation = 0;
  const searchURL = () => {
    const url = new URL(form.action);
    url.searchParams.set('q', query.value.trim());
    return url;
  };
  const showSearch = trigger => {
    setMenu(false);
    opener = trigger;
    dialog.showModal();
    document.body.classList.add('search-open');
    query.focus();
    query.select();
  };
  document.querySelectorAll('[data-open-search]').forEach(link => {
    link.setAttribute('aria-haspopup', 'dialog'); link.setAttribute('aria-controls', 'site-search');
    link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); showSearch(link);
    });
  });
  document.querySelector('[data-open-search] kbd').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !dialog.open) {
      event.preventDefault(); showSearch(document.querySelector('[data-open-search]'));
    }
  });
  dialog.querySelector('.search-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
  });
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => { document.body.classList.remove('search-open'); opener?.focus(); });
  const render = async () => {
    const run = ++generation, value = query.value.trim();
    suggestions.hidden = !!value;
    results.hidden = !value;
    list.replaceChildren(); allResults.hidden = true;
    if (!value) return;
    status.textContent = 'Searching the log…';
    try {
      const matches = window.TarfSearch.find(await window.TarfSearch.load(), value);
      if (run !== generation) return;
      status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'entry' : 'entries'} found${matches.length > 6 ? ' · showing the first 6' : ''}.`
        : 'No matching entries. Try a shorter phrase or a file number.';
      for (const entry of matches.slice(0, 6)) {
        const link = document.createElement('a'), meta = document.createElement('span'), title = document.createElement('strong');
        link.href = entry.url;
        meta.textContent = entry.file; meta.className = 'eyebrow';
        title.textContent = entry.title;
        link.append(meta, title); list.append(link);
      }
      allResults.href = searchURL();
      allResults.hidden = !matches.length;
      allResults.textContent = `View ${matches.length === 1 ? 'result' : `all ${matches.length} results`} in the registry`;
    } catch {
      if (run !== generation) return;
      status.textContent = 'Search could not load. Use Search to retry in the registry, or browse case files below.';
    }
  };
  query.addEventListener('input', () => {
    clearTimeout(timer); ++generation;
    // Remove stale links immediately, before the next search completes.
    list.replaceChildren(); allResults.hidden = true;
    if (query.value.trim()) { suggestions.hidden = true; results.hidden = false; status.textContent = 'Searching the log…'; }
    timer = setTimeout(render, 180);
  });
  dialog.querySelectorAll('[data-search-query]').forEach(button => button.addEventListener('click', () => {
    clearTimeout(timer); query.value = button.dataset.searchQuery; render(); query.focus();
  }));

  // Keep a concrete route back to the list from which this fragment was opened.
  // This is tab-scoped; it does not track reading across visits or devices.
  const storageKey = 'tarf-reading-origin';
  const readOrigin = () => { try { return JSON.parse(sessionStorage.getItem(storageKey)); } catch { return null; } };
  const validOrigin = record => {
    try {
      const url = new URL(record.from, location.href);
      const root = new URL(form.action).pathname.replace(/archive\/$/, '');
      return url.origin === location.origin && (url.pathname === root || [root + 'archive/', root + 'case/', root + 'start/'].some(path => url.pathname.startsWith(path)));
    } catch { return false; }
  };
  const positionKey = 'tarf-return-position';
  const restorePosition = () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(positionKey));
      if (!saved || saved.from !== location.href || document.querySelector('[aria-busy="true"]')) return;
      sessionStorage.removeItem(positionKey);
      requestAnimationFrame(() => {
        const source = [...document.querySelectorAll('a[href]')].find(link => new URL(link.href).pathname === saved.sourceTarget);
        source?.focus({preventScroll:true});
        window.scrollTo(0, Number.isFinite(saved.y) ? saved.y : 0);
      });
    } catch {}
  };
  window.addEventListener('pageshow', restorePosition);
  document.addEventListener('tarf:results-rendered', restorePosition);
  restorePosition();
  const previous = readOrigin(), back = document.querySelector('[data-reading-return]');
  if (back && previous?.to === location.pathname && validOrigin(previous)) {
    back.href = previous.from; back.textContent = previous.label; back.hidden = false;
    back.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      try { sessionStorage.setItem(positionKey, JSON.stringify(previous)); } catch {}
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && document.referrer === back.href && history.length > 1) {
        event.preventDefault(); history.back();
      }
    });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const target = new URL(link.href);
    if (target.origin !== location.origin || !/\/log\/[^/]+\/$/.test(target.pathname)) return;
    let record;
    if (dialog.contains(link)) record = { from: searchURL().href, label: 'Back to search results', y: 0 };
    else if (/\/log\//.test(location.pathname)) record = previous?.to === location.pathname && validOrigin(previous) ? previous : null;
    else {
      const label = /\/case\//.test(location.pathname) ? 'Back to this case file' : /\/start\//.test(location.pathname) ? 'Back to the selection'
        : /\/archive\//.test(location.pathname) ? (['q', 'topic', 'sort', 'page'].some(key => new URLSearchParams(location.search).has(key)) ? 'Back to search results' : 'Back to the registry') : 'Back to the log';
      record = { from: location.href, label, y: window.scrollY };
    }
    if (record && validOrigin(record)) {
      try { sessionStorage.setItem(storageKey, JSON.stringify({ ...record, sourceTarget: record.sourceTarget || target.pathname, to: target.pathname })); } catch {}
    }
  });
})();
