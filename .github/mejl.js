// Mejl Marku sa rezultatom dnevne provere (.github/zdravlje.js --mejl).
// Zelen kad je sve u redu, crven kad nije. Šalje ga .github/posalji-mejl.py,
// jednom dnevno (.github/workflows/provera-forme.yml).

// Check names in zdravlje.js → words for the trainer. A check missing here
// shows under its own name.
const LABELS = {
  'Početna strana i formulari': 'Sajt i formular za prijavu',
  'Sve stranice': 'Sve stranice sajta',
  'CSS i JS (sa otiscima)': 'Izgled i dugmad',
  'Slike, fontovi i ostali fajlovi': 'Slike',
  'Videi (Safari, delovi fajla)': 'Videi (i na iPhone-u)',
  'Preusmeravanja (http, www)': 'Adresa sa www i bez https',
  'Bezbednosna zaglavlja': 'Zaštita sajta',
  'Sertifikat (HTTPS)': 'HTTPS (katanac u pregledaču)',
  'Domen (registracija)': 'Domen athleanfast.com',
  'DNS i DNSSEC': 'DNS',
  'security.txt rok': 'Kontakt za bezbednost'
};

const WEEKDAYS = { Sun: 'nedelja', Mon: 'ponedeljak', Tue: 'utorak', Wed: 'sreda', Thu: 'četvrtak', Fri: 'petak', Sat: 'subota' };

// "sreda, 16. 12. 2026. u 06:21", Belgrade time.
function belgrade(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Belgrade', weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(date).map(p => [p.type, p.value]));
  return {
    day: `${parts.day}. ${parts.month}.`,
    full: `${WEEKDAYS[parts.weekday] || ''}, ${parts.day}. ${parts.month}. ${parts.year}. u ${parts.hour}:${parts.minute}`
  };
}

const dateOnly = iso => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${d}. ${m}. ${y}.`;
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Short, plain detail for a passed check; a failed one keeps the full
// message (it says what to do, meant for the maintainer).
function detail(name, ok, text, facts) {
  if (!ok) return text;
  if (name === 'Domen (registracija)' && facts.domainExpires) return `plaćen do ${dateOnly(facts.domainExpires)}`;
  if (name === 'Sertifikat (HTTPS)' && facts.certDays != null) return `važi još ${facts.certDays} dana, obnavlja se sam`;
  if (name === 'DNS i DNSSEC') return facts.dnssec ? 'radi, DNSSEC uključen' : 'radi';
  return 'radi';
}

function build(rows, facts, now = new Date()) {
  const when = belgrade(now);
  const bad = rows.filter(r => r[0] === '❌');
  const ok = bad.length === 0;
  const site = facts.site || 'https://athleanfast.com/';
  const host = new URL(site).hostname;

  const subject = ok
    ? `✅ ${host} radi (${when.day})`
    : `❌ ${host}: problem na sajtu (${when.day})`;

  // ✅ passed, ❌ found a problem, ⚠️ could not be checked today (an outside
  // service did not answer): not a problem with the site.
  const lines = rows.map(([mark, name, text]) => ({ mark, ok: mark !== '❌', label: LABELS[name] || name, text: detail(name, mark === '✅', text, facts) }));

  const color = ok ? '#15803d' : '#b91c1c';
  const headline = ok ? 'Sajt radi' : 'Nešto na sajtu ne radi';
  const lead = ok
    ? 'Današnja provera je prošla: sajt se otvara, formular za prijavu je na mestu i sve ispod radi.'
    : `${bad.length === 1 ? 'Jedna provera nije prošla' : `${bad.length} provere nisu prošle`}. Peca je dobio isto obaveštenje sa GitHub-a. Ako se do sutra ne sredi, javi mu se.`;
  const footer = 'Ovo je automatska provera i stiže jednom dnevno. Ako jednog dana mejl ne stigne ili je crven, javi Peci. '
    + 'Provera ne šalje probnu prijavu, pa ne pravi lažne prijave u sanduče.';

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f4f4f5">
<div style="max-width:560px;margin:0 auto;padding:16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
  <div style="background:${color};color:#fff;border-radius:12px 12px 0 0;padding:20px 22px">
    <div style="font-size:26px;font-weight:700">${ok ? '✅' : '❌'} ${esc(headline)}</div>
    <div style="font-size:14px;opacity:.9;margin-top:4px">${esc(host)} · ${esc(when.full)}</div>
  </div>
  <div style="background:#fff;border-radius:0 0 12px 12px;padding:18px 22px">
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">${esc(lead)}</p>
    <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
      ${lines.map(l => `<tr>
        <td style="padding:8px 8px 8px 0;border-top:1px solid #e4e4e7;width:22px;vertical-align:top">${l.mark}</td>
        <td style="padding:8px 8px 8px 0;border-top:1px solid #e4e4e7;vertical-align:top;font-weight:600">${esc(l.label)}</td>
        <td style="padding:8px 0;border-top:1px solid #e4e4e7;vertical-align:top;color:${l.ok ? '#52525b' : '#b91c1c'}">${esc(l.text)}</td>
      </tr>`).join('')}
    </table>
    <p style="margin:16px 0 0"><a href="${esc(site)}" style="display:inline-block;background:#18181b;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px">Otvori sajt</a></p>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#71717a">${esc(footer)}</p>
  </div>
</div></body></html>`;

  const text = [
    `${ok ? '✅' : '❌'} ${headline}`,
    `${host}, ${when.full}`,
    '',
    lead,
    '',
    ...lines.map(l => `${l.mark} ${l.label}: ${l.text}`),
    '',
    site,
    '',
    footer
  ].join('\n');

  return { ok, subject, html, text };
}

module.exports = { build };
