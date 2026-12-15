// Jutarnja provera forme sa Markovog telefona. iPhone automatizacija
// (Shortcuts, README "Jutarnja provera") svako jutro otvori
// provjera#jutro, a ova stranica pošalje probnu poruku istim putem kao
// prijave (Web3Forms, a bez ključa FormSubmit) na adresu za prijave, iz
// pravog pregledača, kao posetilac.
//
// Šalje samo kad adresa ima #jutro (slučajna poseta ne šalje ništa) i
// najviše jednom dnevno na istom telefonu (ako se stranica otvori dvaput).
'use strict';

// Isto kao WEB3FORMS_KEY i RECIPIENT_EMAIL u script.js; test
// (tests/provera.spec.js) pazi. Sa ključem ide preko Web3Forms-a, bez njega
// preko FormSubmit-a.
const CHECK_KEY = 'ac80644d-7195-497c-aba4-2962069aecf4';
const CHECK_ENDPOINT = 'https://formsubmit.co/ajax/markosima14@gmail.com';
const CHECK_WEB3FORMS = 'https://api.web3forms.com/submit';
const CHECK_HASH = '#jutro';
const CHECK_DAY_KEY = 'afProvjeraDan';
const CHECK_TIMEOUT = 15000;

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const clock = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// Private mode or blocked storage: the check still sends, it just can't
// remember that it already did today.
function sentToday() {
  try {
    const v = localStorage.getItem(CHECK_DAY_KEY) || '';
    return v.startsWith(today() + ' ') ? v.slice(11) : '';
  } catch (err) {
    return '';
  }
}
function rememberSent() {
  try { localStorage.setItem(CHECK_DAY_KEY, today() + ' ' + clock()); } catch (err) { /* see sentToday */ }
}

function show(state, title, detail, button) {
  document.getElementById('check').dataset.state = state;
  document.getElementById('checkTitle').textContent = title;
  document.getElementById('checkDetail').textContent = detail;
  const btn = document.getElementById('checkAgain');
  btn.hidden = !button;
  if (button) btn.textContent = button;
}

const SERVICE = CHECK_KEY ? 'Web3Forms' : 'FormSubmit';

function reasonOf(err, data) {
  if (err && err.name === 'AbortError') return SERVICE + ' se nije javio za ' + CHECK_TIMEOUT / 1000 + ' sekundi';
  if (!CHECK_KEY && data && /activat/i.test(data.message || '')) {
    return 'adresa nije aktivirana: u mejlu od FormSubmit-a klikni "Activate Form"';
  }
  if (data && data.message) return SERVICE + ': ' + String(data.message).slice(0, 140);
  return 'veza sa ' + SERVICE + '-om nije uspjela';
}

// The test message, as the service in use takes it.
function checkRequest() {
  const subject = 'AthLean Fast | Jutarnja provjera forme (automatski, nije prijava)';
  const fields = {
    'Poruka': 'Ovo je automatska jutarnja provjera sa tvog telefona: forma na sajtu radi i prijave '
      + 'stižu na ovu adresu. Ne treba ništa da radiš. Ako ovaj mejl jednog jutra ne stigne, javi Petru.',
    'Poslato': today() + ' ' + clock()
  };
  return CHECK_KEY
    ? { url: CHECK_WEB3FORMS, body: Object.assign({ access_key: CHECK_KEY, subject, from_name: 'AthLean Fast' }, fields) }
    : { url: CHECK_ENDPOINT, body: Object.assign({ _subject: subject, _template: 'table', _captcha: 'false' }, fields) };
}

let sending = false;
async function send() {
  if (sending) return;
  if (navigator.onLine === false) {
    show('waiting', 'Čeka internet…', 'Poruka se šalje sama čim se telefon poveže.');
    return;
  }
  sending = true;
  show('sending', 'Šalje se…', '');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT);
  let data = null;
  try {
    const req = checkRequest();
    const res = await fetch(req.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(req.body),
      signal: abort.signal
    });
    data = await res.json().catch(() => null);
    if (!res.ok || !data || (data.success !== true && data.success !== 'true')) throw new Error('rejected');
    rememberSent();
    show('ok', 'Poslato ✓', 'Probna poruka stiže na mejl za par minuta. Možeš da zatvoriš ovu stranicu.');
  } catch (err) {
    show('error', 'Nije poslato', `Razlog: ${reasonOf(err, data)}. Pokušaj ponovo, a ako opet ne prođe, javi Petru.`, 'Pokušaj ponovo');
  } finally {
    clearTimeout(timer);
    sending = false;
  }
}

// ===== Dijagnostika (provjera#dijagnoza) =====
// Za održavaoca, kad prijave sa sajta ne prolaze: pošalje FormSubmit-u tri
// probne poruke (Marku stižu kao "DIJAGNOSTIKA, nije prijava") i za svaku
// ispiše šta se tačno desilo: posle koliko sekundi je stigao odgovor, status
// i šta je FormSubmit rekao. Čeka do DIAG_TIMEOUT po poruci, jednu po jednu.
//   1. kratka poruka, JSON (kao jutarnja provera)
//   2. poruka kao prijava sa sajta, JSON (isti put kao prijava)
//   3. ista poruka kao obična forma (bez CORS predprovere)
// Ništa ne šalje dok se ne pritisne "Pokreni".
const DIAG_HASH = '#dijagnoza';
const DIAG_TIMEOUT = 75000;

const since = t0 => ((performance.now() - t0) / 1000).toFixed(1);

function diagSignUp(n) {
  const stamp = today() + ' ' + clock();
  return {
    _subject: 'AthLean Fast | DIJAGNOSTIKA ' + n + ' (automatski, nije prijava) | ' + stamp,
    _template: 'table',
    _captcha: 'false',
    _honey: '',
    _replyto: 'markosima14@gmail.com',
    'Datum i vrijeme': stamp,
    'Ime i prezime': 'Dijagnostika ' + n,
    'Email': 'markosima14@gmail.com',
    'Telefon': '-',
    'Koji su ti ciljevi?': 'Proba (nije prijava)',
    'Povrede, zdravstvena ograničenja ili napomene': 'Proba sa slovima č ć ž š đ'
  };
}

const DIAG_TESTS = [
  {
    label: '1. kratka (JSON)',
    init: () => ({
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        _subject: 'AthLean Fast | DIJAGNOSTIKA 1 (automatski, nije prijava) | ' + today() + ' ' + clock(),
        _template: 'table',
        _captcha: 'false',
        'Poruka': 'Dijagnostika forme, nije prijava.'
      })
    })
  },
  {
    label: '2. kao prijava (JSON)',
    init: () => ({
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(diagSignUp(2))
    })
  },
  {
    label: '3. kao prijava (obična forma)',
    init: () => ({
      headers: { 'Accept': 'application/json' },
      body: new URLSearchParams(diagSignUp(3))
    })
  }
];

async function diagOne(test, onTick) {
  const t0 = performance.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), DIAG_TIMEOUT);
  const tick = setInterval(() => onTick('čeka… ' + since(t0) + ' s'), 500);
  try {
    const res = await fetch(CHECK_ENDPOINT, Object.assign({ method: 'POST', signal: abort.signal }, test.init()));
    const at = since(t0);
    const text = (await res.text()).replace(/\s+/g, ' ').trim();
    return 'HTTP ' + res.status + ' posle ' + at + ' s (' + (res.headers.get('content-type') || 'bez tipa').split(';')[0]
      + '): ' + (text.slice(0, 220) || '(prazno)');
  } catch (err) {
    if (err && err.name === 'AbortError') return 'BEZ ODGOVORA ni posle ' + DIAG_TIMEOUT / 1000 + ' s';
    return 'GREŠKA posle ' + since(t0) + ' s: ' + (err && err.name) + ': ' + (err && err.message);
  } finally {
    clearTimeout(timer);
    clearInterval(tick);
  }
}

let diagRunning = false;
async function runDiag() {
  if (diagRunning) return;
  diagRunning = true;
  const detail = document.getElementById('checkDetail');
  detail.style.whiteSpace = 'pre-line';
  detail.style.textAlign = 'left';
  const lines = DIAG_TESTS.map(t => t.label + ': čeka red');
  const render = () => { detail.textContent = lines.join('\n\n') + '\n\n' + navigator.userAgent; };
  show('sending', 'Dijagnostika radi…', '');
  render();
  for (let i = 0; i < DIAG_TESTS.length; i++) {
    lines[i] = DIAG_TESTS[i].label + ': šalje se…';
    render();
    const result = await diagOne(DIAG_TESTS[i], now => { lines[i] = DIAG_TESTS[i].label + ': ' + now; render(); });
    lines[i] = DIAG_TESTS[i].label + ': ' + result;
    render();
  }
  document.getElementById('check').dataset.state = 'ok';
  document.getElementById('checkTitle').textContent = 'Dijagnostika gotova';
  const btn = document.getElementById('checkAgain');
  btn.textContent = 'Pokreni ponovo';
  btn.hidden = false;
  diagRunning = false;
}

document.addEventListener('DOMContentLoaded', () => {
  if (location.hash === DIAG_HASH) {
    document.getElementById('checkAgain').addEventListener('click', runDiag);
    show('idle', 'Dijagnostika forme',
      'Šalje FormSubmit-u 3 probne poruke (Marku stižu 3 mejla "DIJAGNOSTIKA, nije prijava") i ispiše šta je '
      + 'FormSubmit odgovorio i za koliko sekundi. Traje do 4 minuta; ne zatvaraj stranicu dok ne piše "gotova".',
      'Pokreni');
    return;
  }
  document.getElementById('checkAgain').addEventListener('click', send);
  if (location.hash !== CHECK_HASH) {
    show('idle', 'Jutarnja provjera forme', 'Ovu stranicu otvara automatizacija na telefonu. Otvorena ovako, ne šalje ništa.');
    return;
  }
  const at = sentToday();
  if (at) {
    show('ok', 'Danas je već poslato ✓', `Probna poruka je poslata danas u ${at}. Možeš da zatvoriš ovu stranicu.`, 'Pošalji ipak');
    return;
  }
  // Opened while offline (a morning with no signal): send once it connects.
  window.addEventListener('online', () => {
    if (document.getElementById('check').dataset.state === 'waiting') send();
  });
  send();
});
