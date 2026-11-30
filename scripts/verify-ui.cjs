// Run against the local build with Playwright supplied by the host environment.
// PLAYWRIGHT_MODULE=/path/to/playwright node scripts/verify-ui.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = process.env.UI_ORIGIN || 'http://127.0.0.1:4173';
const output = path.resolve(process.env.UI_ARTIFACTS || '.ux-review');
fs.mkdirSync(output, { recursive: true });
const checks = [], errors = [];
async function check(name, work) {
  try { await work(); checks.push({ name, status: 'passed' }); console.log('PASS:', name); }
  catch (error) { checks.push({ name, status: 'failed', error: error.message }); throw error; }
}
(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROMIUM_CHANNEL || 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', error => errors.push(error.message));
  const go = route => page.goto(origin + route);
  const stable = async () => page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(animation => animation.effect.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})));
  });
  const screenshot = async name => {
    // A fresh surface avoids Chromium full-page compositing artefacts after repeated viewport changes.
    const capture = await browser.newPage({ viewport: page.viewportSize() });
    const theme = await page.locator('html').getAttribute('data-theme');
    await capture.addInitScript(value => localStorage.setItem('tarf-reading-mode', value), theme);
    await capture.goto(page.url());
    await capture.evaluate(async () => {
      for (const image of document.images) image.loading = 'eager';
      await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await capture.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
    await capture.close();
  };
  try {
    await check('Homepage: one destination per card; curated selection is optional', async () => {
      await go('/');
      assert.equal(await page.locator('#site-nav a').count(), 3);
      for (const selector of ['.featured-fragment', '.story-card']) {
        assert(await page.locator(selector).evaluateAll(cards => cards.every(card => card.tagName === 'A' && !card.querySelector('a,button'))));
      }
      await page.locator('.featured-fragment').click();
      assert(page.url().includes('/log/'));
      await page.getByRole('link', { name: 'Back to the log', exact: true }).click();
      await page.waitForURL(origin + '/');
      await page.locator('.first-visit').getByRole('link', { name: 'View the selection' }).click();
      assert.equal(await page.locator('.starter-entry').count(), 3);
      assert.equal(await page.locator('.starter-entries a a').count(), 0);
      await page.getByRole('link', { name: 'Dogs', exact: true }).click();
      await page.waitForURL('**/log/tl-0619/');
      const photoY = await page.locator('.reading-body .photo-record').evaluate(element => element.getBoundingClientRect().top);
      const followY = await page.locator('.continue-reading').evaluate(element => element.getBoundingClientRect().top);
      assert(photoY < followY);
    });
    await check('Search, relevance, filtering, pagination, and return to reading position', async () => {
      await go('/archive/?q=Biscuit');
      await page.locator('#results-list h2').first().waitFor();
      assert.equal(await page.locator('#results-list h2').first().innerText(), 'Biscuit and the stick');
      await page.locator('#topic-filter').selectOption('pyramids');
      await page.waitForFunction(() => document.querySelector('#result-status').textContent.startsWith('No entries'));
      await page.getByRole('button', { name: 'Reset filters' }).click();
      assert(await page.locator('#archive-default').isVisible());
      await go('/archive/?q=the');
      await page.locator('#results-list h2').first().waitFor();
      const choice = page.locator('#results-list .archive-entry-link').nth(8);
      await choice.scrollIntoViewIfNeeded();
      const position = await page.evaluate(() => scrollY);
      await choice.click();
      await page.locator('.adjacent a').first().click();
      await page.getByRole('link', { name: 'Back to search results', exact: true }).click();
      await page.waitForURL('**/archive/?q=the');
      await page.waitForFunction(y => Math.abs(scrollY - y) < 5, position);
      await page.locator('#result-pages').getByRole('link', { name: 'Next page' }).click();
      await page.waitForFunction(() => document.activeElement.id === 'result-status');
      assert.equal(await page.locator('#results-list .result').count(), 20);
      await page.reload();
      await page.waitForFunction(() => document.querySelector('#result-status').textContent.includes('page 2'));
    });
    await check('Archive refinements: independent filters, page jumps, previews and match highlighting', async () => {
      await go('/archive/?q=star&sort=oldest');
      await page.locator('#results-list h2').first().waitFor();
      assert(await page.locator('#results-list mark').count() > 0);
      assert(await page.locator('#results-list img').count() > 0);
      assert(await page.locator('#results-list .archive-entry-link').evaluateAll(links => links.every(link => !link.querySelector('a,button'))));
      assert(await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return new Set(ids).size === ids.length; }));
      await page.locator('#query').fill('the');
      await page.locator('#archive-search').getByRole('button', {name:'Search',exact:true}).click();
      await page.waitForFunction(() => document.querySelector('#result-status').textContent.includes('for “the”'));
      assert.equal(await page.locator('#sort-order').inputValue(), 'oldest');
      const lastPage = page.locator('#result-pages .page-numbers a').last();
      const destination = await lastPage.getAttribute('href'); await lastPage.click();
      await page.waitForURL(destination);
      await page.waitForFunction(() => document.activeElement.id === 'result-status');
      assert(await page.locator('#results-list .archive-entry').count() <= 20);
      await page.getByRole('button', {name:'Remove Search: the',exact:true}).click();
      await page.waitForFunction(() => document.querySelector('#results-list h2'));
      assert.equal(new URL(page.url()).searchParams.get('sort'), 'oldest');
      assert(!new URL(page.url()).searchParams.has('page'));
      await page.getByRole('button', {name:'Remove Oldest published',exact:true}).click();
      assert(await page.locator('#archive-default').isVisible());
      await page.setViewportSize({width:390,height:844});
      await go('/archive/?q=the&topic=pyramids');
      await page.locator('#results-list h2').first().waitFor();
      await page.getByRole('button', {name:'Remove Pyramids of Giza (3)',exact:true}).click();
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY');
      assert.equal(new URL(page.url()).searchParams.get('q'), 'the');
      await page.setViewportSize({width:1440,height:1000});
    });
    await check('SEO: filter states are noindex; clearing them restores an indexable archive', async () => {
      await go('/archive/?q=Biscuit');
      await page.locator('#results-list h2').first().waitFor();
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow');
      await page.getByRole('button', {name:'Reset filters',exact:true}).click();
      assert.equal(await page.locator('meta[name="robots"]').count(), 0);
      await page.goBack();
      await page.waitForFunction(() => document.querySelector('meta[name="robots"]')?.content === 'noindex,follow');
      await go('/archive/entries/2/');
      assert.equal(await page.locator('meta[name="robots"]').count(), 0);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://tarflog.com/archive/entries/2/');
      await go('/archive/?page=2');
      await page.locator('#results-list h2').first().waitFor();
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow');
      await go('/archive/?utm_source=example');
      assert.equal(await page.locator('meta[name="robots"]').count(), 0);
      await go('/archive/cases/?q=Antarctica');
      await page.locator('#case-result-list h2').waitFor();
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow');
      await page.getByRole('button', {name:'Reset',exact:true}).click();
      assert.equal(await page.locator('meta[name="robots"]').count(), 0);
    });
    await check('Case directory uses the same title as the opened case; reading links are unique', async () => {
      await go('/archive/cases/?q=Antarctica');
      await page.locator('#case-result-list h2').waitFor();
      const title = await page.locator('#case-result-list h2').innerText();
      await page.locator('#case-result-list a').click();
      assert.equal(await page.locator('h1').innerText(), title);
      assert.equal(await page.locator('table.registry a').count(), 6);
      await page.locator('table.registry a').first().click();
      const urls = await page.locator('.continue-reading a[href*="/log/"]').evaluateAll(links => links.map(link => link.href));
      assert.equal(urls.length, new Set(urls).size);
    });
    await check('Keyboard: skip link, mobile menu entry, Escape, modal focus and return', async () => {
      await page.setViewportSize({ width: 390, height: 844 }); await go('/');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
      await page.getByRole('button', { name: 'Menu', exact: true }).focus();
      await page.keyboard.press('Enter');
      assert(await page.evaluate(() => !!document.activeElement.closest('#site-nav')));
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.activeElement.className), 'menu-button');
      await page.getByRole('link', { name: 'Search the log', exact: true }).click();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'quick-query');
      await page.locator('#quick-query').fill('TL1488');
      await page.locator('.quick-result-list a').first().waitFor();
      for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); assert(await page.evaluate(() => !document.hasFocus() || !!document.activeElement.closest('dialog'))); }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement.hasAttribute('data-open-search'));
    });
    await check('Search failure has a usable recovery path', async () => {
      const failure = await browser.newPage();
      await failure.route('**/search.json', route => route.fulfill({ status: 503, body: 'Unavailable' }));
      await failure.goto(origin + '/archive/?q=Biscuit');
      await failure.waitForFunction(() => document.querySelector('#result-status').textContent.includes('could not load'));
      await failure.unroute('**/search.json');
      await failure.locator('#archive-search').getByRole('button', { name: 'Search', exact: true }).click();
      await failure.locator('#results-list h2').first().waitFor();
      await failure.close();
    });
    const routes = ['/', '/start/', '/archive/', '/archive/cases/', '/log/tl-0205/', '/log/tl-0619/', '/case/pyramids/', '/subject/', '/channels/', '/cats/', '/404.html'];
    await check('All page types: reflow, heading and active navigation at 320–1440 px', async () => {
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of routes) {
          await go(route);
          assert.equal(await page.locator('main').count(), 1, route);
          assert.equal(await page.locator('h1').count(), 1, route);
          assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${route} overflows at ${width}`);
          assert(await page.locator('#site-nav [aria-current]').count() <= 1, route);
        }
      }
    });
    await check('200% text: headings and controls remain inside 320/390 px viewport', async () => {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of routes) {
          await go(route); await page.addStyleTag({ content: 'html {font-size:200% !important}' });
          await stable();
          assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `200% text: ${route} overflows at ${width}`);
          const clipped = await page.locator('h1,h2,a,button,input,select').evaluateAll(elements => elements.filter(element => element.checkVisibility() && element.getBoundingClientRect().width && (element.getBoundingClientRect().right > innerWidth + 1 || element.getBoundingClientRect().left < -1)).map(element => element.textContent.trim().slice(0, 50)));
          assert.deepEqual(clipped, [], `200% text: ${route} at ${width}`);
        }
      }
    });
    await check('Motion preferences, pause control, and reading theme persist', async () => {
      await go('/');
      assert.equal(await page.locator('.caret').evaluate(element => getComputedStyle(element).animationName), 'terminal-blink');
      await page.getByRole('button', { name: 'Pause animation' }).click();
      await page.reload(); assert.equal(await page.locator('.caret').evaluate(element => getComputedStyle(element).animationName), 'none');
      await page.getByRole('button', { name: 'Resume animation' }).click();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await page.locator('.caret').evaluate(element => getComputedStyle(element).animationName), 'none');
      assert.equal(await page.locator('.star-dot').evaluate(element => getComputedStyle(element).animationName), 'none');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.getByRole('button', { name: 'Paper mode — switch to light reading theme' }).click();
      await go('/archive/'); assert.equal(await page.locator('html').getAttribute('data-theme'), 'paper');
      await page.setViewportSize({ width: 1440, height: 1000 }); await screenshot('paper-archive');
      await page.getByRole('button', { name: 'Night mode — switch to dark reading theme' }).click();
    });
    await check('Without JavaScript: archive, case pages and selection remain navigable', async () => {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
      const plain = await context.newPage(); await plain.goto(origin + '/archive/');
      assert(await plain.locator('#site-nav').isVisible());
      await plain.getByRole('link', { name: 'Next page', exact: true }).click();
      assert(plain.url().endsWith('/archive/entries/2/'));
      await plain.goto(origin + '/archive/cases/'); await plain.getByRole('link', { name: 'Next page', exact: true }).click();
      assert(plain.url().endsWith('/archive/cases/2/')); await context.close();
    });
    await check('Rendered evidence for visual inspection', async () => {
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const [name, route] of [['home', '/'], ['selection', '/start/'], ['entry', '/log/tl-0619/'], ['case', '/case/pyramids/'], ['subject', '/subject/'], ['follow', '/channels/'], ['registry', '/archive/'], ['cases', '/archive/cases/']]) {
          await go(route);
          await page.evaluate(async () => { for (const image of document.images) image.loading = 'eager'; await Promise.all([...document.images].map(image => image.decode().catch(() => {}))); });
          await screenshot(name + '-' + width);
        }
      }
      assert.deepEqual(errors, []);
    });
  } finally {
    fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify({ checks, pageErrors: errors }, null, 2));
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
