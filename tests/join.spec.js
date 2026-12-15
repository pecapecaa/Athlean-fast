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

// Records what would have been sent, and answers like FormSubmit does.
// Web3Forms is never reached unless a test stubs it itself.
async function stubFormSubmit(page, ok = true) {
  const sent = [];
  await patchScript(page);
  await page.route('**/api.web3forms.com/**', route => route.abort('blockedbyclient'));
  await page.route('**/formsubmit.co/**', async route => {
    sent.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill(ok
      ? { status: 200, contentType: 'application/json', body: '{"success":"true"}' }
      : { status: 500, contentType: 'application/json', body: '{"success":"false"}' });
  });
  return sent;
}

async function fillContact(page, over) {
  const v = Object.assign({ jName: 'Test Klijent', jEmail: 'test@example.com', jPhone: '065 123 4567', jAge: '' }, over || {});
  for (const id of Object.keys(v)) await page.fill('#' + id, v[id]);
}

async function answerAll(page) {
  for (const label of ['Izdefinisati tijelo', 'Očuvati zdravlje', 'Srednji nivo', '45 minuta', 'Da, dva', 'Kod kuće']) {
    await page.click(`#joinQuestions label.choice:has-text("${label}")`);
  }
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

    await answerAll(page);
    await page.fill('#q_napomena', 'Bol u desnom koljenu');
    await page.click('#joinSubmit');
    await page.waitForTimeout(400);
    check('one sign-up is sent', sent.length === 1, `sent ${sent.length}`);
    const s = sent[0] || {};
    check('it carries the contact details',
      s['Ime i prezime'] === 'Test Klijent' && s['Email'] === 'test@example.com' && s['Telefon'] === '065 123 4567');
    check('answers arrive as readable labels, not codes',
      s['Koji su ti ciljevi?'] === 'Izdefinisati tijelo, Očuvati zdravlje' &&
      s['Koji nivo ti odgovara?'] === 'Srednji nivo' &&
      s['Koliko vremena imaš za trening?'] === '45 minuta' &&
      s['Imaš li kettlebell?'] === 'Da, dva', JSON.stringify(s));
    check('the health notes carry the consent line',
      await page.$eval('#q_napomena', el => /pristaješ/.test(el.parentElement.textContent)));
    check('the free-text note is included',
      s['Povrede, zdravstvena ograničenja ili napomene'] === 'Bol u desnom koljenu');
    check('the reply goes to the person who signed up', s._replyto === 'test@example.com');
    check('a person leaves the bots\' trap empty, so FormSubmit passes the sign-up on', s._honey === '', JSON.stringify(s._honey));
    check('FormSubmit is not asked to mail the address typed in (no _autoresponse)', !('_autoresponse' in s), Object.keys(s).join(', '));
    check('the subject names the person and the level',
      /Test Klijent/.test(s._subject) && /Srednji nivo/.test(s._subject), s._subject);
    check('the success screen shows',
      await page.evaluate(() => !document.getElementById('joinSuccess').hidden));

    // A bot fills every field it finds, the hidden trap too.
    {
      const bot = await browser.newPage();
      const botSent = await stubFormSubmit(bot);
      await bot.goto(BASE + '/');
      await bot.evaluate(() => { document.querySelectorAll('input[name="_honey"]').forEach(i => { i.value = 'http://spam.example'; }); });
      await bot.fill('#cName', 'Bot'); await bot.fill('#cEmail', 'bot@example.com'); await bot.fill('#cMessage', 'Buy now');
      await bot.click('#contactForm button[type="submit"]');
      await bot.waitForTimeout(400);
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
    await page.waitForTimeout(400);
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
      await page.waitForTimeout(500);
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
    await page.waitForTimeout(400);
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
    await page.waitForTimeout(500);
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
      await page.waitForTimeout(600);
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
      await page.waitForTimeout(600);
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
    await page.waitForTimeout(500);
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
    await page.waitForTimeout(500);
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

  // ---- 5f. FormSubmit answers only after it has sent the mail, so a slow
  //          answer is normal. A sign-up
  //          that arrives must not be reported as failed: the wait is longer
  //          than the morning check's (provjera.js, confirmed on an iPhone),
  //          and the send is a plain fetch, as there. With no answer at all
  //          the visitor is told it may still have arrived.
  {
    console.log('\n5f. A slow FormSubmit');
    const src = fs.readFileSync(path.join(__dirname, '..', 'script.js'), 'utf8');
    const wait = Number((src.match(/const SEND_TIMEOUT = (\d+);/) || [])[1]);
    const morning = Number((fs.readFileSync(path.join(__dirname, '..', 'provjera.js'), 'utf8').match(/const CHECK_TIMEOUT = (\d+);/) || [])[1]);
    check('the sign-up waits for FormSubmit at least as long as the morning check does', wait >= morning && morning > 0, `${wait} / ${morning}`);

    // The page's own timeout made short, so the test does not wait 20 s.
    const withTimeout = (page, ms) => patchScript(page, [[/const SEND_TIMEOUT = \d+;/, `const SEND_TIMEOUT = ${ms};`]]);
    const sendSignUp = async page => {
      await page.goto(BASE + '/');
      await page.click('#navJoin');
      await fillContact(page);
      await page.click('#joinNext');
      await answerAll(page);
      await page.click('#joinSubmit');
    };

    {
      const page = await browser.newPage();
      await page.addInitScript(() => {
        const real = window.fetch;
        window.__inits = [];
        window.fetch = function (url, init) {
          window.__inits.push({ url: String(url), keepalive: !!(init && init.keepalive) });
          return real.apply(this, arguments);
        };
      });
      await withTimeout(page, 3000);
      await page.route('**/formsubmit.co/**', async route => {
        await new Promise(r => setTimeout(r, 1500));
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"true"}' });
      });
      await sendSignUp(page);
      await page.waitForTimeout(2500);
      const done = await page.evaluate(() => !document.getElementById('joinSuccess').hidden);
      check('a slow answer that comes within the wait ends on the success screen', done);
      const inits = await page.evaluate(() => window.__inits.filter(i => /formsubmit\.co/.test(i.url)));
      check('the sign-up is sent as a plain fetch, without keepalive', inits.length === 1 && !inits[0].keepalive, JSON.stringify(inits));
      await page.close();
    }
    {
      const page = await browser.newPage();
      await withTimeout(page, 1000);
      let release;
      const held = new Promise(r => { release = r; });
      await page.route('**/formsubmit.co/**', async route => {
        await held;
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"true"}' }).catch(() => {});
      });
      await sendSignUp(page);
      await page.waitForTimeout(1600);
      const after = await page.evaluate(() => ({
        toast: document.getElementById('toast').textContent,
        success: !document.getElementById('joinSuccess').hidden,
        fallback: !!document.querySelector('#joinForm .send-fallback:not([hidden])'),
        button: !document.getElementById('joinSubmit').disabled
      }));
      check('with no answer in time: no success claimed, and the other ways are offered', !after.success && after.fallback && after.button, JSON.stringify(after));
      check('the visitor is told it may still have arrived, and to make sure another way',
        /potvrda/.test(after.toast) && /možda je ipak stigla/i.test(after.toast) && /ispod/.test(after.toast), after.toast);
      release();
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
