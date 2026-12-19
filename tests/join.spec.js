// Join (questionnaire) tests.
//
// The questionnaire is the one thing on the site that brings in clients, and
// every way into it — the menu, the hero, the coaching section, the level
// page — has to land in the same form with the right answers already chosen.
// A form that silently drops a sign-up costs a client and nobody notices.
//
// Run:  ./tests/run.sh

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8299';
const LEVEL = 'srednji';

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; failures.push(name); console.log(`  ✗ ${name}${detail ? '\n      ' + detail : ''}`); }
}

const isOpen = page => page.evaluate(() =>
  document.getElementById('joinOverlay').classList.contains('active'));
const step = page => page.evaluate(() =>
  document.getElementById('joinStep2').hidden ? 1 : 2);
const checked = (page, q) => page.evaluate(id => {
  const els = [...document.querySelectorAll('input[name="q_' + id + '"]:checked')].map(el => el.value);
  return els.length ? els.join(',') : null;
}, q);

// The page's own script.js, as a test needs it. The Web3Forms key is always
// pinned (empty unless a test sets one), so no test depends on the real key or
// sends through it, even when run against the live site.
const KEY_RE = /const WEB3FORMS_KEY = '[^']*';/;
async function patchScript(page, edits = []) {
  await page.route('**/script.js*', async route => {
    const res = await route.fetch();
    let body = (await res.text()).replace(KEY_RE, "const WEB3FORMS_KEY = '';");
    for (const [from, to] of edits) body = body.replace(from, to);
    await route.fulfill({ response: res, body });
  });
}

// What a form posted, as an object (a normal form submit: urlencoded).
const formData = req => Object.fromEntries(new URLSearchParams(req.postData() || ''));

// Records what would have been sent, and answers like FormSubmit does: the
// mail is out, back to the site (_next); or its error page. Each send also
// notes how it came: method, a page navigation or not, content type.
// Web3Forms is never reached unless a test stubs it itself.
async function stubFormSubmit(page, ok = true) {
  const sent = [];
  sent.how = [];
  await patchScript(page);
  await page.route('**/api.web3forms.com/**', route => route.abort('blockedbyclient'));
  await page.route('**/formsubmit.co/**', async route => {
    const req = route.request();
    sent.how.push({ method: req.method(), page: req.isNavigationRequest(), type: req.headers()['content-type'] || '' });
    if (req.method() !== 'POST') return route.abort();
    const data = formData(req);
    sent.push(data);
    await route.fulfill(ok
      ? { status: 302, headers: { location: data._next } }
      : { status: 500, contentType: 'text/html', body: '<h1>FormSubmit: greška</h1>' });
  });
  return sent;
}

// After pressing send: the browser goes to FormSubmit (the stub) and comes
// back to the site with ?poslato, or stays on FormSubmit's error page.
async function settle(page, ms = 500) {
  await page.waitForTimeout(ms);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(200);
}

// From FormSubmit's error page (or the browser's), Back to the site, as a
// visitor would.
async function backFromFormSubmit(page) {
  if (!new URL(page.url()).href.startsWith(BASE)) await page.goBack();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(400);
}

async function fillContact(page, over) {
  const v = Object.assign({ jName: 'Test Klijent', jEmail: 'test@example.com', jPhone: '065 123 4567', jAge: '' }, over || {});
  for (const id of Object.keys(v)) await page.fill('#' + id, v[id]);
}

async function answerAll(page) {
  for (const label of ['Izdefinisati tijelo', 'Očuvati zdravlje', 'Srednji nivo', '45 minuta', 'Da, dva', 'Kod kuće']) {
    await page.click(`#joinQuestions label.choice:has-text("${label}")`);
  }
  await page.fill('#q_grad', 'Trebinje');
}

async function run() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  // ---- 1. The menu button opens the form; Escape closes it.
  {
    console.log('\n1. Opening and closing');
    const page = await browser.newPage();
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await page.waitForTimeout(200);
    check('the menu button opens the form', await isOpen(page));
    check('it opens on the first step', await step(page) === 1);
    check('the name field has focus', await page.evaluate(() => document.activeElement.id === 'jName'));
    check('the page behind does not scroll', await page.evaluate(() => document.body.style.overflow === 'hidden'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check('Escape closes it', !await isOpen(page));
    check('and the page scrolls again', await page.evaluate(() => document.body.style.overflow === ''));

    for (const sel of ['.hero-buttons [data-join]', '#mentorship [data-join]', '#join [data-join]']) {
      await page.click(sel);
      await page.waitForTimeout(150);
      check(`${sel} opens the form too`, await isOpen(page));
      await page.keyboard.press('Escape');
    }
    await page.close();
  }

  // ---- 2. The first step refuses what cannot be answered.
  {
    console.log('\n2. Contact details');
    const page = await browser.newPage();
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await page.click('#joinNext');
    check('empty fields keep it on step 1', await step(page) === 1);

    await fillContact(page, { jEmail: 'nije-mail' });
    await page.click('#joinNext');
    check('a bad email keeps it on step 1', await step(page) === 1);

    await fillContact(page, { jPhone: '123' });
    await page.click('#joinNext');
    check('a short phone number keeps it on step 1', await step(page) === 1);

    await fillContact(page, { jAge: '7' });
    await page.click('#joinNext');
    check('an impossible age keeps it on step 1', await step(page) === 1);

    await fillContact(page);
    await page.click('#joinNext');
    check('valid details move on to the questionnaire', await step(page) === 2);

    await page.click('#joinBack');
    check('Back returns to step 1', await step(page) === 1);
    check('with everything still filled in', await page.inputValue('#jName') === 'Test Klijent');
    await page.close();
  }

  // ---- 3. The questionnaire needs its required answers, then sends.
  {
    console.log('\n3. Sending a sign-up');
    const page = await browser.newPage();
    const sent = await stubFormSubmit(page);
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await fillContact(page);
    await page.click('#joinNext');
    await page.click('#joinSubmit');
    await page.waitForTimeout(200);
    check('nothing is sent without the required answers', sent.length === 0);
    check('the unanswered questions are marked',
      await page.evaluate(() => document.querySelectorAll('.join-question--invalid').length) > 0);
    check('"Gdje živiš?" is asked, and marked when left empty',
      await page.evaluate(() => !!document.querySelector('[data-question="grad"].join-question--invalid input#q_grad')));
    await page.fill('#q_grad', 'Trebinje');
    await page.press('#q_grad', 'Enter');
    await page.waitForTimeout(200);
    check('Enter in "Gdje živiš?" does not send the half-answered questionnaire', sent.length === 0);

    await answerAll(page);
    await page.fill('#q_napomena', 'Bol u desnom koljenu');
    await page.click('#joinSubmit');
    await settle(page);
    check('one sign-up is sent', sent.length === 1, `sent ${sent.length}`);
    check('as a normal form submit: no fetch, so no CORS pre-check and no time limit of its own',
      sent.how.length === 1 && sent.how[0].method === 'POST' && sent.how[0].page
      && /application\/x-www-form-urlencoded/.test(sent.how[0].type), JSON.stringify(sent.how));
    const s = sent[0] || {};
    check('it carries the contact details',
      s['Ime i prezime'] === 'Test Klijent' && s['Email'] === 'test@example.com' && s['Telefon'] === '065 123 4567');
    check('answers arrive as readable labels, not codes',
      s['Koji su ti ciljevi?'] === 'Izdefinisati tijelo, Očuvati zdravlje' &&
      s['Koji nivo ti odgovara?'] === 'Srednji nivo' &&
      s['Koliko vremena imaš za trening?'] === '45 minuta' &&
      s['Imaš li kettlebell?'] === 'Da, dva', JSON.stringify(s));
    check('the town arrives as typed', s['Gdje živiš?'] === 'Trebinje', s['Gdje živiš?']);
    check('the health notes carry the consent line',
      await page.$eval('#q_napomena', el => /pristaješ/.test(el.parentElement.textContent)));
    check('the free-text note is included',
      s['Povrede, zdravstvena ograničenja ili napomene'] === 'Bol u desnom koljenu');
    check('the reply goes to the person who signed up', s._replyto === 'test@example.com');
    check('a person leaves the bots\' trap empty, so FormSubmit passes the sign-up on', s._honey === '', JSON.stringify(s._honey));
    check('FormSubmit is not asked to mail the address typed in (no _autoresponse)', !('_autoresponse' in s), Object.keys(s).join(', '));
    check('the subject names the person and the level',
      /Test Klijent/.test(s._subject) && /Srednji nivo/.test(s._subject), s._subject);
    check('FormSubmit shows no captcha page, and sends the visitor back to the site',
      s._captcha === 'false' && s._next === BASE + '/?poslato=prijava', s._next);
    check('back on the site, the success screen shows',
      await page.evaluate(() => !document.getElementById('joinSuccess').hidden && document.getElementById('joinOverlay').classList.contains('active')));
    check('and the address is tidied', new URL(page.url()).search === '', page.url());

    // A bot fills every field it finds, the hidden trap too.
    {
      const bot = await browser.newPage();
      const botSent = await stubFormSubmit(bot);
      await bot.goto(BASE + '/');
      await bot.evaluate(() => { document.querySelectorAll('input[name="_honey"]').forEach(i => { i.value = 'http://spam.example'; }); });
      await bot.fill('#cName', 'Bot'); await bot.fill('#cEmail', 'bot@example.com'); await bot.fill('#cMessage', 'Buy now');
      await bot.click('#contactForm button[type="submit"]');
      await settle(bot);
      check('a bot that fills the hidden trap is flagged for FormSubmit to drop', (botSent[0] || {})._honey === 'http://spam.example');
      check('the trap is never seen nor reached by tab',
        await bot.evaluate(() => [...document.querySelectorAll('input[name="_honey"]')].every(i => i.tabIndex === -1 && i.getBoundingClientRect().right < 0)));
      await bot.close();
    }

    await page.click('#joinDone');
    await page.click('#navJoin');
    await page.waitForTimeout(150);
    check('reopened after sending, it starts fresh',
      await step(page) === 1 && await page.inputValue('#jName') === '' && await checked(page, 'cilj') === null);
    await page.close();
  }

  // ---- 4. The level page sends people here with their level chosen.
  {
    console.log('\n4. From the level page');
    const page = await browser.newPage();
    await page.goto(`${BASE}/nivo?n=${LEVEL}`);
    await page.waitForTimeout(200);
    const href = await page.getAttribute('.wp-buy [data-join-link]', 'href');
    check('the join link carries the level', href.includes('nivo=' + LEVEL), href);
    await page.click('.wp-buy [data-join-link]');
    await page.waitForTimeout(400);
    check('following it opens the form on the homepage',
      new URL(page.url()).pathname === '/' && await isOpen(page), page.url());
    check('with the level chosen', await checked(page, 'nivo') === LEVEL);
    check('and the address cleaned up', new URL(page.url()).search === '', page.url());

    await page.goto(`${BASE}/?prijava=1&nivo=ne-postoji`);
    await page.waitForTimeout(200);
    check('an unknown level still opens the form', await isOpen(page));
    check('but chooses nothing', await checked(page, 'nivo') === null);
    await page.close();
  }

  // ---- 5. A failed send keeps everything, so the person can just retry.
  {
    console.log('\n5. When sending fails');
    const page = await browser.newPage();
    await stubFormSubmit(page, false);
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await fillContact(page);
    await page.click('#joinNext');
    await answerAll(page);
    await page.click('#joinSubmit');
    await settle(page);
    await backFromFormSubmit(page);
    check('Back from FormSubmit\'s error page: the sign-up is open again, at the questionnaire',
      await isOpen(page) && await step(page) === 2);
    check('the visitor is told it may still have arrived, and to make sure another way',
      /možda je ipak stigla/i.test(await page.textContent('#toast')), await page.textContent('#toast'));
    check('no success is claimed',
      await page.evaluate(() => document.getElementById('joinSuccess').hidden));
    check('the answers are still there', await checked(page, 'cilj') === 'definicija,zdravlje');
    check('the send button works again',
      await page.evaluate(() => !document.getElementById('joinSubmit').disabled));
    const way = await page.evaluate(() => {
      const box = document.querySelector('#joinForm .send-fallback');
      if (!box || box.hidden) return null;
      const href = k => (box.querySelector('[data-fallback="' + k + '"]') || {}).getAttribute
        ? box.querySelector('[data-fallback="' + k + '"]').getAttribute('href') : '';
      return { mail: decodeURIComponent(href('mail')), chat: href('chat'), phone: href('phone') };
    });
    check('it offers to send the same by email, chat or phone', !!way && /^mailto:/.test(way.mail)
      && /^(viber:|https:\/\/wa\.me)/.test(way.chat) && /^tel:/.test(way.phone), JSON.stringify(way));
    check('the email is already written out with the answers', !!way && /Test Klijent/.test(way.mail)
      && /Izdefinisati tijelo, Očuvati zdravlje/.test(way.mail) && !/_honey|_template/.test(way.mail));
    await page.close();
  }
  {
    // The service unreachable (connection cut) or the visitor offline.
    for (const [label, setup] of [
      ['the service cannot be reached', page => page.route('**/formsubmit.co/**', r => r.abort('connectionfailed'))],
      ['the visitor is offline', page => page.context().setOffline(true)]
    ]) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await patchScript(page);
      await page.goto(BASE + '/');
      await page.click('#navJoin');
      await fillContact(page);
      await page.click('#joinNext');
      await answerAll(page);
      await setup(page);
      await page.click('#joinSubmit');
      await settle(page);
      await backFromFormSubmit(page);
      const shown = await page.evaluate(() => {
        const box = document.querySelector('#joinForm .send-fallback');
        return !!box && !box.hidden && document.getElementById('joinSuccess').hidden && !document.getElementById('joinSubmit').disabled;
      });
      check(`when ${label}: no false success, the other ways are offered`, shown);
      await ctx.close();
    }
    // The message form does the same.
    const page = await browser.newPage();
    await stubFormSubmit(page, false);
    await page.goto(BASE + '/');
    await page.fill('#cName', 'Ana'); await page.fill('#cEmail', 'ana@example.com'); await page.fill('#cMessage', 'Pitanje o treningu');
    await page.click('#contactForm button[type="submit"]');
    await settle(page);
    await backFromFormSubmit(page);
    const mail = await page.evaluate(() => {
      const a = document.querySelector('#contactForm .send-fallback [data-fallback="mail"]');
      return a ? decodeURIComponent(a.getAttribute('href')) : '';
    });
    check('a failed message offers the same, with the message in the email', /Pitanje o treningu/.test(mail)
      && await page.inputValue('#cMessage') === 'Pitanje o treningu');
    await page.close();
  }

  // ---- 4b. Keyboard and screen readers stay inside the open form; a message
  //          never sits over the success screen nor blocks a tap.
  {
    console.log('\n4b. Inside the open form');
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const sent = await stubFormSubmit(page);
    await page.goto(BASE + '/');
    await page.focus('#navJoin');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    let behind = 0;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      // BODY is the browser passing through its own address bar, not the page
      behind += await page.evaluate(() => (document.activeElement !== document.body && !document.activeElement.closest('#joinOverlay')) ? 1 : 0);
    }
    check('Tab never reaches the page behind the open form', behind === 0, `${behind} times`);
    check('the page behind is hidden from screen readers meanwhile',
      await page.evaluate(() => document.getElementById('main').hasAttribute('inert')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check('closed, the page is reachable again',
      await page.evaluate(() => !document.getElementById('main').hasAttribute('inert') && document.activeElement.id === 'navJoin'));

    await page.click('#navJoin');
    await fillContact(page);
    await page.click('#joinNext');
    await page.click('#joinSubmit');            // nothing chosen: an error message shows
    await page.waitForTimeout(150);
    check('a message lets taps through to what lies under it',
      await page.evaluate(() => getComputedStyle(document.getElementById('toast')).pointerEvents === 'none'));
    await answerAll(page);
    await page.click('#joinSubmit');
    await settle(page);
    check('the success screen comes without the earlier error message over it', sent.length === 1
      && await page.evaluate(() => !document.getElementById('toast').classList.contains('active')));
    await page.close();
  }

  // ---- 4c. Phone, mail and Instagram are easy to hit with a finger.
  {
    console.log('\n4c. Tap targets');
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
    await page.goto(BASE + '/#contact');
    await page.waitForTimeout(400);
    const small = await page.$$eval('.contact-item a, .footer-contact a, .scroll-indicator', els =>
      els.filter(e => e.getBoundingClientRect().height < 40).map(e => e.textContent.trim() || e.className));
    check('contact links and the scroll arrow are at least 40 px tall', small.length === 0, small.join(', '));
    await page.close();
  }

  // ---- 5a. With the Web3Forms key: Web3Forms takes it; Web3Forms down ->
  //          FormSubmit delivers it, marked as an alarm; both down -> the
  //          other ways are offered; a bot never reaches Web3Forms.
  {
    console.log('\n5a. Web3Forms first, FormSubmit as the alarm backup');
    const withKey = page => patchScript(page, [[KEY_RE, "const WEB3FORMS_KEY = 'test-kljuc';"]]);
    const fillAndSend = async page => {
      await page.goto(BASE + '/');
      await page.click('#navJoin');
      await fillContact(page);
      await page.click('#joinNext');
      await answerAll(page);
      await page.click('#joinSubmit');
      await settle(page, 600);
      await backFromFormSubmit(page);
    };
    const state = page => page.evaluate(() => ({
      success: !document.getElementById('joinSuccess').hidden,
      fallback: !!document.querySelector('#joinForm .send-fallback:not([hidden])')
    }));
    // Registered after stubFormSubmit, so these answer for Web3Forms.
    const web3forms = async (page, ok) => {
      const got = [];
      await page.route('**/api.web3forms.com/**', async route => {
        got.push(JSON.parse(route.request().postData() || '{}'));
        if (!ok) return route.abort('connectionfailed');
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"message":"Email sent successfully!"}' });
      });
      return got;
    };

    // Web3Forms takes it
    {
      const page = await browser.newPage();
      const formsubmit = await stubFormSubmit(page);
      await withKey(page);
      const got = await web3forms(page, true);
      await fillAndSend(page);
      const st = await state(page);
      check('Web3Forms takes the sign-up: the visitor sees it sent', st.success && !st.fallback, JSON.stringify(st));
      const b = got[0] || {};
      check('with the key, the subject, reply-to and every answer, and none of FormSubmit\'s own fields',
        got.length === 1 && b.access_key === 'test-kljuc' && /Nova prijava \| Test Klijent/.test(b.subject) && !/⚠/.test(b.subject)
        && b.replyto === 'test@example.com' && b['Ime i prezime'] === 'Test Klijent'
        && b['Koji su ti ciljevi?'] === 'Izdefinisati tijelo, Očuvati zdravlje'
        && !Object.keys(b).some(k => k.charAt(0) === '_'), JSON.stringify(b).slice(0, 300));
      check('and FormSubmit is not used', formsubmit.length === 0, `${formsubmit.length} sent`);
      await page.close();
    }
    // Web3Forms down, FormSubmit takes it as an alarm
    {
      const page = await browser.newPage();
      const formsubmit = await stubFormSubmit(page);
      await withKey(page);
      await web3forms(page, false);
      await fillAndSend(page);
      const st = await state(page);
      check('Web3Forms down: the visitor still sees the sign-up sent', st.success && !st.fallback, JSON.stringify(st));
      const m = formsubmit[0] || {};
      check('FormSubmit gets it as an alarm, with every answer', formsubmit.length === 1
        && /^⚠ Web3Forms ne radi \| .*Nova prijava/.test(m._subject) && /Web3Forms/.test(m['Zašto rezerva'] || '')
        && m['Ime i prezime'] === 'Test Klijent' && m['Koji su ti ciljevi?'] === 'Izdefinisati tijelo, Očuvati zdravlje'
        && m._replyto === 'test@example.com', JSON.stringify(m).slice(0, 300));
      await page.close();
    }
    // Both down
    {
      const page = await browser.newPage();
      await stubFormSubmit(page, false);
      await withKey(page);
      await web3forms(page, false);
      await fillAndSend(page);
      const st = await state(page);
      check('both down: no false success, the other ways are offered', !st.success && st.fallback, JSON.stringify(st));
      await page.close();
    }
    // A bot never reaches Web3Forms (which would pass it on); FormSubmit drops it
    {
      const page = await browser.newPage();
      const formsubmit = await stubFormSubmit(page);
      await withKey(page);
      const got = await web3forms(page, true);
      await page.goto(BASE + '/');
      await page.evaluate(() => { document.querySelectorAll('input[name="_honey"]').forEach(i => { i.value = 'spam'; }); });
      await page.click('#navJoin');
      await fillContact(page);
      await page.click('#joinNext');
      await answerAll(page);
      await page.click('#joinSubmit');
      await settle(page, 600);
      check('a bot caught by the trap never reaches Web3Forms, and goes to FormSubmit flagged',
        got.length === 0 && formsubmit.length === 1 && formsubmit[0]._honey === 'spam', `${got.length} / ${formsubmit.length}`);
      await page.close();
    }
  }

  // ---- 5b. Nothing typed is lost: a reload brings the sign-up back.
  {
    console.log('\n5b. A draft survives a reload');
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const sent = await stubFormSubmit(page);
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await fillContact(page, { jName: 'Marija Nacrt' });
    await page.click('#joinNext');
    await page.click('#joinQuestions label.choice:has-text("Očuvati zdravlje")');
    await page.waitForTimeout(500);
    await page.reload();
    await page.click('#navJoin');
    await page.waitForTimeout(200);
    check('name and contact are back after a reload', await page.inputValue('#jName') === 'Marija Nacrt'
      && await page.inputValue('#jEmail') === 'test@example.com');
    check('and so are the answers', (await checked(page, 'cilj') || '').includes('zdravlje'));
    await page.click('#joinNext');
    await answerAll(page);
    await page.click('#joinSubmit');
    await settle(page);
    check('the sign-up goes out with the restored details', sent.length === 1 && sent[0]['Ime i prezime'] === 'Marija Nacrt');
    await page.reload();
    await page.click('#navJoin');
    await page.waitForTimeout(200);
    check('once sent, the draft is gone', await page.inputValue('#jName') === '');
    await ctx.close();
  }

  // ---- 5c. A mistyped email is caught, and fixed with one tap.
  {
    console.log('\n5c. Email typos');
    const page = await browser.newPage();
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await page.fill('#jEmail', 'ana@gmial.com');
    await page.press('#jEmail', 'Tab');
    await page.waitForTimeout(100);
    const hint = await page.$eval('.email-hint', e => e.textContent).catch(() => '');
    check('the likely address is suggested', /ana@gmail\.com/.test(hint), hint);
    await page.click('.email-hint button');
    check('one tap fixes it', await page.inputValue('#jEmail') === 'ana@gmail.com');
    await page.fill('#jEmail', 'ana@firma.rs');
    await page.press('#jEmail', 'Tab');
    check('a correct address gets no hint', (await page.$$('.email-hint')).length === 0);
    await page.close();
  }

  // ---- 5d. A part of the page that breaks never takes the sign-up with it.
  {
    console.log('\n5d. Sign-up survives a broken section');
    const page = await browser.newPage();
    const sent = await stubFormSubmit(page);
    await patchScript(page, [
      ['function fillMarquee() {', 'function fillMarquee() { throw new Error("test: traka"); '],
      ['function renderTransformations() {', 'function renderTransformations() { throw new Error("test: transformacije"); ']
    ]);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await fillContact(page);
    await page.click('#joinNext');
    const questions = await page.$$eval('#joinQuestions .join-question', els => els.length);
    await answerAll(page);
    await page.click('#joinSubmit');
    await settle(page);
    check('with the strip and the transformations broken, the questionnaire is still there', questions > 0, `${questions}`);
    check('and the sign-up still goes out', sent.length === 1);
    check('the failures were caught, not thrown at the visitor', errors.length === 0, errors.join(' | '));
    await page.close();
  }

  // ---- 5e. Without JavaScript the message form still sends.
  {
    console.log('\n5e. Message form without JavaScript');
    const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
    const form = (html.match(/<form class="contact-form"[\s\S]*?<\/form>/) || [''])[0];
    check('it posts straight to FormSubmit', /action="https:\/\/formsubmit\.co\/[^"]+" method="POST"/.test(form));
    check('every field has a name it is sent under', ['Ime', 'email', '_subject', 'Poruka'].every(n => form.includes('name="' + n + '"')));
  }

  // ---- 5f. FormSubmit is slow (measured 15 Dec 2026: 14-23 s even for the
  //          CORS pre-check, 65 s for a real sign-up), and a fetch sign-up
  //          that gave up at 20 s never arrived. So it is a normal form
  //          submit: the page waits for FormSubmit as long as it takes, says
  //          so, counts the seconds, and only after 120 s with no answer
  //          tells the visitor it may still have arrived.
  {
    console.log('\n5f. A slow FormSubmit');
    const src = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');
    const wait = Number((src.match(/const LEAVE_TIMEOUT = (\d+);/) || [])[1]);
    check('the page waits for FormSubmit well beyond its slowest measured answer (65 s)', wait >= 100000, String(wait));

    const sendSignUp = async page => {
      await page.goto(BASE + '/');
      await page.click('#navJoin');
      await fillContact(page);
      await page.click('#joinNext');
      await answerAll(page);
      await page.click('#joinSubmit');
    };
    // FormSubmit "still answering": the form's submit is held in the page (as
    // a browser holds the page while it waits) and let go on demand. Holding
    // the request itself would not do: Playwright cannot read a page whose
    // navigation is pending.
    const holdSubmit = page => page.addInitScript(() => {
      const real = HTMLFormElement.prototype.submit;
      window.__held = [];
      HTMLFormElement.prototype.submit = function () { window.__held.push(this); };
      window.__answer = () => real.call(window.__held.shift());
    });

    {
      const page = await browser.newPage();
      await page.addInitScript(() => {
        const real = window.fetch;
        window.__fetched = [];
        window.fetch = function (url) {
          window.__fetched.push(String(url));
          return real.apply(this, arguments);
        };
      });
      await holdSubmit(page);
      const sent = await stubFormSubmit(page);
      await sendSignUp(page);
      await page.waitForTimeout(2300);
      const waiting = await page.evaluate(() => ({
        toast: document.getElementById('toast').textContent,
        shown: document.getElementById('toast').classList.contains('active'),
        button: document.getElementById('joinSubmit').disabled,
        counter: document.getElementById('joinSubmit').textContent,
        held: window.__held.length,
        fetched: window.__fetched.filter(u => /formsubmit\.co/.test(u))
      }));
      check('while FormSubmit takes its time, the visitor is told to wait and keep the page open',
        waiting.held === 1 && waiting.shown && /do minut/.test(waiting.toast) && /Ne zatvaraj/.test(waiting.toast) && waiting.button, JSON.stringify(waiting));
      check('and the button counts the seconds, so a long wait does not look stuck', /^Slanje… [12] s$/.test(waiting.counter), waiting.counter);
      check('nothing is sent to FormSubmit by fetch', waiting.fetched.length === 0, JSON.stringify(waiting.fetched));
      await page.evaluate(() => window.__answer());
      await settle(page);
      check('when FormSubmit does answer, the success screen shows', sent.length === 1
        && await page.evaluate(() => !document.getElementById('joinSuccess').hidden));
      await page.close();
    }
    {
      const page = await browser.newPage();
      await holdSubmit(page);
      await stubFormSubmit(page);
      await patchScript(page, [[/const LEAVE_TIMEOUT = \d+;/, 'const LEAVE_TIMEOUT = 1000;']]);
      await sendSignUp(page);
      await page.waitForTimeout(1600);
      const after = await page.evaluate(() => ({
        toast: document.getElementById('toast').textContent,
        success: !document.getElementById('joinSuccess').hidden,
        fallback: !!document.querySelector('#joinForm .send-fallback:not([hidden])'),
        button: !document.getElementById('joinSubmit').disabled
      }));
      check('with no answer at all: no success claimed, and the other ways are offered', !after.success && after.fallback && after.button, JSON.stringify(after));
      check('the visitor is told it may still have arrived, and to make sure another way',
        /potvrda/.test(after.toast) && /možda je ipak stigla/i.test(after.toast) && /ispod/.test(after.toast), after.toast);
      await page.close();
    }
    {
      // Back from FormSubmit's page, the browser may restore this page from
      // memory as it was left, "Slanje…" on the button.
      const page = await browser.newPage();
      await holdSubmit(page);
      await stubFormSubmit(page);
      await sendSignUp(page);
      await page.waitForTimeout(500);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await page.waitForTimeout(300);
      const back = await page.evaluate(() => ({
        toast: document.getElementById('toast').textContent,
        button: !document.getElementById('joinSubmit').disabled && document.getElementById('joinSubmit').textContent,
        fallback: !!document.querySelector('#joinForm .send-fallback:not([hidden])'),
        leftover: document.querySelectorAll('form[data-salje]').length
      }));
      check('restored from memory: the button works again and the other ways are offered',
        back.button === 'Pošalji prijavu' && back.fallback && back.leftover === 0 && /možda je ipak stigla/i.test(back.toast), JSON.stringify(back));
      await page.close();
    }
  }

  // ---- 6. Switching language mid-form loses nothing.
  {
    console.log('\n6. Language switch mid-form');
    const page = await browser.newPage();
    await page.goto(BASE + '/');
    await page.click('#navJoin');
    await fillContact(page);
    await page.click('#joinNext');
    await answerAll(page);
    await page.evaluate(() => switchLanguage('en'));
    check('the questions are in English',
      await page.evaluate(() => document.querySelector('#joinQuestions legend').textContent.includes('goal')));
    check('the answers survived', await checked(page, 'cilj') === 'definicija,zdravlje' && await checked(page, 'nivo') === LEVEL);
    check('and it is still on the questionnaire', await step(page) === 2);
    await page.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('failed: ' + failures.join(', ')); process.exit(1); }
}

run().catch(e => { console.error(e); process.exit(1); });
