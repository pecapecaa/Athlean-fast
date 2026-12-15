// Sklapa sajt za Cloudflare u _site/: sve što se objavljuje, bez testova,
// alatki i README-a.
//
//   node tools-build.js
//
// Cloudflare (Worker) ovo pokreće sam pri "npx wrangler deploy", jer je tako
// zapisano u wrangler.jsonc. GitHub Pages ovo ne koristi: tamo isto radi
// _config.yml (Jekyll), i odatle se ovde čita šta se ne objavljuje, da spisak
// postoji samo na jednom mestu.

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, '_site');

// The include/exclude lists of _config.yml: "key:" then "  - item" lines.
function configList(key) {
  const lines = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8').split('\n');
  const items = [];
  let inside = false;
  for (const line of lines) {
    if (/^\S/.test(line)) inside = line.trim() === key + ':';
    else if (inside) {
      const m = line.match(/^\s+-\s+(.+?)\s*$/);
      if (m) items.push(m[1]);
    }
  }
  return items;
}

const include = new Set(configList('include'));
const exclude = new Set([...configList('exclude'), '_site', 'node_modules']);
if (!exclude.has('tests')) throw new Error('_config.yml: exclude list not found');

// Like Jekyll: names starting with a dot stay out unless included.
const published = name => !exclude.has(name) && (!name.startsWith('.') || include.has(name));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
const names = fs.readdirSync(ROOT).filter(published).sort();
for (const name of names) {
  fs.cpSync(path.join(ROOT, name), path.join(OUT, name), { recursive: true });
}
console.log(`_site: ${names.length} stavki (${names.join(', ')})`);

// Veličine videa za worker.js: Cloudflare ih Workeru ne kaže, a bez njih
// Safari ne može da dobije deo videa (vidi worker.js).
const VIDEOS = path.join(OUT, 'videos');
const sizes = {};
for (const name of fs.existsSync(VIDEOS) ? fs.readdirSync(VIDEOS).sort() : []) {
  const stat = fs.statSync(path.join(VIDEOS, name));
  if (stat.isFile()) sizes['/videos/' + name] = stat.size;
}
fs.writeFileSync(path.join(ROOT, 'video-sizes.json'), JSON.stringify(sizes, null, 2) + '\n');
console.log(`video-sizes.json: ${Object.keys(sizes).length} videa`);
