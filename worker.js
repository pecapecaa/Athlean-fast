// Cloudflare Worker sajta. Sve stranice i fajlove Cloudflare servira sam iz
// _site/; ovaj kod se poziva samo za /videos/* (wrangler.jsonc,
// "run_worker_first").
//
// Zašto postoji: Cloudflare statički fajlovi ne poštuju zaglavlje Range i
// uvek pošalju ceo fajl (200). Safari (iPhone, iPad, Mac) video pušta samo
// kad server vrati traženi deo (206 Partial Content), pa bez ovoga videi na
// iPhone-u ne rade. Traženi deo iseče Cloudflare-ov keš (cache.match zna za
// Range): ceo video se jednom stavi u keš, a svaki deo posle toga Cloudflare
// pošalje sam, bez ovog koda. Sečenje ovde u kodu (serveWithRanges) ostaje
// samo kao rezerva: ono za svaki komad fajla pokreće JavaScript, i ceo video
// je trošio više od 10 ms procesora koliko besplatni plan daje po zahtevu
// (Cloudflare mejl, decembar 2026: limit pređen 1000+ puta za dan).
//
// Veličinu fajla Cloudflare ovde ne kaže (nema Content-Length), a deo fajla
// bez nje ne može da se opiše, pa je zapisuje tools-build.js pri svakom
// buildu u video-sizes.json.
//
// Drugi posao: svako jutro (wrangler.jsonc, "triggers") pokrene dnevnu
// proveru sajta na GitHub-u, sa koje Marku ide mejl. GitHub-ova zakazana
// pokretanja kasne i po nekoliko sati, a Cloudflare-ov raspored je tačan.

import SIZES from './video-sizes.json' with { type: 'json' };

export default {
  async fetch(request, env) {
    const fetchAsset = req => env.ASSETS.fetch(req);
    const sizeOf = path => SIZES[path];
    // No Cache API in Node (tests); there it is the slicing below.
    if (typeof caches !== 'undefined') {
      try {
        const res = await serveFromCache(request, caches.default, fetchAsset, sizeOf);
        if (res) return res;
      } catch (err) {
        // The cache let us down (full, or the file is not the size the build
        // wrote down): this request is sliced here instead.
        console.log(`video cache: ${err && err.message ? err.message : err}`);
      }
    }
    return serveWithRanges(request, fetchAsset, sizeOf);
  },

  async scheduled(controller, env) {
    await startDailyCheck(env.GITHUB_TOKEN, (url, init) => fetch(url, init), sleep);
  }
};

// The daily check (.github/workflows/provera-forme.yml), started the way
// Run workflow starts it, with the input `jutro`: run it as the morning run,
// which mails Marko unless today's mail has already gone out. Not exported:
// Cloudflare takes every export of this file for a handler, and refuses to
// start the Worker when one is not a function.
const DAILY_CHECK =
  'https://api.github.com/repos/pecapecaa/Athlean-fast/actions/workflows/provera-forme.yml/dispatches';

// Starts the daily check. `token` is the Worker secret GITHUB_TOKEN: a
// fine-grained GitHub token for this repository only, Actions read and
// write. Tries three times, 30 s and 60 s apart, while GitHub is briefly
// unavailable; a refused token or request is not retried. Throws when the
// run could not be started, so the event shows as failed in Cloudflare
// (Worker → Settings → Trigger Events). Exported for tests/jutro.spec.js.
export async function startDailyCheck(token, fetchFn, wait) {
  if (!token) throw new Error('GITHUB_TOKEN is not set (Worker → Settings → Variables and Secrets)');

  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (attempt > 1) await wait((attempt - 1) * 30_000);
    let res;
    try {
      res = await fetchFn(DAILY_CHECK, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          // GitHub's API refuses requests without one.
          'User-Agent': 'athlean-fast-worker'
        },
        body: JSON.stringify({ ref: 'main', inputs: { jutro: 'true' } })
      });
    } catch (err) {
      lastError = `network: ${err && err.message ? err.message : err}`;
      continue;
    }
    if (res.ok) {
      if (res.body) await res.body.cancel();
      return attempt;
    }
    const detail = `GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`;
    // 401 bad or expired token, 403 no permission, 404 no access to the
    // repository, 422 the workflow does not take this input: retrying the
    // same request cannot help.
    if ([401, 403, 404, 422].includes(res.status)) throw new Error(detail);
    lastError = detail;
  }
  throw new Error(`daily check not started after 3 tries; last: ${lastError}`);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Answers a GET with a Range header from `cache` (Cloudflare's caches.default),
// which cuts the range itself, with no JavaScript per byte. The first request
// for a video in a Cloudflare location puts the whole file there (kept as
// long as its Cache-Control says, 7 days for /videos/*, _headers). The key is
// the path plus the size from the build, so a replaced video is not answered
// from the old copy, and made-up query strings do not fill the cache.
// Returns null when the request is not one for the cache (no Range, not GET,
// If-Range, size unknown, file not there): the caller then uses
// serveWithRanges. Exported for tests/videos.spec.js.
export async function serveFromCache(request, cache, fetchAsset, sizeOf) {
  const range = request.headers.get('Range');
  if (request.method !== 'GET' || range === null || request.headers.has('If-Range')) return null;
  const url = new URL(request.url);
  const size = sizeOf(url.pathname);
  if (!Number.isSafeInteger(size) || size <= 0) return null;

  const key = `${url.origin}${url.pathname}?size=${size}`;
  const ranged = () => new Request(key, { headers: { Range: range } });
  const hit = await cache.match(ranged());
  if (hit) return hit;

  // The plain file, without the visitor's Range or conditional headers.
  const full = await fetchAsset(new Request(url.origin + url.pathname));
  if (full.status !== 200 || !full.body) {
    if (full.body) await full.body.cancel();
    return null;
  }
  const headers = new Headers(full.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.delete('Content-Length'); // set by the fixed-length stream
  await cache.put(key, new Response(fixedLength(full.body, size), { status: 200, headers }));
  return (await cache.match(ranged())) || null;
}

// Answers `request` from `fetchAsset` (which ignores Range), honouring a
// single byte range. `sizeOf(pathname)` gives the file's size when the asset
// response does not. Exported for tests/videos.spec.js.
export async function serveWithRanges(request, fetchAsset, sizeOf) {
  const range = request.headers.get('Range');
  const ranged = range !== null && (request.method === 'GET' || request.method === 'HEAD');
  if (!ranged) return withAcceptRanges(await fetchAsset(request));

  // Always ask for the whole file: the slice is cut here.
  const headers = new Headers(request.headers);
  headers.delete('Range');
  headers.delete('If-Range');
  const full = await fetchAsset(new Request(request, { headers }));

  // 304, 404 and the like pass through untouched.
  if (full.status !== 200) return full;

  const length = full.headers.get('Content-Length');
  const size = length !== null ? Number(length) : sizeOf(new URL(request.url).pathname);
  if (!Number.isSafeInteger(size) || size < 0) return withAcceptRanges(full, false);

  // If-Range: the slice is only valid for the copy the browser already holds.
  // A date (no Last-Modified here) or another ETag means: send it all.
  const ifRange = request.headers.get('If-Range');
  if (ifRange !== null && ifRange !== full.headers.get('ETag')) return withAcceptRanges(full);

  const wanted = parseRange(range, size);
  if (wanted === null) return withAcceptRanges(full); // unreadable or several ranges: send it all
  if (wanted === 'unsatisfiable') {
    if (full.body) await full.body.cancel();
    const out = new Headers(full.headers);
    out.set('Content-Range', `bytes */${size}`);
    out.set('Accept-Ranges', 'bytes');
    out.delete('Content-Length');
    return new Response(null, { status: 416, headers: out });
  }

  const { start, end } = wanted;
  const part = end - start + 1;
  const out = new Headers(full.headers);
  out.set('Content-Range', `bytes ${start}-${end}/${size}`);
  out.set('Content-Length', String(part));
  out.set('Accept-Ranges', 'bytes');

  if (request.method === 'HEAD' || !full.body) {
    if (full.body) await full.body.cancel();
    return new Response(null, { status: 206, headers: out });
  }
  return new Response(fixedLength(sliceStream(full.body, start, end), part), { status: 206, headers: out });
}

// "bytes=a-b", "bytes=a-" or "bytes=-n" against a file of `size` bytes.
// Returns {start, end} (inclusive), 'unsatisfiable', or null when the header
// should be ignored (bad syntax, or more than one range).
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;

  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0 || size === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(m[1]);
  const last = m[2] === '' ? null : Number(m[2]);
  if (!Number.isSafeInteger(start)) return null;
  if (last !== null && (!Number.isSafeInteger(last) || last < start)) return null;
  if (start >= size) return 'unsatisfiable';
  return { start, end: last === null ? size - 1 : Math.min(last, size - 1) };
}

// Passes on bytes start..end (inclusive) of `body` and stops reading as soon
// as the last one is through, so "bytes=0-1" does not read the whole video.
function sliceStream(body, start, end) {
  let pos = 0;
  return body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      const from = pos;
      pos += chunk.byteLength;
      if (pos > start && from <= end) {
        controller.enqueue(chunk.subarray(Math.max(0, start - from), Math.min(chunk.byteLength, end + 1 - from)));
      }
      if (pos > end) controller.terminate();
    }
  }));
}

// On Cloudflare a streamed body is sent chunked unless its length is fixed;
// Safari wants the length. (Node, in the tests, has no FixedLengthStream.)
function fixedLength(stream, length) {
  if (typeof FixedLengthStream !== 'function') return stream;
  const { readable, writable } = new FixedLengthStream(length);
  stream.pipeTo(writable).catch(() => {});
  return readable;
}

// Tells the browser it may ask for parts, unless the size is unknown and
// parts therefore cannot be served.
function withAcceptRanges(response, canServeParts = true) {
  if (response.status !== 200) return response;
  const out = new Response(response.body, response);
  out.headers.set('Accept-Ranges', canServeParts ? 'bytes' : 'none');
  return out;
}
