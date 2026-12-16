// Provera zdravlja sajta: sve što može da obori sajt, a da se to ne vidi
// odmah. Pokreće je GitHub (provera-forme.yml dva puta dnevno, objava.yml
// posle svake objave); kad nešto ne valja, provera padne i GitHub pošalje mejl
// održavaocu, sa objašnjenjem šta treba uraditi.
//
//   node .github/zdravlje.js            sve provere jednom
//   node .github/zdravlje.js --mejl f   i zapiše mejl za Marka u f (JSON:
//                                       subject, html, text; .github/mejl.js)
//   node .github/zdravlje.js --objava   prvo sačeka (do 10 min) da sajt
//                                       služi baš ove fajlove iz repozitorijuma,
//                                       pa provere sajta (bez domena, DNS-a i
//                                       sertifikata: to je dnevna provera)
//
// Bez paketa: samo Node (20+). Iz ovog okruženja (Claude) neki servisi nisu
// dostupni, pa se pokreće na GitHub-u.

const fs = require('fs');
const path = require('path');
const tls = require('tls');
const crypto = require('crypto');

const SITE = process.env.SITE || 'https://athleanfast.com/';
const HOST = new URL(SITE).hostname;
const ROOT = path.join(__dirname, '..');

// Koliko dana ranije da javi. Cloudflare sam produžava domen (prvi pokušaj
// 30 dana pre isteka) i sertifikat (oko 30 dana pre isteka); ako je ostalo
// manje od ovoga, samo produženje nije uspelo.
const DOMAIN_MIN_DAYS = 25;
const CERT_MIN_DAYS = 7;
const SECURITY_TXT_MIN_DAYS = 30;

// Stranice iz repozitorijuma i adrese na kojima ih sajt služi.
const PAGES = {
  'index.html': '',
  'nivo.html': 'nivo?n=pocetni',
  'privatnost.html': 'privatnost',
  'provjera.html': 'provjera',
  '404.html': 'nema-ove-stranice-provera'
};

const DAY = 24 * 60 * 60 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const daysUntil = date => Math.floor((new Date(date) - Date.now()) / DAY);
// A check that could not be done (an outside service did not answer), as
// opposed to one that found a problem: ⚠️ in the report, not a failure.
class Warn extends Error {}
const sha1 = buf => crypto.createHash('sha1').update(buf).digest('hex');

// fetch with a timeout and three tries, so one slow answer is not an alarm.
async function get(url, options = {}) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      return await fetch(url, { redirect: 'manual', ...options, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      last = e;
      await sleep(5000 * (i + 1));
    }
  }
  throw new Error(`${url} se ne otvara (${last && last.cause ? last.cause.code || last.cause.message : last && last.message})`);
}

async function text(url, wantStatus = 200) {
  const r = await get(url);
  if (r.status !== wantStatus) throw new Error(`${url} vraća ${r.status}, treba ${wantStatus}`);
  return r.text();
}

// Cloudflare may one day add its own tags to a page; they are not ours.
const ownHtml = html => html.replace(/<script[^>]*cloudflareinsights[^>]*><\/script>/g, '').replace(/<!--\s*Cloudflare[\s\S]*?-->/g, '');

// ---------------------------------------------------------------- provere

const checks = [];
// What the trainer's daily email shows besides ✅/❌ (.github/mejl.js).
const facts = { site: SITE };
const check = (name, run) => checks.push({ name, run, daily: false });
// Domain, DNS, certificate: not about a deploy, so only in the daily run.
const daily = (name, run) => checks.push({ name, run, daily: true });

check('Početna strana i formulari', async () => {
  const html = await text(SITE);
  for (const id of ['joinForm', 'contactForm']) {
    if (!html.includes(`id="${id}"`)) throw new Error(`na početnoj nema forme #${id}`);
  }
  if (!html.includes('Content-Security-Policy')) throw new Error('na početnoj nema Content-Security-Policy');
  return 'radi, obe forme su tu';
});

check('Sve stranice', async () => {
  const sitemap = await text(SITE + 'sitemap.xml');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  if (urls.length === 0) throw new Error('sitemap.xml nema nijednu adresu');
  for (const extra of ['privatnost', 'provjera', 'robots.txt', '.well-known/security.txt', 'site.webmanifest']) urls.push(SITE + extra);
  for (const url of urls) await text(url);
  await text(SITE + PAGES['404.html'], 404);
  return `${urls.length} adresa vraća 200, nepostojeća strana 404`;
});

// Every stylesheet and script a page loads, with the ?v= stamp checked
// against the file's contents: catches a file that is missing or old.
check('CSS i JS (sa otiscima)', async () => {
  let count = 0;
  for (const page of Object.values(PAGES)) {
    const pageUrl = SITE + page;
    const r = await get(pageUrl);
    const html = await r.text();
    for (const m of html.matchAll(/(?:href|src)="([\w.-]+\.(?:css|js))\?v=(\w+)"/g)) {
      const url = new URL(`${m[1]}?v=${m[2]}`, pageUrl).href;
      const a = await get(url);
      if (a.status !== 200) throw new Error(`${url} vraća ${a.status}`);
      const got = sha1(Buffer.from(await a.arrayBuffer())).slice(0, 8);
      if (got !== m[2]) throw new Error(`${url}: sadržaj ne odgovara otisku (${got}); posetioci dobijaju staru verziju`);
      count++;
    }
  }
  return `${count} fajlova, svi otisci tačni`;
});

check('Slike, fontovi i ostali fajlovi', async () => {
  const seen = new Set();
  for (const page of ['', 'nivo?n=pocetni']) {
    const html = await (await get(SITE + page)).text();
    for (const m of html.matchAll(/(?:src|href|poster|content)="((?:images|fonts)\/[^"?#]+)"|srcset="([^"]+)"/g)) {
      const list = m[1] ? [m[1]] : m[2].split(',').map(s => s.trim().split(/\s+/)[0]);
      for (const p of list) if (/^(images|fonts)\//.test(p)) seen.add(p);
    }
  }
  const data = await (await get(SITE + 'data.js')).text();
  for (const m of data.matchAll(/'(images\/[^']+)'/g)) seen.add(m[1]);
  for (const p of seen) {
    const r = await get(SITE + p, { method: 'HEAD' });
    if (r.status !== 200) throw new Error(`${SITE + p} vraća ${r.status}`);
  }
  return `${seen.size} fajlova`;
});

// Videos go through worker.js (Safari needs parts of the file). On the free
// plan a Worker has 100.000 requests a day; past that, videos answer 429.
check('Videi (Safari, delovi fajla)', async () => {
  const data = await (await get(SITE + 'data.js')).text();
  const home = await (await get(SITE)).text();
  const videos = new Set([...(data + home).matchAll(/videos\/[\w-]+\.mp4/g)].map(m => m[0]));
  if (videos.size === 0) throw new Error('nijedan video nije nađen u data.js i na početnoj');
  for (const v of videos) {
    const r = await get(SITE + v, { headers: { Range: 'bytes=0-1' } });
    if (r.status === 429) throw new Error(`${v}: 429, potrošen dnevni besplatni limit Workera (100.000 zahteva). Videi ne rade do 1-2h noću (po našem vremenu), kad se limit obnovi. Ako se ponavlja: Cloudflare → Workers plan Paid (5 $ mesečno).`);
    if (r.status !== 206 || !/^bytes 0-1\/\d+$/.test(r.headers.get('content-range') || '')) {
      throw new Error(`${v}: vraća ${r.status} ${r.headers.get('content-range') || ''}, treba 206 (worker.js ne radi; na iPhone-u video neće da krene)`);
    }
    await r.arrayBuffer();
  }
  return `${videos.size} videa vraća 206`;
});

check('Preusmeravanja (http, www)', async () => {
  const cases = [
    [`http://${HOST}/`, `https://${HOST}/`],
    [`https://www.${HOST}/nivo?n=srednji`, `https://${HOST}/nivo?n=srednji`],
    [`http://www.${HOST}/`, null]
  ];
  for (const [from, to] of cases) {
    // Follow up to three hops; the last address must be the https site.
    let url = from;
    for (let hop = 0; hop < 3; hop++) {
      const r = await get(url);
      if (r.status < 300 || r.status > 399) break;
      if (hop === 0 && ![301, 308].includes(r.status)) throw new Error(`${from} preusmerava sa ${r.status}, treba 301`);
      url = new URL(r.headers.get('location'), url).href;
    }
    const want = to || `https://${HOST}/`;
    if (url !== want) throw new Error(`${from} završi na ${url}, treba ${want}`);
  }
  return 'http i www vode na https://' + HOST;
});

check('Bezbednosna zaglavlja', async () => {
  const r = await get(SITE);
  await r.arrayBuffer();
  const want = { 'strict-transport-security': /max-age=\d{7,}/, 'x-content-type-options': /nosniff/, 'x-frame-options': /DENY/i };
  for (const [name, re] of Object.entries(want)) {
    if (!re.test(r.headers.get(name) || '')) throw new Error(`nema zaglavlja ${name} (fajl _headers?)`);
  }
  return 'HSTS, nosniff, X-Frame-Options';
});

function certificate(host) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: 443, servername: host, timeout: 20000 }, () => {
      const cert = socket.getPeerCertificate();
      const ok = socket.authorized;
      const error = socket.authorizationError;
      socket.end();
      if (!ok) reject(new Error(`${host}: sertifikat nije ispravan (${error})`));
      else resolve(cert);
    });
    socket.on('error', e => reject(new Error(`${host}: HTTPS ne radi (${e.code || e.message})`)));
    socket.on('timeout', () => { socket.destroy(); reject(new Error(`${host}: HTTPS ne odgovara`)); });
  });
}

daily('Sertifikat (HTTPS)', async () => {
  const out = [];
  for (const host of [HOST, 'www.' + HOST]) {
    const cert = await certificate(host);
    const days = daysUntil(cert.valid_to);
    facts.certDays = Math.min(days, facts.certDays == null ? days : facts.certDays);
    if (days < CERT_MIN_DAYS) throw new Error(`${host}: sertifikat ističe za ${days} dana, a Cloudflare ga nije obnovio. Cloudflare → ${HOST} → SSL/TLS → Edge Certificates.`);
    out.push(`${host} još ${days} dana`);
  }
  return out.join(', ');
});

// Registry data (RDAP): when the domain expires and whether it is on hold.
let rdap = null;
daily('Domen (registracija)', async () => {
  const tld = HOST.split('.').pop();
  const base = tld === 'com' ? 'https://rdap.verisign.com/com/v1/' : 'https://rdap.org/';
  let r;
  try {
    r = await get(`${base}domain/${HOST}`, { redirect: 'follow', headers: { accept: 'application/rdap+json' } });
  } catch (e) {
    throw new Warn(`registar domena danas nije odgovorio (${e.message})`);
  }
  if (r.status !== 200) throw new Warn(`registar domena (RDAP) vraća ${r.status}; ako potraje, proveriti ručno: Cloudflare → Domain Registration`);
  rdap = await r.json();
  const expires = (rdap.events || []).find(e => e.eventAction === 'expiration');
  if (!expires) throw new Error('registar ne kaže kad domen ističe');
  const days = daysUntil(expires.eventDate);
  facts.domainExpires = expires.eventDate;
  facts.dnssec = !!(rdap.secureDNS && rdap.secureDNS.delegationSigned);
  const bad = (rdap.status || []).filter(s => /hold|redemption|pending delete|inactive/i.test(s));
  if (bad.length) throw new Error(`domen je u stanju "${bad.join(', ')}": sajt ne radi ili uskoro neće. Cloudflare → Domain Registration, i mejl Marka od Cloudflare-a.`);
  if (days < DOMAIN_MIN_DAYS) throw new Error(`domen ističe za ${days} dana (${expires.eventDate.slice(0, 10)}), a Cloudflare ga nije produžio. Cloudflare (Markov nalog) → Domain Registration → ${HOST}: Auto-renew uključen? Kartica važi? Ili Renew ručno.`);
  return `ističe ${expires.eventDate.slice(0, 10)} (za ${days} dana), DNSSEC ${rdap.secureDNS && rdap.secureDNS.delegationSigned ? 'uključen' : 'isključen'}`;
});

// Two public resolvers that check DNSSEC. If DNSSEC is switched on but
// broken, they answer SERVFAIL and the site is gone for most visitors.
daily('DNS i DNSSEC', async () => {
  const signed = !!(rdap && rdap.secureDNS && rdap.secureDNS.delegationSigned);
  const resolvers = {
    Cloudflare: name => `https://cloudflare-dns.com/dns-query?name=${name}&type=A`,
    Google: name => `https://dns.google/resolve?name=${name}&type=A`
  };
  // SERVFAIL or no address: visitors cannot reach the site, a failure. A
  // resolver that answers but has not (yet) validated DNSSEC, e.g. for a
  // day after DNSSEC is switched on while it still holds the old answer, or
  // one that did not answer at all: only a warning, the site is reachable.
  const warnings = [];
  const validated = [];
  for (const [who, url] of Object.entries(resolvers)) {
    let all = true;
    for (const name of [HOST, 'www.' + HOST]) {
      let r;
      try {
        r = await get(url(name), { headers: { accept: 'application/dns-json' } });
      } catch (e) {
        warnings.push(`${who} DNS servis danas nije odgovorio (${e.message})`);
        all = false;
        break;
      }
      if (r.status !== 200) {
        warnings.push(`${who} DNS servis vraća ${r.status}`);
        all = false;
        break;
      }
      const a = await r.json();
      if (a.Status === 2) throw new Error(`${who} DNS: SERVFAIL za ${name}. Najčešće pokvaren DNSSEC: sajt se ne otvara većini posetilaca. Cloudflare → ${HOST} → DNS → Settings → DNSSEC.`);
      if (a.Status !== 0 || !(a.Answer || []).some(x => x.type === 1 || x.type === 5)) throw new Error(`${who} DNS ne zna adresu za ${name} (Status ${a.Status})`);
      if (signed && !a.AD) {
        warnings.push(`${who} DNS nalazi ${name}, ali DNSSEC još ne potvrđuje (prvi dan posle uključivanja je to normalno)`);
        all = false;
      }
    }
    if (all) validated.push(who);
  }
  if (warnings.length) throw new Warn(warnings.join('; '));
  return `${validated.join(' i ')} nalaze sajt${signed ? ', DNSSEC potvrđen' : ''}`;
});

// security.txt carries an expiry date (RFC 9116); after it the file is stale.
daily('security.txt rok', async () => {
  const body = await text(SITE + '.well-known/security.txt');
  const m = body.match(/^Expires:\s*(\S+)/m);
  if (!m) throw new Error('nema reda Expires');
  const days = daysUntil(m[1]);
  if (days < SECURITY_TXT_MIN_DAYS) throw new Error(`ističe za ${days} dana: u .well-known/security.txt pomeriti Expires godinu dana unapred`);
  return `važi još ${days} dana`;
});

// ------------------------------------------------------- posle objave

// The live pages must be exactly the files in this checkout.
async function waitForThisVersion() {
  const deadline = Date.now() + 10 * 60 * 1000;
  let differ = [];
  while (Date.now() < deadline) {
    differ = [];
    for (const [file, page] of Object.entries(PAGES)) {
      const local = fs.readFileSync(path.join(ROOT, file), 'utf8');
      try {
        const r = await get(SITE + page + (page.includes('?') ? '&' : '?') + 'objava=' + Date.now());
        if (ownHtml(await r.text()) !== local) differ.push(file);
      } catch (e) {
        differ.push(`${file} (${e.message})`);
      }
    }
    if (differ.length === 0) return;
    await sleep(20000);
  }
  throw new Error(`posle 10 minuta sajt i dalje ne služi novu verziju: ${differ.join(', ')}. Cloudflare → Workers & Pages → athlean-fast → Deployments: build je verovatno pao (log je tamo). Sajt i dalje radi, sa prethodnom verzijom.`);
}

// ------------------------------------------------------------------ rad

(async () => {
  const rows = [];
  let failed = 0;

  const afterDeploy = process.argv.includes('--objava');
  if (afterDeploy) {
    const t0 = Date.now();
    try {
      await waitForThisVersion();
      rows.push(['✅', 'Nova verzija je na sajtu', `posle ${Math.round((Date.now() - t0) / 1000)} s`]);
    } catch (e) {
      rows.push(['❌', 'Nova verzija je na sajtu', e.message]);
      failed++;
    }
  }

  for (const { name, run, daily: onlyDaily } of checks) {
    if (afterDeploy && onlyDaily) continue;
    try {
      rows.push(['✅', name, await run()]);
    } catch (e) {
      if (e instanceof Warn) {
        rows.push(['⚠️', name, e.message]);
      } else {
        rows.push(['❌', name, e.message]);
        failed++;
      }
    }
  }

  for (const [mark, name, detail] of rows) console.log(`${mark} ${name}: ${detail}`);
  const mailAt = process.argv.indexOf('--mejl');
  if (mailAt > 0 && process.argv[mailAt + 1]) {
    fs.writeFileSync(process.argv[mailAt + 1], JSON.stringify(require('./mejl.js').build(rows, facts)));
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const md = ['| | Provera | Rezultat |', '|---|---|---|', ...rows.map(r => `| ${r.map(c => String(c).replace(/\|/g, '/')).join(' | ')} |`)];
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
  }
  if (failed) {
    console.log(`\n${failed} provera nije prošlo. Sve iznad sa ❌ ima uputstvo šta uraditi.`);
    process.exit(1);
  }
  console.log('\nSve je u redu.');
})();
