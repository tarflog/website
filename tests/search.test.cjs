const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('assets/js/search-index.js', 'utf8');
const index = JSON.parse(fs.readFileSync('_site/search.json', 'utf8'));
function searchClient(fetch = async () => ({ ok: true, json: async () => index })) {
  const context = { window: {}, document: { querySelector: () => ({ dataset: { searchIndex: '/search.json' } }) }, fetch };
  vm.runInNewContext(source, context);
  return context.window.TarfSearch;
}
test('shared search finds remembered words and punctuation-free fragment numbers', () => {
  const search = searchClient();
  assert.equal(search.find(index, 'biscuit')[0].file, 'TL-1488');
  for (const query of ['TL1488', 'tl-1488', 'TL 1488']) assert.equal(search.find(index, query)[0].file, 'TL-1488');
  assert.equal(search.find(index, 'nonesuchxyz').length, 0);
});
test('shared search restricts results to a topic without losing empty-query browsing', () => {
  const search = searchClient();
  const expected = index.filter(entry => entry.cases.includes('pyramids'));
  assert.equal(search.find(index, '', 'pyramids').length, expected.length);
  assert.equal(search.find(index, 'biscuit', 'pyramids').length, 0);
  assert.equal(search.find(index, '', 'standalone').length, index.filter(entry => !entry.cases.length).length);
});
test('publication order and observation order are independently sortable', () => {
  const search = searchClient();
  const oldest = search.sortEntries(index, 'oldest');
  assert(oldest.every((entry, i) => !i || entry.date >= oldest[i - 1].date));
  const observations = search.sortEntries(index, 'observation');
  assert(observations.every((entry, i) => !i || entry.day >= observations[i - 1].day));
  assert.notEqual(observations[0].url, index[0].url);
  assert.equal(search.sortEntries(oldest, 'newest')[0].date, index[0].date);
});
test('whole-word relevance outranks accidental prefixes and accepts pasted quotation marks', () => {
  const search = searchClient();
  const results = search.find(index, 'star');
  const homeStar = results.findIndex(entry => entry.file === 'TL-3480');
  const childrenStare = results.findIndex(entry => entry.file === 'TL-2660');
  assert(homeStar >= 0 && childrenStare > homeStar);
  assert.equal(search.find(index, '“Biscuit”')[0].file, 'TL-1488');
});
test('search shares an in-flight index request and retries after failure', async () => {
  let calls = 0;
  const search = searchClient(async () => { calls++; return { ok: calls > 1, json: async () => index }; });
  const first = search.load();
  assert.equal(first, search.load());
  await assert.rejects(first, /unavailable/);
  assert.equal(await search.load(), index);
  assert.equal(await search.load(), index);
  assert.equal(calls, 2);
});
