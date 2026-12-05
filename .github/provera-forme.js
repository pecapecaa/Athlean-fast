// Dnevna provera forme, kao pravi posetilac: otvori sajt u pregledaču,
// popuni kontakt formu i pošalji je kroz kod sajta (isti put kao prijava).
// Probna poruka ide na adresu za prijave (Marko) sa naslovom da nije prijava.
//
// Pokreće je .github/workflows/provera-forme.yml. Izlaz 0 = FormSubmit je
// primio poruku; sve ostalo pada sa porukom šta tačno ne valja, a GitHub
// tada šalje mejl vlasniku repozitorijuma.
//
//   SITE=https://pecapecaa.github.io/Athlean-fast/ node .github/provera-forme.js
//
// Rezervni servis (Web3Forms) se ovde nikad ne poziva: provera meri samo
// FormSubmit, i ne sme da šalje održavaocu "FormSubmit ne radi" zbog sebe.
const { chromium } = require('playwright');

const SUBJECT = 'dnevna provera forme (automatski, nije prijava)';
const MESSAGE = 'Ovo je automatska provera da forma na sajtu radi i da prijave stižu na ovu adresu. '
  + 'Ne treba ništa da radiš. Ako ovaj mejl jednog jutra ne stigne, javi Petru.';
const WAIT_FOR_ANSWER = 45000;

// What FormSubmit's answer means, in words the maintainer acts on.
function verdict(status, contentType, body) {
  if (/cloudflare|just a moment|cf-chl/i.test(body) || status === 403) {
    return {
      ok: false,
      why: 'FormSubmit-ova zaštita od botova (Cloudflare) nije pustila automatsku proveru sa GitHub servera. '
        + 'To ne znači da forma ne radi posetiocima: pošalji jednu poruku sa sajta sa telefona i proveri da li stiže.'
    };
  }
  let json = null;
  try { json = JSON.parse(body); } catch (err) { /* not JSON: handled below */ }
  if (!json) return { ok: false, why: `FormSubmit nije odgovorio kako treba (HTTP ${status}, ${contentType || 'bez tipa'}).` };
  if (json.success === true || json.success === 'true') return { ok: true, why: 'FormSubmit je primio probnu poruku.' };
  if (/activat/i.test(json.message || '')) {
    return {
      ok: false,
      why: 'Adresa za prijave još nije aktivirana na FormSubmit-u: Marko treba da otvori mejl od FormSubmit-a '
        + '(pogledati i Spam/Promocije) i klikne "Activate Form". Dok to ne uradi, prijave mu ne stižu.'
    };
  }
  return { ok: false, why: `FormSubmit je odbio poruku: ${json.message || body.slice(0, 200)}` };
}

async function check(page, { site, email }) {
  // The backup never fires from here (see the note at the top).
  await page.route('**/api.web3forms.com/**', route => route.abort());

  await page.goto(site, { waitUntil: 'load', timeout: 60000 });
  await page.locator('#contactForm').scrollIntoViewIfNeeded();
  await page.fill('#cName', 'Dnevna provera');
  await page.fill('#cEmail', email);
  await page.fill('#cSubject', SUBJECT);
  await page.fill('#cMessage', MESSAGE);

  const answer = page.waitForResponse(r => r.url().includes('formsubmit.co/') && r.request().method() === 'POST',
    { timeout: WAIT_FOR_ANSWER });
  await page.click('#contactForm button[type="submit"]');
  let res;
  try {
    res = await answer;
  } catch (err) {
    return { ok: false, why: `FormSubmit nije odgovorio za ${WAIT_FOR_ANSWER / 1000} s (ne radi ili je spor).` };
  }
  const body = await res.text().catch(() => '');
  const result = verdict(res.status(), res.headers()['content-type'], body);
  if (!result.ok) return result;

  // FormSubmit took it; the visitor must also see the thank-you, not an error.
  const shown = await page.waitForFunction(() => {
    const toast = document.getElementById('toast');
    // showToast marks success with a check mark; an error message has none
    return toast && toast.classList.contains('active') && toast.querySelector('.toast-check') ? toast.textContent : false;
  }, null, { timeout: 5000 }).then(h => h.jsonValue()).catch(() => '');
  if (!shown) return { ok: false, why: 'FormSubmit je primio poruku, ali sajt posetiocu nije pokazao potvrdu.' };
  return result;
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
      const page = await browser.newPage({ locale: 'sr-RS' });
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
