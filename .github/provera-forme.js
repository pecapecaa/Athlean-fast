// Dnevna provera forme, kao pravi posetilac: otvori sajt u pregledaču,
// popuni kontakt formu i pošalji je kroz kod sajta (isti put kao prijava):
// pregledač ode na FormSubmit, a on ga, kad pošalje mejl, vrati na sajt.
// Probna poruka ide na adresu za prijave (Marko) sa naslovom da nije prijava.
//
// Pokreće se ručno sa kućnog računara: sa GitHub servera FormSubmit-ova
// zaštita od botova je ne pušta (vidi .github/workflows/provera-forme.yml).
// Izlaz 0 = FormSubmit je primio poruku i vratio na sajt; inače piše šta tačno ne valja.
//
//   SITE=https://athleanfast.com/ FORM_EMAIL=markosima14@gmail.com node .github/provera-forme.js
//
// Meri rezervni put (FormSubmit): Web3Forms, glavni put sajta, ovde je
// blokiran, pa sajt šalje preko FormSubmit-a (sa ključem u script.js naslov
// tada počinje sa "⚠ Web3Forms ne radi"). Glavni put meri jutarnja
// provera sa Markovog telefona (provjera.js).
const { chromium } = require('playwright');

const SUBJECT = 'dnevna provera forme (automatski, nije prijava)';
const MESSAGE = 'Ovo je automatska provera da forma na sajtu radi i da prijave stižu na ovu adresu. '
  + 'Ne treba ništa da radiš. Ako ovaj mejl jednog jutra ne stigne, javi Petru.';
// FormSubmit can take over a minute (65 s on 15 Dec 2026); the site itself
// gives up after 120 s.
const WAIT_FOR_ANSWER = 150000;

// What FormSubmit's answer means, in words the maintainer acts on. The site
// posts the form to FormSubmit as a normal page; on success FormSubmit sends
// the browser back to the site, so an answer looked at here is a page of its
// own: a notice, an error, or its protection.
function verdict(status, contentType, body) {
  if (/cloudflare|just a moment|cf-chl/i.test(body) || status === 403) {
    return {
      ok: false,
      why: 'FormSubmit-ova zaštita od botova (Cloudflare) nije pustila automatsku proveru sa GitHub servera. '
        + 'To ne znači da forma ne radi posetiocima: pošalji jednu poruku sa sajta sa telefona i proveri da li stiže.'
    };
  }
  if (/activat/i.test(body)) {
    return {
      ok: false,
      why: 'Adresa za prijave još nije aktivirana na FormSubmit-u: Marko treba da otvori mejl od FormSubmit-a '
        + '(pogledati i Spam/Promocije) i klikne "Activate Form". Dok to ne uradi, prijave mu ne stižu.'
    };
  }
  if (status >= 400) return { ok: false, why: `FormSubmit nije odgovorio kako treba (HTTP ${status}, ${contentType || 'bez tipa'}).` };
  const title = (body.match(/<title>([^<]*)<\/title>/i) || [])[1] || body.replace(/<[^>]+>/g, ' ').trim().slice(0, 120);
  return { ok: false, why: `FormSubmit nije vratio posetioca na sajt, nego je pokazao svoju stranicu: "${title.trim()}".` };
}

// The thank-you on the page, if any: showToast marks it with a check mark.
const toastOf = page => page.evaluate(() => {
  const el = document.getElementById('toast');
  return el && el.classList.contains('active') ? { text: el.textContent, thanks: !!el.querySelector('.toast-check') } : null;
});

async function check(page, { site, email }) {
  // The backup never fires from here (see the note at the top).
  await page.route('**/api.web3forms.com/**', route => route.abort());

  await page.goto(site, { waitUntil: 'load', timeout: 60000 });
  await page.locator('#contactForm').scrollIntoViewIfNeeded();
  await page.fill('#cName', 'Dnevna provera');
  await page.fill('#cEmail', email);
  await page.fill('#cSubject', SUBJECT);
  await page.fill('#cMessage', MESSAGE);

  // Everything between the page and FormSubmit, for the log when it fails.
  const trail = [];
  let posted = null;
  page.on('response', r => {
    if (!r.url().includes('formsubmit.co/')) return;
    const cf = r.headers()['cf-mitigated'];
    trail.push(`${r.request().method()} ${r.status()}${cf ? ` (cf-mitigated: ${cf})` : ''}`);
    if (r.request().method() === 'POST' && !posted) posted = r;
  });
  page.on('requestfailed', req => {
    if (req.url().includes('formsubmit.co/')) trail.push(`${req.method()} nije prošao: ${(req.failure() || {}).errorText || '?'}`);
  });

  // Off to FormSubmit; the next page is the answer: the site again (sent),
  // a FormSubmit page, or the browser's own error page. A plain click, as
  // page.click would itself wait for FormSubmit.
  const landed = page.waitForEvent('domcontentloaded', { timeout: WAIT_FOR_ANSWER }).then(() => true, () => false);
  await page.evaluate(() => document.querySelector('#contactForm button[type="submit"]').click());
  if (!(await landed)) {
    const toast = await toastOf(page).catch(() => null);
    return withTrail({ ok: false, why: `FormSubmit nije odgovorio ni za ${WAIT_FOR_ANSWER / 1000} s.`
      + (toast ? ` Posetilac je video: "${toast.text.trim()}".` : '') }, trail);
  }
  await page.waitForTimeout(600);              // the site's own start, the last network events

  if (page.url().startsWith(new URL(site).origin)) {
    const toast = await toastOf(page).catch(() => null);
    if (posted && toast && toast.thanks) return { ok: true, why: 'FormSubmit je primio probnu poruku i vratio posetioca na sajt.' };
    if (!posted) return withTrail({ ok: false, why: `Poruka nije ni otišla FormSubmit-u. Posetilac je video: "${toast ? toast.text.trim() : 'ništa'}".` }, trail);
    return withTrail({ ok: false, why: 'FormSubmit je primio poruku, ali sajt posetiocu nije pokazao potvrdu.' }, trail);
  }
  if (posted) {
    const body = await posted.text().catch(() => '');
    return withTrail(verdict(posted.status(), posted.headers()['content-type'], body), trail);
  }
  // FormSubmit never answered the message: is its protection stopping this
  // machine outright? One plain visit to its home page tells.
  if (await challenged(page.context())) return withTrail(verdict(403, 'text/html', 'cloudflare'), trail);
  return withTrail({ ok: false, why: 'Poruka nije stigla do FormSubmit-a: pregledač nije mogao da je pošalje.' }, trail);
}

async function challenged(context) {
  const probe = await context.newPage();
  try {
    const res = await probe.goto('https://formsubmit.co/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    return (res && res.status() === 403) || /just a moment|attention required/i.test(await probe.title());
  } catch (err) {
    return false;
  } finally {
    await probe.close();
  }
}

function withTrail(result, trail) {
  return trail.length ? { ...result, why: `${result.why}\nMreža: ${trail.join('; ')}` } : result;
}

module.exports = { check, verdict };

if (require.main === module) {
  const site = process.env.SITE;
  const email = process.env.FORM_EMAIL;
  if (!site || !email) {
    console.log('Nedostaje SITE ili FORM_EMAIL.');
    process.exit(2);
  }
  (async () => {
    const browser = await chromium.launch();
    let result;
    try {
      // A context of its own: the check opens a second page when FormSubmit is silent
      const context = await browser.newContext({ locale: 'sr-RS' });
      const page = await context.newPage();
      result = await check(page, { site, email });
    } catch (err) {
      result = { ok: false, why: 'Provera se srušila: ' + err.message };
    } finally {
      await browser.close();
    }
    console.log(result.why);
    process.exit(result.ok ? 0 : 1);
  })();
}
