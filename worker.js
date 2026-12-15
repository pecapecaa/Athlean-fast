// Cloudflare Worker sajta. Sve stranice i fajlove Cloudflare servira sam iz
// _site/; ovaj kod se poziva samo za /videos/* (wrangler.jsonc,
// "run_worker_first").
//
// Zašto postoji: Cloudflare statički fajlovi ne poštuju zaglavlje Range i
// uvek pošalju ceo fajl (200). Safari (iPhone, iPad, Mac) video pušta samo
// kad server vrati traženi deo (206 Partial Content), pa bez ovoga videi na
// iPhone-u ne rade. Ovde se uzme ceo fajl i pošalje samo traženi deo, bez
// čitanja ostatka.
//
// Veličinu fajla Cloudflare ovde ne kaže (nema Content-Length), a deo fajla
// bez nje ne može da se opiše, pa je zapisuje tools-build.js pri svakom
// buildu u video-sizes.json.

import SIZES from './video-sizes.json' with { type: 'json' };

export default {
  async fetch(request, env) {
    return serveWithRanges(request, req => env.ASSETS.fetch(req), path => SIZES[path]);
  }
};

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
