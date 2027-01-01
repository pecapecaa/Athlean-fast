// Čuvar produkcije (.claude/hooks/cuvar.js): šta zaustavlja, a šta pušta.
const path = require('path');
const { spawnSync } = require('child_process');
const HOOK = path.join(__dirname, '..', '.claude', 'hooks', 'cuvar.js');
const { zabrana } = require(HOOK);

let failed = 0;
const check = (ok, label) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}`); if (!ok) failed++; };

const R = 'repos/pecapecaa/Athlean-fast';
const STOP = [
  ['git push origin main', 'claude/x'],
  ['git push -u origin HEAD:main', 'claude/x'],
  ['git push origin claude/x:refs/heads/main', 'claude/x'],
  ['git -C /home/user/athlean-fast push origin "main"', 'claude/x'],
  ['git push', 'main'],
  ['git push origin HEAD', 'main'],
  ['npm test && git push origin main 2>&1 | tail -2', 'claude/x'],
  ['git push --force origin claude/x', 'claude/x'],
  ['git push --force-with-lease origin claude/x', 'claude/x'],
  ['git push -f origin claude/x', 'claude/x'],
  ['git push origin +claude/x', 'claude/x'],
  ['gh pr merge 3 --squash', 'claude/x'],
  [`gh api -X PUT ${R}/pulls/3/merge --input m.json`, 'claude/x'],
  [`gh api -X PUT ${R}/pulls/3/ccr/auto_merge`, 'claude/x'],
  [`gh api ${R}/merges -f base=main -f head=x`, 'claude/x'],
  [`gh api -X DELETE ${R}/rulesets/12`, 'claude/x'],
  [`gh api --method PUT ${R}/branches/main/protection --input p.json`, 'claude/x'],
  [`gh api -X PATCH ${R}/git/refs/heads/main -f sha=abc`, 'claude/x'],
  [`gh api -X PUT ${R}/contents/index.html --input f.json`, 'claude/x'],
  [`gh api ${R}/actions/workflows/objava.yml/dispatches -f ref=main`, 'claude/x'],
  ['npx wrangler deploy', 'claude/x'],
];
const PUSTI = [
  ['git push -u origin claude/nova-slika', 'claude/nova-slika'],
  ['git checkout -b claude/x origin/main && git push -u origin claude/x', 'main'],
  ['git push -u origin claude/main-meni', 'claude/main-meni'],
  ['git push', 'claude/x'],
  ['git fetch origin main && git log origin/main', 'main'],
  ['git merge origin/main', 'claude/x'],
  ['bash tests/run.sh', 'main'],
  [`gh api -X POST ${R}/pulls --input pr.json`, 'claude/x'],
  [`gh api ${R}/rules/branches/main`, 'claude/x'],
  [`gh api ${R}/rulesets`, 'claude/x'],
  [`gh api ${R}/pulls/3 --jq .mergeable`, 'claude/x'],
  ['npx wrangler deploy --dry-run', 'claude/x'],
];

console.log('\nČuvar produkcije');
for (const [cmd, grana] of STOP) check(zabrana(cmd, grana) !== null, `zaustavlja (${grana}): ${cmd}`);
for (const [cmd, grana] of PUSTI) check(zabrana(cmd, grana) === null, `pušta (${grana}): ${cmd}`);

// Onako kako ga Claude Code poziva: JSON na ulazu, izlaz 2 znači stop.
const pozovi = input => spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' });
const stop = pozovi(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } }));
check(stop.status === 2 && /Zaustavljeno/.test(stop.stderr), 'push na main: izlaz 2 i razlog');
check(pozovi(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls -la' } })).status === 0, 'obična komanda prolazi');
check(pozovi('nije json').status === 2, 'nečitljiv ulaz se zaustavlja');

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
