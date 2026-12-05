// Builds sitemap.xml and robots.txt from data.js.
//
//   node tools-sitemap.js
//
// Every level page comes from data.js, so the sitemap is generated rather
// than kept by hand: a hand-written one drifts the moment a level is added,
// and nothing complains.

const fs = require('fs');
const path = require('path');

// data.js is a plain script, not a module. Evaluate it and take what it defines.
const src = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const load = new Function('window', 'document', 'localStorage', 'console',
  src + '\n;return { SITE_ORIGIN, LEVELS, levelHref };');
const { SITE_ORIGIN, LEVELS, levelHref } = load({}, {}, null, console);

const today = new Date().toISOString().slice(0, 10);

const abs = href => SITE_ORIGIN + String(href).replace(/^\.?\//, '');

// Each level page carries its clip, so Google can list it as a video.
const videoOf = l => (l.video && l.videoSeconds && l.videoDate ? {
  thumb: abs(l.poster),
  title: 'AthLean Fast: ' + l.name.sr + ', primjer treninga',
  description: l.desc.sr,
  content: abs(l.video),
  seconds: l.videoSeconds,
  date: l.videoDate + 'T12:00:00+01:00'
} : null);

const urls = [
  { loc: SITE_ORIGIN, priority: '1.0', changefreq: 'weekly' },
  ...LEVELS.map(l => ({ loc: SITE_ORIGIN + levelHref(l.id), priority: '0.8', changefreq: 'monthly', video: videoOf(l) })),
];

const xmlEscape = s => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n' +
  '        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n' +
  urls.map(u =>
    '  <url>\n' +
    `    <loc>${xmlEscape(u.loc)}</loc>\n` +
    `    <lastmod>${today}</lastmod>\n` +
    `    <changefreq>${u.changefreq}</changefreq>\n` +
    `    <priority>${u.priority}</priority>\n` +
    (u.video ?
      '    <video:video>\n' +
      `      <video:thumbnail_loc>${xmlEscape(u.video.thumb)}</video:thumbnail_loc>\n` +
      `      <video:title>${xmlEscape(u.video.title)}</video:title>\n` +
      `      <video:description>${xmlEscape(u.video.description)}</video:description>\n` +
      `      <video:content_loc>${xmlEscape(u.video.content)}</video:content_loc>\n` +
      `      <video:duration>${u.video.seconds}</video:duration>\n` +
      `      <video:publication_date>${u.video.date}</video:publication_date>\n` +
      '    </video:video>\n' : '') +
    '  </url>'
  ).join('\n') + '\n' +
  '</urlset>\n';

fs.writeFileSync(path.join(__dirname, 'sitemap.xml'), xml);
fs.writeFileSync(path.join(__dirname, 'robots.txt'),
  // provjera: stranica za jutarnju proveru forme (provjera.js), ne za pretragu
  'User-agent: *\nAllow: /\nDisallow: ' + new URL(SITE_ORIGIN).pathname + 'provjera\n\nSitemap: ' + SITE_ORIGIN + 'sitemap.xml\n');
console.log(`sitemap.xml: ${urls.length} URLs (1 + ${LEVELS.length} nivoa), robots.txt`);
