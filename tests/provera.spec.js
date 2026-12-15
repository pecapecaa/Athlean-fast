// The daily form check (.github/provera-forme.js) against a local copy of the
// site, with FormSubmit stubbed: it passes only when FormSubmit takes the
// message and the visitor sees the thank-you, and on every failure it names
// the real cause, so a failure e-mail says what to do.
//
//   BASE=http://localhost:8299 node tests/provera.spec.js
const { chromium } = require('playwright');
const { check } = require('../.github/provera-forme.js');

const BASE = process.env.BASE || 'http://localhost:8299';
let failures = 0;

function expect(name, ok, detail) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`);
  if (!ok) failures++;
}

const CHALLENGE = '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body>cf-chl</body></html>';

// FormSubmit's answers to a normal form post: back to the site (_next) once
// the mail is out, or a page of its own.
const CASES = [
  { name: 'FormSubmit takes it and sends the browser back: the check passes', back: true, ok: true, why: /primio.*vratio/ },
  { name: 'address not activated yet: says Marko must click Activate', status: 200, type: 'text/html',
    body: '<title>FormSubmit</title><h2>This form needs Activation</h2><p>We\'ve sent you an email containing an \'Activate Form\' button.</p>', ok: false, why: /Activate Form/ },
  { name: 'a page of its own instead of going back: names it', status: 200, type: 'text/html',
    body: '<html><head><title>Thanks!</title></head><body>The form was submitted successfully.</body></html>', ok: false, why: /nije vratio posetioca na sajt.*"Thanks!"/ },
  { name: 'Cloudflare blocks the robot: says it is not a fault for visitors', status: 403, type: 'text/html', body: CHALLENGE, ok: false, why: /Cloudflare.*telefona/s },
  { name: 'FormSubmit down: says so', status: 500, type: 'text/html', body: 'Internal error', ok: false, why: /nije odgovorio kako treba/ },
  // The message never gets an answer (blocked before it is sent): the check
  // looks at FormSubmit's home page to tell protection from anything else.
  { name: 'stopped before sending, protection on the home page: names the protection', abort: true,
    home: { status: 403, body: CHALLENGE }, ok: false, why: /Cloudflare.*\nMreža: POST nije prošao/s },
  { name: 'stopped before sending, home page fine: says the browser could not send it', abort: true,
    home: { status: 200, body: '<title>FormSubmit</title>' }, ok: false, why: /nije stigla do FormSubmit-a.*\nMreža: POST nije prošao/s }
];

(async () => {
  console.log('\nDaily form check');
  const browser = await chromium.launch();
  for (const c of CASES) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const sent = [];
    let backup = 0;
    // On the context, so the check's look at FormSubmit's home page is stubbed too
    await page.context().route('**/formsubmit.co/**', route => {
      if (route.request().method() === 'GET') {
        const home = c.home || { status: 200, body: '<title>FormSubmit</title>' };
        return route.fulfill({ status: home.status, contentType: 'text/html', body: home.body });
      }
      const data = Object.fromEntries(new URLSearchParams(route.request().postData() || ''));
      sent.push(data);
      if (c.abort) return route.abort('failed');
      if (c.back) return route.fulfill({ status: 302, headers: { location: data._next } });
      return route.fulfill({ status: c.status, contentType: c.type, body: c.body });
    });
    // As on the live site, with the Web3Forms key set: the check blocks
    // Web3Forms, so it measures the FormSubmit way, and must never reach it.
    await page.route(/\/script\.js/, async route => {
      const res = await route.fetch();
      const code = (await res.text()).replace(/const WEB3FORMS_KEY = '[^']*';/, "const WEB3FORMS_KEY = 'test-key';");
      await route.fulfill({ response: res, body: code });
    });
    // Registered before the check's own block, so it answers only if that block is gone
    await page.route('**/api.web3forms.com/**', route => {
      backup++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' });
    });
    const result = await check(page, { site: BASE + '/', email: 'provera@example.com' });
    await page.waitForTimeout(1000);           // time for a backup call to go out, if one would
    expect(c.name, result.ok === c.ok && c.why.test(result.why), JSON.stringify(result));
    if (c.ok) {
      const m = sent[0] || {};
      expect('the test message says it is not a sign-up, and goes through the site\'s own code',
        sent.length === 1 && /nije prijava/.test(m._subject) && m._replyto === 'provera@example.com' && !m._honey, JSON.stringify(m));
    }
    expect(`  ...and Web3Forms is never reached from the check (${c.name.split(':')[0]})`, backup === 0, `${backup} calls`);
    await context.close();
  }

  // ---- The morning page Marko's iPhone opens (provjera#jutro).
  console.log('\nMorning check page');
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const siteEmail = fs.readFileSync(path.join(root, 'script.js'), 'utf8').match(/RECIPIENT_EMAIL = '([^']+)'/)[1];
  const pageEndpoint = fs.readFileSync(path.join(root, 'provjera.js'), 'utf8').match(/CHECK_ENDPOINT = '([^']+)'/)[1];
  expect('it sends to the same address as the site\'s forms', pageEndpoint === 'https://formsubmit.co/ajax/' + siteEmail, pageEndpoint);
  const siteKey = fs.readFileSync(path.join(root, 'script.js'), 'utf8').match(/const WEB3FORMS_KEY = '([^']*)';/)[1];
  const pageKey = fs.readFileSync(path.join(root, 'provjera.js'), 'utf8').match(/const CHECK_KEY = '([^']*)';/)[1];
  expect('it uses the same Web3Forms key as the site\'s forms, so it checks the same way', siteKey === pageKey, `${siteKey} / ${pageKey}`);
  expect('search engines stay out (robots.txt and noindex)',
    /Disallow: \S*\/provjera\b/.test(fs.readFileSync(path.join(root, 'robots.txt'), 'utf8'))
    && /<meta name="robots" content="noindex/.test(fs.readFileSync(path.join(root, 'provjera.html'), 'utf8')));

  // The page's key pinned (empty: FormSubmit, unless a test gives one), so
  // no test depends on the real key or sends through it, even against the
  // live site. Both services answer from the same list.
  async function morningPage(answers, { offline = false, key = '' } = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const sent = [];
    const errors = [];
    let i = 0;
    await context.route(/\/provjera\.js/, async route => {
      const res = await route.fetch();
      const code = (await res.text()).replace(/const CHECK_KEY = '[^']*';/, `const CHECK_KEY = '${key}';`);
      await route.fulfill({ response: res, body: code });
    });
    const answer = route => {
      sent.push(Object.assign({ to: new URL(route.request().url()).host }, JSON.parse(route.request().postData() || '{}')));
      const a = answers[Math.min(i++, answers.length - 1)];
      return route.fulfill({ status: a.status || 200, contentType: 'application/json', body: a.body });
    };
    await context.route('**/formsubmit.co/**', answer);
    await context.route('**/api.web3forms.com/**', answer);
    if (offline) {
      await context.addInitScript(() => {
        let on = false;
        Object.defineProperty(Navigator.prototype, 'onLine', { get: () => on });
        window.goOnline = () => { on = true; window.dispatchEvent(new Event('online')); };
      });
    }
    const page = await context.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(e.message));
    const state = () => page.evaluate(() => ({
      state: document.getElementById('check').dataset.state,
      title: document.getElementById('checkTitle').textContent,
      detail: document.getElementById('checkDetail').textContent,
      button: document.getElementById('checkAgain').hidden ? '' : document.getElementById('checkAgain').textContent
    }));
    const settle = async () => { await page.waitForFunction(() => !['sending', 'idle'].includes(document.getElementById('check').dataset.state) || !location.hash, null, { timeout: 20000 }); await page.waitForTimeout(100); return state(); };
    return { context, page, sent, errors, state, settle };
  }
  const OK = { body: '{"success":"true"}' };

  {
    const m = await morningPage([OK]);
    await m.page.goto(BASE + '/provjera');
    await m.page.waitForTimeout(500);
    const st = await m.state();
    expect('opened without #jutro, it sends nothing and says so', m.sent.length === 0 && /ne šalje ništa/.test(st.detail), JSON.stringify(st));
    await m.context.close();
  }
  {
    const m = await morningPage([OK]);
    await m.page.goto(BASE + '/provjera#jutro');
    let st = await m.settle();
    const msg = m.sent[0] || {};
    expect('with #jutro it sends one test message and shows "Poslato"',
      m.sent.length === 1 && st.state === 'ok' && /Poslato/.test(st.title) && /nije prijava/.test(msg._subject) && msg._captcha === 'false', JSON.stringify({ st, msg }));
    await m.page.reload();
    st = await m.settle();
    expect('opened again the same day: nothing more is sent', m.sent.length === 1 && /već poslato/.test(st.title) && st.button === 'Pošalji ipak', JSON.stringify(st));
    await m.page.click('#checkAgain');
    st = await m.settle();
    expect('"Pošalji ipak" sends once more', m.sent.length === 2 && st.state === 'ok', JSON.stringify(st));
    expect('no errors in the console', m.errors.length === 0, m.errors.join(' | '));
    await m.context.close();
  }
  {
    const m = await morningPage([{ status: 500, body: '{}' }, OK]);
    await m.page.goto(BASE + '/provjera#jutro');
    let st = await m.settle();
    expect('FormSubmit fails: "Nije poslato", tell Petar, a retry button', st.state === 'error' && /javi Petru/.test(st.detail) && st.button === 'Pokušaj ponovo', JSON.stringify(st));
    await m.page.click('#checkAgain');
    st = await m.settle();
    expect('the retry goes through', m.sent.length === 2 && st.state === 'ok', JSON.stringify(st));
    await m.context.close();
  }
  {
    const m = await morningPage([{ body: '{"success":"false","message":"This form needs Activation."}' }]);
    await m.page.goto(BASE + '/provjera#jutro');
    const st = await m.settle();
    expect('address not activated: says to click "Activate Form"', st.state === 'error' && /Activate Form/.test(st.detail), JSON.stringify(st));
    await m.context.close();
  }
  {
    // With the Web3Forms key, as on the live site: the same way as sign-ups.
    const m = await morningPage([{ body: '{"success":true,"message":"Email sent successfully!"}' }], { key: 'test-key' });
    await m.page.goto(BASE + '/provjera#jutro');
    const st = await m.settle();
    const msg = m.sent[0] || {};
    expect('with the key it goes through Web3Forms, with the key and a "not a sign-up" subject, and shows "Poslato"',
      m.sent.length === 1 && msg.to === 'api.web3forms.com' && msg.access_key === 'test-key' && /nije prijava/.test(msg.subject)
      && st.state === 'ok', JSON.stringify({ st, msg }));
    await m.context.close();
  }
  {
    const m = await morningPage([{ status: 500, body: '{"success":false,"message":"Invalid access key"}' }], { key: 'test-key' });
    await m.page.goto(BASE + '/provjera#jutro');
    const st = await m.settle();
    expect('Web3Forms refuses: names Web3Forms and what it said', st.state === 'error' && /Web3Forms: Invalid access key/.test(st.detail), JSON.stringify(st));
    await m.context.close();
  }
  {
    const m = await morningPage([OK], { offline: true });
    await m.page.goto(BASE + '/provjera#jutro');
    let st = await m.settle();
    expect('no signal: it waits and sends nothing yet', st.state === 'waiting' && m.sent.length === 0, JSON.stringify(st));
    await m.page.evaluate(() => window.goOnline());
    st = await m.settle();
    expect('once online, it sends by itself', st.state === 'ok' && m.sent.length === 1, JSON.stringify(st));
    await m.context.close();
  }

  // ---- provjera#dijagnoza: nothing until "Pokreni", then three tries, one
  //      after another, each shown with status, time and what came back.
  {
    console.log('\nDiagnostics page');
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route(/\/provjera\.js/, async route => {
      const res = await route.fetch();
      const code = (await res.text()).replace(/const DIAG_TIMEOUT = \d+;/, 'const DIAG_TIMEOUT = 1500;')
        .replace(/const CHECK_KEY = '[^']*';/, "const CHECK_KEY = '';");
      await route.fulfill({ response: res, body: code });
    });
    const sent = [];
    await context.route('**/formsubmit.co/**', async route => {
      const req = route.request();
      sent.push({ type: req.headers()['content-type'] || '', body: req.postData() || '' });
      const n = sent.length;
      if (n === 1) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"true","message":"The form was submitted successfully."}' });
      if (n === 2) { await new Promise(r => setTimeout(r, 2500)); return route.fulfill({ status: 200, body: '{}' }).catch(() => {}); }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"false","message":"This form needs Activation."}' });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/provjera#dijagnoza');
    await page.waitForTimeout(500);
    const idle = await page.evaluate(() => ({ title: document.getElementById('checkTitle').textContent, button: document.getElementById('checkAgain').textContent }));
    expect('opened with #dijagnoza: nothing is sent until "Pokreni"', sent.length === 0 && /Dijagnostika/.test(idle.title) && idle.button === 'Pokreni', JSON.stringify(idle));
    await page.click('#checkAgain');
    await page.waitForFunction(() => document.getElementById('checkTitle').textContent === 'Dijagnostika gotova', null, { timeout: 20000 }).catch(() => {});
    const text = await page.$eval('#checkDetail', el => el.textContent);
    expect('three tries, each line with what happened: an answer with its time, no answer, a refusal',
      sent.length === 3
      && /1\. kratka \(JSON\): HTTP 200 posle \d+\.\d s \(application\/json\): \{"success":"true"/.test(text)
      && /2\. kao prijava \(JSON\): BEZ ODGOVORA ni posle 1\.5 s/.test(text)
      && /3\. kao prijava \(obična forma\): HTTP 200 .*needs Activation/.test(text), text);
    let second = {};
    try { second = JSON.parse(sent[1].body); } catch (err) { /* checked below */ }
    expect('the second is sent like a sign-up, as JSON', /application\/json/.test(sent[1].type)
      && second['Ime i prezime'] === 'Dijagnostika 2' && /nije prijava/.test(second._subject), JSON.stringify(sent[1]).slice(0, 200));
    expect('the third as a plain form (no CORS pre-check)', /x-www-form-urlencoded/.test(sent[2].type)
      && /Dijagnostika(\+|%20)3/.test(sent[2].body), JSON.stringify(sent[2]).slice(0, 200));
    expect('no errors on the page', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  await browser.close();
  console.log(failures ? `\n${failures} failed` : '\nAll passed');
  process.exit(failures ? 1 : 0);
})();
