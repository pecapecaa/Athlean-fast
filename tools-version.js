// Stamps every stylesheet and script a page loads with a hash of its contents.
//
//   node tools-version.js           rewrite the ?v= stamps in the pages
//   node tools-version.js --check   only report stale stamps (exit code 1)
//
// GitHub Pages lets browsers keep a file for ten minutes, and phones often
// longer. A stamp that is not changed with the file means a visitor can get
// the new page with the old stylesheet or script: half a feature, broken. A
// stamp taken from the contents changes exactly when the file does.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PAGES = ['index.html', 'nivo.html', '404.html', 'privatnost.html', 'provjera.html'];
const ASSET = /(href|src)="([\w.-]+\.(?:css|js))\?v=([\w]+)"/g;

// A page's assets sit next to it.
const hashOf = (page, file) => crypto.createHash('sha1')
  .update(fs.readFileSync(path.join(ROOT, path.dirname(page), file)))
  .digest('hex')
  .slice(0, 8);

const check = process.argv.includes('--check');
const stale = [];

// An inline script runs only if its hash is in the page's
// Content-Security-Policy. Any edit to the script changes the hash, so the
// hashes are rewritten here, from the scripts themselves.
const INLINE = /<script>([\s\S]*?)<\/script>/g;
const CSP = /(<meta http-equiv="Content-Security-Policy" content="[^"]*script-src 'self')((?: 'sha256-[^']+')*)/;
function withScriptHashes(page, html) {
  const hashes = [...html.matchAll(INLINE)]
    .map(m => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  const m = html.match(CSP);
  if (!m) return html;
  const fresh = hashes.map(h => ' ' + h).join('');
  if (m[2] !== fresh) stale.push(`${page}: inline script hashes in the Content-Security-Policy`);
  return html.replace(CSP, (whole, head) => head + fresh);
}

for (const page of PAGES) {
  const pagePath = path.join(ROOT, page);
  if (!fs.existsSync(pagePath)) continue;
  const html = fs.readFileSync(pagePath, 'utf8');
  const out = withScriptHashes(page, html.replace(ASSET, (whole, attr, file, version) => {
    const fresh = hashOf(page, file);
    if (fresh !== version) stale.push(`${page}: ${file}?v=${version} (current ${fresh})`);
    return `${attr}="${file}?v=${fresh}"`;
  }));
  if (!check && out !== html) fs.writeFileSync(pagePath, out);
}

if (check) {
  if (stale.length) {
    console.log('Stale asset stamps. Run: node tools-version.js\n  ' + stale.join('\n  '));
    process.exit(1);
  }
  console.log('Asset stamps are current.');
} else {
  console.log(stale.length ? 'Updated:\n  ' + stale.join('\n  ') : 'Asset stamps were already current.');
}
