const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const site=require('../_data/site.json');
const baseline=require('./fixtures/pre-redesign-urls.json');
const root=path.resolve('_site');
const filename=url=>path.join(root,url.endsWith('/')?url+'index.html':url);
const read=url=>fs.readFileSync(filename(url),'utf8');
const canonical=html=>html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const noindex=html=>/<meta name="robots" content="[^"]*noindex/.test(html);
const entries=JSON.parse(read('/search.json'));
const cases=JSON.parse(read('/case-index.json'));
const contentPaths=[...entries.map(e=>e.url),...cases.map(c=>`/case/${c.key}/`)];
const sitemapURLs=[...read('/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);

test('all public HTML paths from before the redesign remain available',()=>{
 for(const url of baseline.paths) assert(fs.existsSync(filename(url)),url);
});

test('sitemap contains canonical indexable pages and covers every released entry and case',()=>{
 assert.equal(new Set(sitemapURLs).size,sitemapURLs.length);
 for(const url of sitemapURLs){
  const parsed=new URL(url);assert.equal(parsed.origin,site.url);assert.equal(parsed.search,'');
  const html=read(parsed.pathname);assert(!noindex(html),url);assert.equal(canonical(html),url);
 }
 for(const url of [...contentPaths,'/archive/','/archive/cases/','/start/','/subject/','/channels/']) assert(sitemapURLs.includes(site.url+url),url);
 for(const url of ['/archive/entries/','/404.html','/cats/','/oauth/tiktok/']) assert(!sitemapURLs.includes(site.url+url),url);
});

test('paginated archives have individual canonicals; only the first-page alias consolidates',()=>{
 assert.equal(canonical(read('/archive/entries/')),site.url+'/archive/');
 for(const [base,total] of [['entries',Math.ceil(entries.length/20)],['cases',Math.ceil(cases.length/20)]]){
  for(let n=2;n<=total;n++){
   const url=`/archive/${base}/${n}/`,html=read(url);
   assert.equal(canonical(html),site.url+url);assert(!noindex(html));assert(sitemapURLs.includes(site.url+url));
  }
 }
 assert(!read('/archive/entries/2/').includes('href="/archive/entries/"'));
});

test('every released entry and case can be reached from home through static HTML links',()=>{
 const visited=new Set(),queue=['/'];
 while(queue.length){
  const url=queue.shift();if(visited.has(url))continue;visited.add(url);
  const html=read(url);
  for(const m of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)){
   const target=new URL(m[1].replace(/&amp;/g,'&'),site.url+url);
   if(target.origin!==site.url||target.search||!target.pathname.endsWith('/'))continue;
   if(fs.existsSync(filename(target.pathname))&&!visited.has(target.pathname))queue.push(target.pathname);
  }
 }
 for(const url of contentPaths)assert(visited.has(url),`No static link path to ${url}`);
});

test('story metadata, structured data and social preview assets exist in the initial HTML',()=>{
 for(const url of contentPaths){
  const html=read(url);assert(!noindex(html),url);assert.equal(canonical(html),site.url+url);
  assert(/<title>[^<]+<\/title>/.test(html),url);assert(/<meta name="description" content="[^"\s]/.test(html),url);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(graph['@context'],'https://schema.org');
  const image=new URL(html.match(/<meta property="og:image" content="([^"]+)"/)[1]);
  assert(fs.existsSync(filename(image.pathname)),image.href);
  if(url.startsWith('/log/')){
   const story=graph['@graph'].find(node=>Array.isArray(node['@type'])&&node['@type'].includes('ShortStory'));
   assert.equal(story.url,site.url+url);assert(story.datePublished);
   assert(/class="body text">[\s\S]*?<p>/.test(html),url);
  }
 }
 const robots=read('/robots.txt');assert(robots.includes('Sitemap: '+site.url+'/sitemap.xml'));
 assert(!/Disallow: \/(?:\s|$)|Disallow: \/(?:log|case|archive)/m.test(robots));
});
