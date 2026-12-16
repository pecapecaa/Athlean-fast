// worker.js, scheduled: every morning Cloudflare starts the daily check on
// GitHub (.github/workflows/provera-forme.yml) through GitHub's API. Checked
// here against a fake GitHub: the request, the retries, and what is final.
//
//   node tests/jutro.spec.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let failures = 0;

function expect(name, ok, detail) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`);
  if (!ok) failures++;
}

// A fake GitHub that answers each call with the next of `answers`: a status
// number, or an Error to throw as a network failure.
function github(answers) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const next = answers[Math.min(calls.length - 1, answers.length - 1)];
    if (next instanceof Error) throw next;
    return new Response(next === 204 ? null : `{"message":"status ${next}"}`, { status: next });
  };
  const waits = [];
  const wait = async ms => { waits.push(ms); };
  return { calls, waits, fetchFn, wait };
}

async function outcome(promise) {
  try { return { value: await promise }; } catch (error) { return { error }; }
}

(async () => {
  console.log('\nMorning check started by Cloudflare (worker.js, scheduled)');

  // worker.js reads video-sizes.json, which only the build writes.
  const builtHere = !fs.existsSync(path.join(ROOT, 'video-sizes.json'));
  if (builtHere) execFileSync('node', ['tools-build.js'], { cwd: ROOT, stdio: 'ignore' });
  const worker = await import(path.join(ROOT, 'worker.js'));
  const { startDailyCheck } = worker;

  {
    const gh = github([204]);
    const r = await outcome(startDailyCheck('t0ken', gh.fetchFn, gh.wait));
    const { url, init } = gh.calls[0] || {};
    const body = init ? JSON.parse(init.body) : {};
    expect('GitHub accepts: one request, no waiting', r.value === 1 && gh.calls.length === 1 && gh.waits.length === 0, JSON.stringify(r));
    expect('it asks for the daily check workflow on main',
      url === 'https://api.github.com/repos/pecapecaa/Athlean-fast/actions/workflows/provera-forme.yml/dispatches' && init.method === 'POST' && body.ref === 'main', url);
    expect('as the morning run (input jutro)', body.inputs && body.inputs.jutro === 'true' && Object.keys(body.inputs).length === 1, init && init.body);
    expect('with the token, API version and the User-Agent GitHub requires',
      init.headers.Authorization === 'Bearer t0ken' && init.headers['X-GitHub-Api-Version'] === '2022-11-28' && !!init.headers['User-Agent'], JSON.stringify(init.headers));
  }

  {
    const gh = github([503, new Error('connection reset'), 204]);
    const r = await outcome(startDailyCheck('t0ken', gh.fetchFn, gh.wait));
    expect('GitHub briefly down: tries again, 30 s then 60 s later, and gets through',
      r.value === 3 && gh.calls.length === 3 && JSON.stringify(gh.waits) === '[30000,60000]', JSON.stringify({ r, waits: gh.waits }));
  }

  {
    const gh = github([500]);
    const r = await outcome(startDailyCheck('t0ken', gh.fetchFn, gh.wait));
    expect('GitHub down all three times: fails, so Cloudflare shows the event as failed',
      r.error && /3 tries/.test(r.error.message) && /500/.test(r.error.message) && gh.calls.length === 3, r.error && r.error.message);
  }

  for (const status of [401, 403, 404, 422]) {
    const gh = github([status]);
    const r = await outcome(startDailyCheck('t0ken', gh.fetchFn, gh.wait));
    expect(`GitHub refuses (${status}): fails at once, no retries`,
      r.error && r.error.message.includes(`GitHub ${status}`) && gh.calls.length === 1 && gh.waits.length === 0, r.error && r.error.message);
  }

  {
    const gh = github([204]);
    const r = await outcome(startDailyCheck(undefined, gh.fetchFn, gh.wait));
    expect('no GITHUB_TOKEN: fails with where to set it, asks nothing',
      r.error && /GITHUB_TOKEN/.test(r.error.message) && gh.calls.length === 0, r.error && r.error.message);
  }

  // The schedule in wrangler.jsonc: 6:07 in Belgrade in summer and in winter.
  {
    const config = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
    const m = /"crons"\s*:\s*(\[[^\]]*\])/.exec(config);
    const crons = m ? JSON.parse(m[1]) : [];
    const belgrade = (utcHour, month) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', hour: 'numeric', hourCycle: 'h23' })
      .format(Date.UTC(2027, month, 15, utcHour, 7)));
    const hours = crons.map(c => Number(c.split(' ')[1]));
    expect('Cloudflare starts a check at 6:07 Belgrade time, summer and winter',
      crons.every(c => /^\d+ \d+ \* \* \*$/.test(c)) && hours.some(h => belgrade(h, 6) === 6) && hours.some(h => belgrade(h, 0) === 6), JSON.stringify(crons));
    expect('the Worker has the morning handler', typeof worker.default.scheduled === 'function');
    // Cloudflare will not start a Worker whose file exports anything but
    // functions (and the default handler).
    const odd = Object.entries(worker).filter(([k, v]) => k !== 'default' && typeof v !== 'function').map(([k]) => k);
    expect('worker.js exports nothing but functions', odd.length === 0, odd.join(', '));
  }

  // The workflow takes the input the Worker sends and treats it like a schedule.
  {
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/provera-forme.yml'), 'utf8');
    expect('the daily check workflow takes the input jutro', /\n      jutro:\n/.test(wf));
    expect('and mails once a day for it, as for a schedule',
      (wf.match(/github\.event_name == 'schedule' \|\| inputs\.jutro/g) || []).length >= 2);
  }

  if (builtHere) fs.rmSync(path.join(ROOT, '_site'), { recursive: true, force: true });
  console.log(`\n${failures ? failures + ' failed' : 'All passed'}`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
