// Čuvar produkcije: zaustavlja Claude-ove komande koje bi objavile sajt
// mimo Petra. Claude Code ga pokreće pre svake Bash komande
// (.claude/settings.json); izlaz 2 zaustavlja komandu i vraća joj razlog.
//
// Štiti od slučajne greške, a ne od nekoga ko namerno traži zaobilaznicu.
// Glavna brana je zaštita main grane na GitHub-u.

const { execFileSync } = require('child_process');

const MERGE = 'Merge pritiska Petar. Pošalji mu link do pull request-a.';
const GRANA = 'Na main se ne pushuje. Napravi granu claude/<tema> i otvori pull request.';
const ZASTITA = 'Zaštitu main grane menja samo Petar, na GitHub-u.';
const OBJAVA = 'Objavu pokreće samo spajanje u main, koje radi Petar.';

// Vraća razlog zabrane, ili null kad je komanda u redu.
function zabrana(komanda, trenutnaGrana) {
  const pushevi = komanda.match(/\bgit\b[^\n;&|]*?\bpush\b[^\n;&|]*/g) || [];
  for (const push of pushevi) {
    if (/\s(--force\S*|-[a-zA-Z]*f[a-zA-Z]*|--mirror|--all)(\s|$)|\s\+\S/.test(push)) {
      return 'Force push i push svih grana nisu dozvoljeni na ovom repozitorijumu.';
    }
    if (/[\s:/'"]main(?=$|[\s'"])/.test(push)) return GRANA;
    // Bez navedene grane, push sa main-a ide na main.
    if (trenutnaGrana === 'main' && !/claude\//.test(push)) return GRANA;
  }

  if (/\bgh\s+pr\s+merge\b/.test(komanda)) return MERGE;
  if (/\bwrangler\s+(deploy|publish|rollback|delete|secret|versions)\b/.test(komanda) && !/--dry-run/.test(komanda)) return OBJAVA;
  if (/\bgh\s+(workflow\s+run|run\s+rerun)\b/.test(komanda)) return OBJAVA;

  if (/\bgh\s+api\b|api\.github\.com/.test(komanda)) {
    if (/pulls\/[^\s/]+\/(merge\b|ccr\/auto_merge)|\/merges\b/.test(komanda)) return MERGE;
    const menja = /(-X|--method)[\s=]*['"]?(POST|PUT|PATCH|DELETE)|\s(-f|-F|--field|--raw-field|--input|-d|--data\S*)\b/i.test(komanda);
    if (menja && /rulesets|branches\/main\/protection/.test(komanda)) return ZASTITA;
    if (menja && /git\/refs|\/contents\//.test(komanda)) return GRANA;
    if (menja && /\/dispatches|\/rerun/.test(komanda)) return OBJAVA;
  }
  return null;
}

module.exports = { zabrana };

if (require.main === module) {
  let ulaz = '';
  process.stdin.on('data', d => { ulaz += d; });
  process.stdin.on('end', () => {
    let komanda = '';
    let folder = process.cwd();
    try {
      const podaci = JSON.parse(ulaz);
      komanda = String((podaci.tool_input && podaci.tool_input.command) || '');
      folder = podaci.cwd || folder;
    } catch (e) {
      console.error('Čuvar produkcije nije mogao da pročita komandu, pa je zaustavljena.');
      process.exit(2);
    }
    let grana = '';
    try {
      grana = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch (e) { /* nije u repozitorijumu: tada push ionako ne radi */ }
    const razlog = zabrana(komanda, grana);
    if (razlog) {
      console.error('Zaustavljeno (produkcija): ' + razlog);
      process.exit(2);
    }
  });
}
