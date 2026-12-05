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

const CASES = [
  { name: 'FormSubmit takes it: the check passes', status: 200, type: 'application/json', body: '{"success":"true"}', ok: true, why: /primio/ },
  { name: 'address not activated yet: says Marko must click Activate', status: 200, type: 'application/json',
    body: '{"success":"false","message":"This form needs Activation. We\'ve sent you an email containing an \'Activate Form\' button."}', ok: false, why: /Activate Form/ },
  { name: 'Cloudflare blocks the robot: says it is not a fault for visitors', status: 403, type: 'text/html', body: CHALLENGE, ok: false, why: /Cloudflare.*telefona/s },
  { name: 'FormSubmit down: says so', status: 500, type: 'text/html', body: 'Internal error', ok: false, why: /nije odgovorio kako treba/ },
  // The message never gets an answer (blocked before it is sent): the check
  // looks at FormSubmit's home page to tell protection from anything else.
  { name: 'stopped before sending, protection on the home page: names the protection', abort: true,
    home: { status: 403, body: CHALLENGE }, ok: false, why: /Cloudflare.*\nMreža: POST nije prošao/s },
  { name: 'stopped before sending, home page fine: says what the visitor saw', abort: true,
    home: { status: 200, body: '<title>FormSubmit</title>' }, ok: false, why: /nije stigla do FormSubmit-a.*video: "[^"]+"/s }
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
      sent.push(JSON.parse(route.request().postData() || '{}'));
      if (c.abort) return route.abort('failed');
      return route.fulfill({ status: c.status, contentType: c.type, body: c.body });
    });
    // As once the backup key is set: the check must still never reach it
    await page.route(/\/script\.js/, async route => {
      const res = await route.fetch();
      const code = (await res.text()).replace("BACKUP_FORM_KEY = ''", "BACKUP_FORM_KEY = 'test-key'");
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
    expect(`  ...and the backup service is never called (${c.name.split(':')[0]})`, backup === 0, `${backup} calls`);
    await context.close();
  }
  await browser.close();
  console.log(failures ? `\n${failures} failed` : '\nAll passed');
  process.exit(failures ? 1 : 0);
})();
