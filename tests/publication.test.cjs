const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {isPublished}=require('../lib/published');
const now=new Date('2026-11-30T12:00:00Z');
test('release boundary excludes drafts, future and invalid dates',()=>{
 assert.equal(isPublished({declassified:'2026-11-30'},now),true);
 for(const data of [{draft:true,declassified:'2026-01-01'},{declassified:'2026-12-01'},{declassified:'invalid'},{}])assert.equal(isPublished(data,now),false);
});
test('search entries correspond to generated pages and contain only released content',()=>{
 const entries=JSON.parse(fs.readFileSync('_site/search.json'));
 assert(entries.length>100);
 assert.equal(new Set(entries.map(e=>e.url)).size,entries.length);
 for(const e of entries){assert(e.title && e.text && e.file);assert(fs.existsSync(path.join('_site',e.url,'index.html')));assert(new Date(e.date)<=new Date());assert(!e.text.includes('---\nday:'));}
});
test('all generated internal page and asset links resolve',()=>{
 const root=path.resolve('_site'), missing=[];
 function walk(dir){for(const d of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,d.name);if(d.isDirectory())walk(f);else if(d.name.endsWith('.html')){
 const html=fs.readFileSync(f,'utf8');for(const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[^\"]*)"/g)){
 const rel=decodeURI(m[1]);let target=path.join(root,rel);if(rel.endsWith('/'))target=path.join(target,'index.html');if(!fs.existsSync(target))missing.push([path.relative(root,f),rel]);}
 }}}
 walk(root);assert.deepEqual(missing,[]);
});

test('homepage renders five distinct recent entries inside their own section',()=>{
 const html=fs.readFileSync('_site/index.html','utf8');
 const recent=html.split('<div class="recent-list">')[1].split('<aside class="log-sidebar">')[0];
 const urls=[...recent.matchAll(/<h3><a href="([^"]+)">/g)].map(m=>m[1]);
 const expected=JSON.parse(fs.readFileSync('_site/search.json')).slice(1,6).map(e=>e.url);
 assert.deepEqual(urls,expected);
 assert.equal((html.match(/class="story-card/g)||[]).length,5);
});
test('expedition badge and all six channel icons are preserved in the footer',()=>{
 const footer=fs.readFileSync('_site/index.html','utf8').split('<footer class="site-footer">')[1];
 assert(footer.includes('Expedition badge:'));
 for(const icon of ['tiktok','youtube','instagram','x','telegram','rss'])assert(footer.includes('href="#i-'+icon+'"'));
 assert(footer.includes('mailto:tarf.earth@gmail.com'));
 assert(footer.includes('href="/cats/"'));
});
