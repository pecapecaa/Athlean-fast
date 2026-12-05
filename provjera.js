// Jutarnja provera forme sa Markovog telefona. iPhone automatizacija
// (Shortcuts, README "Jutarnja provera") svako jutro otvori
// provjera#jutro, a ova stranica pošalje probnu poruku kroz FormSubmit na
// adresu za prijave, iz pravog pregledača, kao posetilac. Sa servera to ne
// ide: FormSubmit-ova zaštita od botova pušta samo prave pregledače.
//
// Šalje samo kad adresa ima #jutro (slučajna poseta ne šalje ništa) i
// najviše jednom dnevno na istom telefonu (ako se stranica otvori dvaput).
'use strict';

// Isto kao RECIPIENT_EMAIL u script.js; test (tests/provera.spec.js) pazi.
const CHECK_ENDPOINT = 'https://formsubmit.co/ajax/markosima14@gmail.com';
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

function reasonOf(err, data) {
  if (err && err.name === 'AbortError') return 'FormSubmit se nije javio za 15 sekundi';
  if (data && /activat/i.test(data.message || '')) {
    return 'adresa nije aktivirana: u mejlu od FormSubmit-a klikni "Activate Form"';
  }
  if (data && data.message) return 'FormSubmit: ' + String(data.message).slice(0, 140);
  return 'veza sa FormSubmit-om nije uspjela';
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
    const res = await fetch(CHECK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        _subject: 'AthLean Fast | Jutarnja provjera forme (automatski, nije prijava)',
        _template: 'table',
        _captcha: 'false',
        'Poruka': 'Ovo je automatska jutarnja provjera sa tvog telefona: forma na sajtu radi i prijave '
          + 'stižu na ovu adresu. Ne treba ništa da radiš. Ako ovaj mejl jednog jutra ne stigne, javi Petru.',
        'Poslato': today() + ' ' + clock()
      }),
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

document.addEventListener('DOMContentLoaded', () => {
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
