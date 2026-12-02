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
// Greška u kodu kod posetioca (na njegovom telefonu, u njegovom pregledaču)
// beleži se kao događaj, sa porukom i mestom: tako se vidi pre nego što je
// iko prijavi. Najviše pet po poseti.
(function () {
  var sent = 0;
  function report(message, where) {
    if (sent >= 5) return;
    sent += 1;
    window.clTag('greska', String(message || 'nepoznato').slice(0, 200) + (where ? ' @ ' + where : ''));
    window.clEvent('js_greska');
  }
  window.addEventListener('error', function (e) {
    if (e.message) report(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno);
  });
  window.addEventListener('unhandledrejection', function (e) {
    report(e.reason && e.reason.message ? e.reason.message : e.reason, 'promise');
  });
})();

// Snimci se brišu kad dan pređe 100.000 sesija; sesija sa prijavom (ili
// pokušajem prijave) vredi previše da bi se izgubila.
window.clKeep = function (reason) {
  try { if (window.clarity) window.clarity('upgrade', reason); } catch (e) {}
};
