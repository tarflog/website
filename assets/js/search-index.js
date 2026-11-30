(() => {
  let pending;
  const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  window.TarfSearch = {
    load() {
      return pending || (pending = fetch(document.querySelector('#site-search').dataset.searchIndex)
        .then(response => { if (!response.ok) throw Error('Search index unavailable'); return response.json(); })
        .catch(error => { pending = null; throw error; }));
    },
    normalize,
    sortEntries(entries, order) {
      const sorted = [...entries];
      if (order === 'newest') sorted.sort((a, b) => b.date.localeCompare(a.date));
      if (order === 'oldest') sorted.sort((a, b) => a.date.localeCompare(b.date));
      if (order === 'observation') sorted.sort((a, b) => a.day - b.day);
      return sorted;
    },
    find(data, query, topic = '') {
      const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
      const number = normalize(query).replace(/[^a-z0-9]/g, '');
      return data.filter(entry => !topic || (topic === 'standalone' ? !entry.cases.length : entry.cases.includes(topic))).map(entry => {
        const title = normalize(entry.title), body = normalize(entry.text), file = normalize(entry.file);
        const exact = file.replace(/[^a-z0-9]/g, '') === number;
        const score = exact ? 1000 : terms.every(term => (title + ' ' + body + ' ' + file).includes(term))
          ? 10 + terms.filter(term => title.includes(term)).length * 20 : 0;
        return { entry, score };
      }).filter(result => result.score).sort((a, b) => b.score - a.score).map(result => result.entry);
    }
  };
})();
