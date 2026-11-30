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
      const terms = (normalize(query).match(/[\p{L}\p{N}]+/gu) || []);
      const number = normalize(query).replace(/[^a-z0-9]/g, '');
      return data.filter(entry => !topic || (topic === 'standalone' ? !entry.cases.length : entry.cases.includes(topic))).map(entry => {
        const title = normalize(entry.title), body = normalize(entry.text), file = normalize(entry.file);
        const exact = file.replace(/[^a-z0-9]/g, '') === number;
        const titleWords = title.match(/[\p{L}\p{N}]+/gu) || [];
        const words = (title + ' ' + body + ' ' + file).match(/[\p{L}\p{N}]+/gu) || [];
        const exactWords = new Set(words);
        const allExact = terms.length && terms.every(term => exactWords.has(term));
        const allPrefixes = terms.every(term => words.some(word => word.startsWith(term)));
        const score = exact ? 1000 : allExact ? 100 + terms.filter(term => titleWords.includes(term)).length * 20
          : allPrefixes ? 10 + terms.filter(term => titleWords.some(word => word.startsWith(term))).length * 5 : 0;
        return { entry, score };
      }).filter(result => result.score).sort((a, b) => b.score - a.score).map(result => result.entry);
    }
  };
})();
