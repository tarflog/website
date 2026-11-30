(() => {
  document.documentElement.classList.add('js');
  const theme = document.querySelector('.theme-button');
  const updateTheme = () => { const dark = document.documentElement.dataset.theme === 'night'; theme.textContent = dark ? 'Paper mode' : 'Night mode'; theme.setAttribute('aria-label', `${dark ? 'Paper mode' : 'Night mode'} — switch to ${dark ? 'light' : 'dark'} reading theme`); document.querySelector('meta[name="theme-color"]').content = dark ? '#0b1016' : '#eeece5'; };
  theme.hidden = false; updateTheme();
  theme.addEventListener('click', () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'night' ? 'paper' : 'night'; try {localStorage.setItem('tarf-reading-mode', document.documentElement.dataset.theme);} catch {} updateTheme(); });
  const menu = document.querySelector('.menu-button'), nav = document.querySelector('#site-nav');
  const narrow = matchMedia('(max-width:760px)');
  const closeMenu = () => {nav.classList.remove('open'); menu.setAttribute('aria-expanded','false');};
  const sizeMenu = () => {menu.hidden = !narrow.matches; if (!narrow.matches) closeMenu();};
  sizeMenu(); narrow.addEventListener('change',sizeMenu);
  menu.addEventListener('click', () => { const open = nav.classList.toggle('open'); menu.setAttribute('aria-expanded',String(open)); });
  document.addEventListener('keydown', e => {if(e.key==='Escape' && nav.classList.contains('open')) { closeMenu(); menu.focus(); }});
  const form = document.querySelector('#archive-search'); if (!form) return;
  const topic = document.querySelector('#topic-filter'), query = document.querySelector('#query'), results = document.querySelector('#search-results'), defaultView = document.querySelector('#archive-default'), status = document.querySelector('#result-status'), list = document.querySelector('#results-list'), pages = document.querySelector('#result-pages');
  form.hidden = false;
  let indexPromise, generation = 0;
  const load = () => indexPromise || (indexPromise = fetch(new URL('search.json', new URL('../../', location.href))).then(r => {if(!r.ok) throw Error('index');return r.json();}).catch(e=>{indexPromise=null;throw e;}));
  const text = (tag, content, cls) => {const e=document.createElement(tag);e.textContent=content;if(cls)e.className=cls;return e;};
  const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
  const render = async () => {
    const run = ++generation, params = new URLSearchParams(location.search), q = params.get('q') || '', selectedTopic = params.get('topic') || '';
    topic.value = selectedTopic;
    query.value=q; list.replaceChildren(); pages.replaceChildren();
    const searching=!!(q.trim() || selectedTopic); results.hidden=!searching; defaultView.hidden=searching; if(!searching) return;
    status.textContent='Searching the log…';
    try {
      const data=await load(); if(run!==generation)return;
      const terms=normalize(q).trim().split(/\s+/).filter(Boolean), number=normalize(q).replace(/[^a-z0-9]/g,'');
      const matches=data.filter(e=>!selectedTopic || e.cases.includes(selectedTopic)).map(e=>{const title=normalize(e.title), body=normalize(e.text), file=normalize(e.file); const exact=file.replace(/[^a-z0-9]/g,'')===number;
        return {e,score:exact?1000:terms.every(t=>(title+' '+body+' '+file).includes(t))?10+terms.filter(t=>title.includes(t)).length*20:0};}).filter(x=>x.score).sort((a,b)=>b.score-a.score);
      const count=matches.length, total=Math.max(1,Math.ceil(count/20)), requested=Number(params.get('page'))||1, current=Math.min(total,Math.max(1,Math.floor(requested)));
      const label=q ? `“${q}”` : 'this topic';
      status.textContent=count?`${count} ${count===1?'entry':'entries'} found for ${label}. Page ${current} of ${total}.`:`No entries found for ${label}. Try a shorter phrase or a file number, or clear the search to browse topics.`;
      for(const {e} of matches.slice((current-1)*20,current*20)) {const article=text('article','','result'), meta=text('p',`${e.file} · ${e.date}`,'eyebrow'), h=text('h2',''), a=text('a',e.title); a.href=e.url;h.append(a);const first=normalize(e.text).indexOf(terms[0] || ''), start=Math.max(0,first-65), excerpt=(start?'…':'')+e.text.slice(start,start+220)+(e.text.length>start+220?'…':''); article.append(meta,h,text('p',excerpt));list.append(article);}
      for(const [label,n] of [['Previous page',current-1],['Next page',current+1]])if(n>=1&&n<=total){const a=text('a',label,'button secondary'), url=new URL(location.href);url.searchParams.set('page',n);a.href=url;a.addEventListener('click',e=>{e.preventDefault();history.pushState(null,'',url);render();results.scrollIntoView();});pages.append(a);}
    } catch {if(run===generation)status.textContent='Search could not load. Submit again to retry, or clear the search and browse the topic archive.';}
  };
  form.addEventListener('submit',e=>{e.preventDefault();const url=new URL(location.href);url.search='';if(query.value.trim())url.searchParams.set('q',query.value.trim());if(topic.value)url.searchParams.set('topic',topic.value);history.pushState(null,'',url);render();});
  topic.addEventListener('change',()=>form.requestSubmit());
  document.querySelector('#clear-search').addEventListener('click',()=>{history.pushState(null,'',location.pathname);render();query.focus();});
  window.addEventListener('popstate',render);window.addEventListener('pageshow',e=>{if(e.persisted)render();});
  if(new URLSearchParams(location.search).get('view')==='entries')location.replace(new URL('entries/',location.href));else render();
})();
