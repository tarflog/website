const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');

test('the real base layout renders safely when an unpublished page has no URL',()=>{
 const root=path.resolve(__dirname,'..');
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'tarf-unpublished-layout-'));
 try{
  fs.mkdirSync(path.join(temp,'_includes'));fs.mkdirSync(path.join(temp,'_data'));
  for(const name of ['base.njk','search-dialog.njk'])fs.copyFileSync(path.join(root,'_includes',name),path.join(temp,'_includes',name));
  fs.copyFileSync(path.join(root,'_data/site.json'),path.join(temp,'_data/site.json'));
  // Only image generation is stubbed; the production base template is rendered unchanged.
  fs.writeFileSync(path.join(temp,'eleventy.config.cjs'),`module.exports=cfg=>{
   cfg.addAsyncShortcode('picture',async()=> '');
   cfg.addFilter('assetExists',()=>false);
   cfg.addFilter('isoDate',d=>new Date(d).toISOString().slice(0,10));
   cfg.addCollection('log',()=>[]);
   return {htmlTemplateEngine:'njk'};
  };`);
  fs.writeFileSync(path.join(temp,'unpublished.njk'),'---\nlayout: base.njk\npermalink: false\nfile: TL-9901\ntitle: Unpublished fixture\ndeclassified: 2099-01-01\n---\n<main>Not published</main>');
  fs.writeFileSync(path.join(temp,'public.njk'),'---\nlayout: base.njk\npermalink: /check/\n---\n<main>Build still completes</main>');
  const cli=path.join(root,'node_modules/@11ty/eleventy/cmd.cjs');
  execFileSync(process.execPath,[cli,'--config=eleventy.config.cjs'],{cwd:temp,stdio:'pipe',timeout:30000});
  assert(fs.existsSync(path.join(temp,'_site/check/index.html')));
  assert(!fs.existsSync(path.join(temp,'_site/unpublished/index.html')));
 } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
