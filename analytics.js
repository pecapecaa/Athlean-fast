// Microsoft Clarity and the site's own events. Loaded by every page at the
// end of the body, before the page's own scripts (which call clEvent), so it
// never holds up the first paint.
//
// Kad se upiše ID projekta (clarity.microsoft.com), tag se učitava i događaji
// ispod počinju da stižu. Prazno: ništa se ne šalje.
var CLARITY_ID = '';
if (CLARITY_ID) {
  (function (c, l, a, r, i, t, y) {
    c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
    t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
    y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
  })(window, document, 'clarity', 'script', CLARITY_ID);
}

// Sopstveni događaji i tagovi za analitiku. Sve kroz try/catch: bez taga, ili
// kad ga blokira adblocker, sajt radi normalno.
window.clEvent = function (name) {
  try { if (window.clarity) window.clarity('event', name); } catch (e) {}
};
window.clTag = function (key, value) {
  try { if (window.clarity) window.clarity('set', key, String(value).slice(0, 255)); } catch (e) {}
};
// Snimci se brišu kad dan pređe 100.000 sesija; sesija sa prijavom (ili
// pokušajem prijave) vredi previše da bi se izgubila.
window.clKeep = function (reason) {
  try { if (window.clarity) window.clarity('upgrade', reason); } catch (e) {}
};
