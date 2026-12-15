// Search-metadata tests.
//
// The level pages are one HTML file, told apart by a query parameter, so
// their canonical link and structured data are built at render time —
// invisible to any check that only reads the HTML file.
//
// Run:  ./tests/run.sh

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8299';

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; failures.push(name); console.log(`  ✗ ${name}${detail ? '\n      ' + detail : ''}`); }
}

const canonical = page => page.evaluate(() => {
  const els = document.querySelectorAll('link[rel="canonical"]');
  return { count: els.length, href: els.length ? els[0].href : null };
});

const jsonLd = page => page.evaluate(() =>
  Array.prototype.flatMap.call(document.querySelectorAll('script[type="application/ld+json"]'), el => {
    try {
      const data = JSON.parse(el.textContent);
      return data['@graph'] || [data];
    } catch (e) { return [{ __parseError: el.textContent.slice(0, 120) }]; }
  }));

// The content, read the same way the sitemap generator reads it.
function content() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8');
  const load = new Function('window', 'document', 'localStorage', 'console',
    src + '\n;return { SITE_ORIGIN, LEVELS, levelHref };');
  return load({}, {}, null, { warn() {} });
}

async function run() {
  const { SITE_ORIGIN, LEVELS, levelHref } = content();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();

  // ---- 1. The homepage points at the address data.js publishes.
  {
    console.log('\n1. Homepage');
    await page.goto(BASE + '/');
    const c = await canonical(page);
    check('one canonical, on SITE_ORIGIN', c.count === 1 && c.href === SITE_ORIGIN, JSON.stringify(c));
    const og = await page.getAttribute('meta[property="og:url"]', 'content');
    check('og:url matches it', og === SITE_ORIGIN, og);
    await page.waitForTimeout(150);
    const ld = await jsonLd(page);
    const org = ld.find(x => x['@type'] === 'Organization' && x.sameAs);
    check('describes the organisation', org && org.url === SITE_ORIGIN && org.name === 'AthLean Fast');
    check('with its Instagram, contact and founder', org && org.sameAs.some(u => /instagram\.com/.test(u))
      && org.email && org.telephone && org.founder && ld.some(x => x['@type'] === 'Person' && x['@id'] === org.founder['@id']),
      JSON.stringify(org && { sameAs: org.sameAs, founder: org.founder }));
    check('and the website itself', ld.some(x => x['@type'] === 'WebSite' && x.url === SITE_ORIGIN));
  }

  // ---- 2. Every level page describes itself.
  {
    console.log('\n2. Level pages');
    for (const l of LEVELS) {
      await page.goto(`${BASE}/${levelHref(l.id)}`);
      await page.waitForTimeout(120);
      const c = await canonical(page);
      const plan = (await jsonLd(page)).find(x => x['@type'] === 'ExercisePlan');
      const ok = c.count === 1 && c.href === SITE_ORIGIN + levelHref(l.id)
        && plan && plan.name.includes(l.name.sr)
        && plan.url === SITE_ORIGIN + levelHref(l.id)
        && typeof plan.image === 'string' && plan.image.startsWith(SITE_ORIGIN);
      check(l.name.sr, ok, `canonical=${JSON.stringify(c)} plan=${JSON.stringify(plan)}`);
      const title = await page.title();
      check(`${l.name.sr}: the title names the level`, title.includes(l.name.sr), title);
      const ld = await jsonLd(page);
      const video = ld.find(x => x['@type'] === 'VideoObject');
      check(`${l.name.sr}: its clip is described for video search`, video
        && video.contentUrl === SITE_ORIGIN + l.video && video.duration === 'PT' + l.videoSeconds + 'S'
        && /^\d{4}-\d\d-\d\dT/.test(video.uploadDate) && video.thumbnailUrl.length > 0
        && plan.video && plan.video['@id'] === video['@id'], JSON.stringify(video));
      const crumbs = ld.find(x => x['@type'] === 'BreadcrumbList');
      check(`${l.name.sr}: breadcrumbs lead back home`, crumbs && crumbs.itemListElement.length === 2
        && crumbs.itemListElement[0].item === SITE_ORIGIN);
    }
  }

  // ---- 3. The sitemap lists every page, and nothing that does not exist.
  {
    console.log('\n3. sitemap.xml and robots.txt');
    const xml = fs.readFileSync(path.join(__dirname, '..', 'sitemap.xml'), 'utf8');
    const locs = (xml.match(/<loc>(.*?)<\/loc>/g) || []).map(m => m.replace(/<\/?loc>/g, ''));
    const expected = [
      SITE_ORIGIN,
      ...LEVELS.map(l => SITE_ORIGIN + levelHref(l.id)),
    ];
    check(`lists all ${expected.length} pages`, locs.length === expected.length, `found ${locs.length}`);
    const missing = expected.filter(u => !locs.includes(u));
    check('nothing is missing (run node tools-sitemap.js)', missing.length === 0, missing.join(', '));
    const extra = locs.filter(u => !expected.includes(u));
    check('nothing points at a page that does not exist', extra.length === 0, extra.join(', '));
    const robots = fs.readFileSync(path.join(__dirname, '..', 'robots.txt'), 'utf8');
    check('robots.txt points at the sitemap', robots.includes('Sitemap: ' + SITE_ORIGIN + 'sitemap.xml'));
    const videos = (xml.match(/<video:content_loc>(.*?)<\/video:content_loc>/g) || []).length;
    check('every level clip is in it as a video', videos === LEVELS.filter(l => l.video).length, `found ${videos}`);
  }

  // ---- 3b. Locked down, and nothing leaves the site but what has to.
  {
    console.log('\n3b. Security and the app manifest');
    for (const url of ['/', '/' + levelHref(LEVELS[0].id), '/nema-ovoga', '/privatnost']) {
      const p = await browser.newPage();
      const outside = [];
      await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective)); });
      p.on('request', r => { const h = new URL(r.url()).host; if (h !== new URL(BASE).host) outside.push(h); });
      await p.goto(BASE + url, { waitUntil: 'load' });
      await p.waitForTimeout(400);
      const csp = await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content').catch(() => null);
      check(`${url}: a Content-Security-Policy that forbids outside scripts and plugins`,
        !!csp && /default-src 'self'/.test(csp) && /object-src 'none'/.test(csp) && !/script-src[^;]*'unsafe-inline'/.test(csp), csp);
      const inline = await p.$$eval('script:not([src])', els => els.filter(e => !e.type || /javascript|module/.test(e.type)).map(e => e.textContent));
      const crypto = require('crypto');
      const unlisted = inline.filter(code => !csp.includes("'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'"));
      check(`${url}: an inline script runs only by its hash in the policy`, unlisted.length === 0, `${unlisted.length} not listed`);
      check(`${url}: nothing is blocked by it`, (await p.evaluate(() => window.__csp)).length === 0, JSON.stringify(await p.evaluate(() => window.__csp)));
      check(`${url}: no request leaves the site (fonts are served from it)`, outside.length === 0, outside.join(', '));
      await p.close();
    }
    // The contact links are written into the HTML too (for search engines and
    // visitors without JavaScript); they must say what data.js says.
    const CONTACT = new Function(fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8') + '\n;return CONTACT;')();
    for (const pageFile of ['index.html', 'nivo.html']) {
      const html = fs.readFileSync(path.join(__dirname, '..', pageFile), 'utf8');
      const links = [...html.matchAll(/<a href="([^"]*)" data-contact="(phone|email|instagram)"[^>]*>([^<]*)<\/a>/g)];
      const want = { phone: ['tel:' + CONTACT.phoneHref, CONTACT.phone], email: ['mailto:' + CONTACT.email, CONTACT.email],
        instagram: [CONTACT.instagram.url, CONTACT.instagram.handle] };
      const wrong = links.filter(([, href, kind, text]) => href !== want[kind][0] || text !== want[kind][1]);
      check(`${pageFile}: contact links in the HTML match data.js`, links.length >= 3 && wrong.length === 0,
        wrong.map(w => w[0]).join(' '));
    }
    for (const pageFile of ['index.html', 'nivo.html']) {
      const html = fs.readFileSync(path.join(__dirname, '..', pageFile), 'utf8');
      check(`${pageFile}: links to the privacy policy`, /href="privatnost"/.test(html));
    }
    const priv = await browser.newPage();
    const privRes = await priv.goto(BASE + '/privatnost');
    const privText = await priv.textContent('main');
    check('the privacy policy is there and names who handles the data and how to reach them',
      privRes.status() === 200 && /Rukovalac podacima/.test(privText) && /markosima14@gmail\.com/.test(privText));
    await priv.close();
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site.webmanifest'), 'utf8'));
    const icons = manifest.icons.filter(i => fs.existsSync(path.join(__dirname, '..', i.src)));
    check('the app manifest names the site and its icons exist', manifest.name === 'AthLean Fast'
      && icons.length === manifest.icons.length && manifest.icons.some(i => i.purpose === 'maskable'));
    const sec = fs.readFileSync(path.join(__dirname, '..', '.well-known', 'security.txt'), 'utf8');
    const expires = new Date((sec.match(/^Expires: (.*)$/m) || [])[1]);
    check('security.txt has a contact and has not expired', /^Contact: mailto:/m.test(sec) && expires > new Date(), String(expires));
  }

  // ---- 3c. Cloudflare's _headers: a file cached forever must only ever be
  //          asked for under a content stamp (?v=), or visitors keep an old copy.
  {
    console.log('\n3c. Caching headers');
    const root = path.join(__dirname, '..');
    const headers = fs.readFileSync(path.join(root, '_headers'), 'utf8');
    const forever = [...headers.matchAll(/^(\/[\w.-]+\.(?:css|js))\n\s+Cache-Control:[^\n]*immutable/gm)].map(m => m[1].slice(1));
    const pages = fs.readdirSync(root).filter(f => f.endsWith('.html'));
    const unstamped = [];
    for (const page of pages) {
      const html = fs.readFileSync(path.join(root, page), 'utf8');
      for (const m of html.matchAll(/(?:src|href)="([\w.-]+\.(?:css|js))(\?v=[0-9a-f]{8})?"/g)) {
        if (!m[2]) unstamped.push(`${page}: ${m[1]}`);
      }
    }
    const used = new Set(pages.flatMap(page =>
      [...fs.readFileSync(path.join(root, page), 'utf8').matchAll(/(?:src|href)="([\w.-]+\.(?:css|js))\?v=/g)].map(m => m[1])));
    check('every stylesheet and script a page loads carries a ?v= stamp', unstamped.length === 0, unstamped.join(', '));
    check('each of them is cached forever, and nothing else is', forever.length === used.size && forever.every(f => used.has(f)),
      `cached: ${forever.join(' ')} | loaded: ${[...used].join(' ')}`);
    check('security headers apply to every page', /^\/\*\n(?:\s+.+\n)*\s+X-Content-Type-Options: nosniff/m.test(headers)
      && /Strict-Transport-Security/.test(headers) && /frame-ancestors 'none'/.test(headers)
      && /Cross-Origin-Opener-Policy: same-origin/.test(headers));
  }

  // ---- 3d. Cloudflare's visitor statistics: Cloudflare adds its script to
  //          every HTML page it serves. The policy must let it run on the
  //          public pages, and keep it off the morning check page, so Marko's
  //          phone is not counted as a visitor.
  {
    console.log('\n3d. Cloudflare visitor statistics');
    const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js/vtest';
    const cases = [
      ['/', true], ['/' + levelHref(LEVELS[0].id), true], ['/privatnost', true], ['/nema-ovoga', true], ['/provjera', false]
    ];
    for (const [url, allowed] of cases) {
      const p = await browser.newPage();
      await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.blockedURI)); });
      // As Cloudflare does it: the tag goes in just before </body>.
      await p.route(BASE + url, async route => {
        const res = await route.fetch();
        const html = (await res.text()).replace('</body>',
          `<script type="module" src="${BEACON}" data-cf-beacon='{"token":"test"}' crossorigin="anonymous"></script></body>`);
        await route.fulfill({ response: res, body: html });
      });
      await p.route('https://static.cloudflareinsights.com/**', route =>
        route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'window.__beacon = true;' }));
      await p.goto(BASE + url, { waitUntil: 'load' });
      await p.waitForTimeout(300);
      const ran = await p.evaluate(() => window.__beacon === true);
      const blocked = (await p.evaluate(() => window.__csp)).filter(u => u.includes('cloudflareinsights'));
      if (allowed) check(`${url}: the statistics script runs`, ran && blocked.length === 0, `ran=${ran} blocked=${blocked}`);
      else check(`${url}: the statistics script is kept off`, !ran && blocked.length === 1, `ran=${ran} blocked=${blocked}`);
      await p.close();
    }
  }

  // ---- 4. An unknown id is not advertised as a real page.
  {
    console.log('\n4. Unknown ids');
    await page.goto(`${BASE}/nivo?n=ne-postoji`);
    await page.waitForTimeout(150);
    check('no ExercisePlan', !(await jsonLd(page)).some(x => x['@type'] === 'ExercisePlan'));
    check('the not-found block shows',
      await page.evaluate(() => !document.getElementById('levelNotFound').hidden));
    check('and search engines are told not to list it',
      await page.evaluate(() => !!document.querySelector('meta[name="robots"][content="noindex"]')));
  }

  // ---- 4b. A deep wrong address (/nivo/pocetni) still gets a working page,
  //          whose way home really leads home.
  {
    console.log('\n4b. Not found, deep');
    const sitePath = new URL(SITE_ORIGIN).pathname;
    const html404 = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
    const base = (html404.match(/<base href="([^"]+)">/) || [])[1];
    check('404.html resolves from the site root (same path as SITE_ORIGIN)', base === sitePath, `base ${base}, site ${sitePath}`);
    const p = await browser.newPage();
    const res = await p.goto(BASE + sitePath + 'nivo/pocetni', { waitUntil: 'load' });
    await p.waitForTimeout(300);
    const st = await p.evaluate(() => ({ logo: (document.querySelector('img.mark') || {}).naturalWidth || 0, home: document.querySelector('a[href="./"]').href }));
    check('it answers 404 and shows the logo', res.status() === 404 && st.logo > 0, JSON.stringify(st));
    check('"Nazad na početnu" leads to the home page', new URL(st.home).pathname === sitePath, st.home);
    await p.close();
  }

  // ---- 5. The .html form still works and lands on the published address.
  {
    console.log('\n5. Old .html links');
    const l = LEVELS[0];
    const res = await page.goto(`${BASE}/nivo.html?n=${l.id}`);
    await page.waitForTimeout(120);
    check('still reaches the page', res.status() === 200, `status ${res.status()}`);
    check('ends up on the extensionless URL', new URL(page.url()).pathname === '/nivo', page.url());
    const c = await canonical(page);
    check('canonical points at the final URL', c.href === SITE_ORIGIN + levelHref(l.id), c.href);
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('failed: ' + failures.join(', ')); process.exit(1); }
}

run().catch(e => { console.error(e); process.exit(1); });
