// Exercise the real private publisher against a disposable copy of this site.
// No git operations, channel flags, real queue or posting ledger are used by the copied publisher.
// node scripts/verify-publication.cjs /path/to/private/tools/publish_due.py
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const source = path.resolve(__dirname, '..');
const publisher = path.resolve(process.argv[2] || '');
assert(fs.existsSync(publisher) && path.basename(publisher) === 'publish_due.py', 'Provide the private publish_due.py path');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tarf-publication-check-'));
const site = path.join(temp, 'site'), buffer = path.join(temp, 'private/episodes/buffer');
const copiedTools = path.join(temp, 'private/tools'), manifest = path.join(temp, 'published.txt');
fs.cpSync(source, site, {recursive:true, filter:src => !['.git','node_modules','_site','.image-cache','.ux-review'].includes(path.basename(src))});
fs.symlinkSync(fs.realpathSync(path.join(source,'node_modules')),path.join(site,'node_modules'),'dir');
fs.mkdirSync(path.join(buffer,'media'),{recursive:true}); fs.mkdirSync(copiedTools,{recursive:true});
for(const name of ['publish_due.py','ledger.py']) fs.copyFileSync(path.join(path.dirname(publisher),name),path.join(copiedTools,name));
const clock=path.join(temp,'clock.cjs');
fs.writeFileSync(clock,`const RealDate=Date;const stamp=process.env.PUBLICATION_TEST_NOW;global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[stamp]));}static now(){return new RealDate(stamp).getTime();}};`);
const log = path.join(site,'content/log');
const entry=(id,date,extra='',body='A synthetic observation used only in the isolated publication check.') => `---\nday: ${id}\nrubric: FIELD NOTE\nlevel: 2\nfile: TL-${id}\ntopic: Publication check ${id}\ndeclassified: ${date}\n${extra}---\n${body}\n`;
for(const [id,date,extra] of [[9001,'2026-11-30',''],[9002,'2026-12-01','illustration: tl-9002-illustration.jpg\n'],[9003,'2026-12-01','plate: tl-9003-plate.jpg\n'],[9004,'2026-12-02',''],[9005,'2026-11-30','draft: true\n'],[9006,'2026-11-30','shelved: 2026-11-29\n']]){
 assert(!fs.existsSync(path.join(log,`tl-${id}.md`)),`Fixture collides with TL-${id}`);
 fs.writeFileSync(path.join(buffer,`tl-${id}.md`),entry(id,date,extra));
}
// This entry gets its topic from a case, using the publisher's existing topic gate.
const inherited=path.join(buffer,'tl-9002.md'); fs.writeFileSync(inherited,fs.readFileSync(inherited,'utf8').replace('topic: Publication check 9002\n',''));
const casesPath=path.join(site,'_data/cases.json'),cases=JSON.parse(fs.readFileSync(casesPath));
cases['publication-check']={subject:'Publication check',topic:'Publication check',fragments:['tl-9002','tl-9004','tl-9901','tl-9902']};
fs.writeFileSync(casesPath,JSON.stringify(cases,null,2));
for(const name of ['tl-9002-illustration.jpg','tl-9002-og.jpg','tl-9003-plate.jpg','tl-9003-og.jpg','tl-9002-1x1.jpg']) fs.copyFileSync(path.join(source,'assets/img/hero-earth.jpg'),path.join(buffer,'media',name));
// Independently exercise the site boundary if an unpublished file is present in the checkout.
fs.writeFileSync(path.join(log,'tl-9901.md'),entry(9901,'2026-11-30','draft: true\n'));
fs.writeFileSync(path.join(log,'tl-9902.md'),entry(9902,'2099-01-01'));
const checks=[];
const run=(command,args,options={})=>{
 try{return execFileSync(command,args,{cwd:site,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:12*1024*1024,...options});}
 catch(error){fs.writeFileSync(path.join(temp,'failure.log'),String(error.stdout||'')+'\n'+String(error.stderr||''));throw Error(`${command} failed. Details: ${path.join(temp,'failure.log')}`);}
};
const publish=date=>{
 const output=run('python3',[path.join(copiedTools,'publish_due.py'),'--buffer',buffer,'--target',log,'--date',date,'--defer-post','--manifest',manifest],{env:{PATH:process.env.PATH,HOME:process.env.HOME,PYTHONDONTWRITEBYTECODE:'1'}});
 fs.writeFileSync(path.join(temp,`publisher-${date}.log`),output);
 return fs.readFileSync(manifest,'utf8').trim().split('\n').filter(Boolean).sort();
};
const read=file=>fs.readFileSync(path.join(site,'_site',file),'utf8');
const build=(date,expected)=>{
 fs.rmSync(path.join(site,'_site'),{recursive:true,force:true});
 const env={...process.env,LOCAL_PREVIEW:'1',PUBLICATION_TEST_NOW:date+'T12:00:00Z',NODE_OPTIONS:`--require=${clock}`};
 fs.writeFileSync(path.join(temp,`build-${date}.log`),run('npm',['run','build:local'],{env}));
 fs.writeFileSync(path.join(temp,`tests-${date}.log`),run('npm',['test'],{env}));
 const index=JSON.parse(read('search.json'));
 for(const id of expected){
  assert(index.some(e=>e.file===`TL-${id}`));assert(read(`log/tl-${id}/index.html`).includes('synthetic observation'));
  for(const file of ['index.html','feed.xml','sitemap.xml']) assert(read(file).includes(`/log/tl-${id}/`),`${id} absent from ${file}`);
 }
 for(const id of [9001,9002,9003,9004,9005,9006,9901,9902].filter(id=>!expected.includes(id))){
  assert(!index.some(e=>e.file===`TL-${id}`));assert(!fs.existsSync(path.join(site,`_site/log/tl-${id}/index.html`)));
  for(const file of ['index.html','feed.xml','sitemap.xml'])assert(!read(file).includes(`/log/tl-${id}/`),`${id} leaked into ${file}`);
 }
 const catalog=JSON.parse(read('case-index.json')),item=catalog.find(c=>c.key==='publication-check');
 const count=expected.filter(id=>[9002,9004].includes(id)).length;
 if(count)assert.equal(item.count,count);else assert(!item);
 checks.push({date,publishedFixtures:expected,siteTests:'passed'});
 console.log(`PASS ${date}: ${expected.length} fixtures across pages, home, search, feed, sitemap; site tests passed`);
};
try {
 assert.deepEqual(publish('2026-11-30'),['tl-9001']);build('2026-11-30',[9001]);
 assert(!fs.existsSync(path.join(log,'tl-9002.md')));
 assert.deepEqual(publish('2026-12-01'),['tl-9002','tl-9003']);build('2026-12-01',[9001,9002,9003]);
 for(const name of ['tl-9002-illustration.jpg','tl-9003-plate.jpg'])assert(fs.existsSync(path.join(site,'assets/fragments',name)));
 assert(!fs.existsSync(path.join(site,'assets/fragments/tl-9002-1x1.jpg')));
 const index=JSON.parse(read('search.json'));for(const id of [9002,9003]) assert(index.find(e=>e.file===`TL-${id}`).thumbnail);
 assert(!index.find(e=>e.file==='TL-9001').thumbnail);
 const before=fs.readFileSync(path.join(log,'tl-9001.md'),'utf8');
 fs.appendFileSync(path.join(buffer,'tl-9001.md'),'This private edit must not overwrite an already published entry.\n');
 assert.deepEqual(publish('2026-12-01'),[]);assert.equal(fs.readFileSync(path.join(log,'tl-9001.md'),'utf8'),before);
 console.log('PASS repeated run: empty manifest, no overwrite, no duplicate publication');
 assert.deepEqual(publish('2026-12-02'),['tl-9004']);build('2026-12-02',[9001,9002,9003,9004]);
 assert(!fs.existsSync(path.join(temp,'private/episodes/posted.tsv')));
 console.log('PASS no posting ledger created; no channel flags or production targets used');
 fs.writeFileSync(path.join(temp,'result.json'),JSON.stringify({checks,repeatSafe:true,mediaCopied:true,noChannelCalls:true},null,2));
 console.log('Artifacts:',temp);
} catch(error){ console.error('FAIL; inspect:',temp); throw error; }
