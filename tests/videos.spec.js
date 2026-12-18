// worker.js: videos are served in parts (206), as Safari needs to play them.
// Cloudflare's static files ignore Range and the Worker is not told the size,
// so the Worker cuts the part itself, sizing it from video-sizes.json, which
// tools-build.js writes on every build.
//
//   node tests/videos.spec.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let failures = 0;

function expect(name, ok, detail) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`);
  if (!ok) failures++;
}

// A file of `size` bytes (byte i = i % 251) that the fake asset store hands
// out in 64-byte chunks, like Cloudflare: 200, whole file, no Content-Length.
function store(size, { status = 200, etag = '"abc"' } = {}) {
  const data = Uint8Array.from({ length: size }, (_, i) => i % 251);
  const log = { asked: [], bytesRead: 0 };
  const fetchAsset = async request => {
    log.asked.push({ method: request.method, range: request.headers.get('Range'), ifRange: request.headers.get('If-Range') });
    if (status !== 200) return new Response('not found', { status, headers: { 'Content-Type': 'text/html' } });
    let pos = 0;
    const body = request.method === 'HEAD' ? null : new ReadableStream({
      pull(controller) {
        if (pos >= size) return controller.close();
        const chunk = data.slice(pos, pos + 64);
        pos += chunk.byteLength;
        log.bytesRead += chunk.byteLength;
        controller.enqueue(chunk);
      }
    }, { highWaterMark: 0 });
    return new Response(body, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=604800', ETag: etag } });
  };
  return { data, log, fetchAsset };
}

const URL_ = 'https://athleanfast.com/videos/probni.mp4';
const ask = (headers = {}, method = 'GET') => new Request(URL_, { method, headers });
const bytes = async res => new Uint8Array(await res.arrayBuffer());
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

(async () => {
  console.log('\nVideos in parts (worker.js)');

  // The real build writes the real sizes, and keeps them off the site.
  execFileSync('node', ['tools-build.js'], { cwd: ROOT, stdio: 'ignore' });
  const sizes = JSON.parse(fs.readFileSync(path.join(ROOT, 'video-sizes.json'), 'utf8'));
  const videos = fs.readdirSync(path.join(ROOT, 'videos')).filter(n => n.endsWith('.mp4'));
  expect('the build writes the size of every video',
    videos.length > 0 && videos.every(n => sizes['/videos/' + n] === fs.statSync(path.join(ROOT, 'videos', n)).size),
    JSON.stringify(sizes));
  expect('the sizes file and the Worker code are not published',
    !fs.existsSync(path.join(ROOT, '_site', 'video-sizes.json')) && !fs.existsSync(path.join(ROOT, '_site', 'worker.js')));

  const worker = await import(path.join(ROOT, 'worker.js'));
  const { serveWithRanges, parseRange } = worker;
  const SIZE = 1000;
  const sizeOf = p => (p === '/videos/probni.mp4' ? SIZE : undefined);

  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask(), s.fetchAsset, sizeOf);
    expect('no Range: the whole file, 200, and says parts can be asked for',
      res.status === 200 && res.headers.get('Accept-Ranges') === 'bytes' && same(await bytes(res), s.data));
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=0-1' }), s.fetchAsset, sizeOf);
    const body = await bytes(res);
    expect("Safari's first ask, bytes=0-1: 206, two bytes, sized",
      res.status === 206 && same(body, s.data.slice(0, 2)) && res.headers.get('Content-Range') === 'bytes 0-1/1000' && res.headers.get('Content-Length') === '2',
      `${res.status} ${res.headers.get('Content-Range')} ${body.length}`);
    expect('... and the rest of the file is not read', s.log.bytesRead <= 128, `read ${s.log.bytesRead} bytes`);
    expect('... the store is asked for the whole file, without Range', s.log.asked.length === 1 && s.log.asked[0].range === null);
    expect('... the asset headers stay (type, cache)', res.headers.get('Content-Type') === 'video/mp4' && res.headers.get('Cache-Control') === 'public, max-age=604800');
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=100-299' }), s.fetchAsset, sizeOf);
    expect('a middle part across chunk borders: exactly those bytes',
      res.status === 206 && same(await bytes(res), s.data.slice(100, 300)) && res.headers.get('Content-Range') === 'bytes 100-299/1000');
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=900-' }), s.fetchAsset, sizeOf);
    expect('bytes=900-: to the end', res.status === 206 && same(await bytes(res), s.data.slice(900)) && res.headers.get('Content-Range') === 'bytes 900-999/1000');
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=-50' }), s.fetchAsset, sizeOf);
    expect('bytes=-50: the last 50', res.status === 206 && same(await bytes(res), s.data.slice(950)) && res.headers.get('Content-Range') === 'bytes 950-999/1000');
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=990-5000' }), s.fetchAsset, sizeOf);
    expect('an end past the file is cut to the file', res.status === 206 && same(await bytes(res), s.data.slice(990)) && res.headers.get('Content-Length') === '10');
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=0-999' }), s.fetchAsset, sizeOf);
    expect('the whole file as a part: 206 with every byte', res.status === 206 && same(await bytes(res), s.data));
  }
  for (const range of ['bytes=1000-', 'bytes=1000-1200', 'bytes=-0']) {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: range }), s.fetchAsset, sizeOf);
    expect(`${range}: 416, says the size`, res.status === 416 && res.headers.get('Content-Range') === 'bytes */1000' && (await bytes(res)).length === 0,
      `${res.status} ${res.headers.get('Content-Range')}`);
  }
  for (const range of ['bytes=0-1,5-6', 'bytes=5-2', 'items=0-1', 'bytes=-', 'bytes=abc-']) {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: range }), s.fetchAsset, sizeOf);
    expect(`"${range}" is ignored: the whole file, 200`, res.status === 200 && same(await bytes(res), s.data), String(res.status));
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=0-1', 'If-Range': '"abc"' }), s.fetchAsset, sizeOf);
    expect('If-Range with the same copy: the part', res.status === 206);
    const s2 = store(SIZE);
    const res2 = await serveWithRanges(ask({ Range: 'bytes=0-1', 'If-Range': '"old"' }), s2.fetchAsset, sizeOf);
    expect('If-Range with an old copy: the whole new file', res2.status === 200 && same(await bytes(res2), s2.data));
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(ask({ Range: 'bytes=0-1' }, 'HEAD'), s.fetchAsset, sizeOf);
    expect('HEAD with Range: 206 headers, no body', res.status === 206 && res.headers.get('Content-Length') === '2' && res.body === null);
  }
  {
    const s = store(SIZE, { status: 404 });
    const res = await serveWithRanges(ask({ Range: 'bytes=0-1' }), s.fetchAsset, sizeOf);
    expect('a missing video stays a 404', res.status === 404);
  }
  {
    const s = store(SIZE);
    const res = await serveWithRanges(new Request('https://athleanfast.com/videos/nepoznat.mp4', { headers: { Range: 'bytes=0-1' } }), s.fetchAsset, sizeOf);
    expect('size unknown: the whole file, and no promise of parts', res.status === 200 && res.headers.get('Accept-Ranges') === 'none' && same(await bytes(res), s.data));
  }

  // The Worker as Cloudflare runs it, on a real video and its real size.
  {
    const name = videos[0];
    const file = fs.readFileSync(path.join(ROOT, 'videos', name));
    const env = { ASSETS: { fetch: async req => new Response(req.method === 'HEAD' ? null : file, { status: 200, headers: { 'Content-Type': 'video/mp4' } }) } };
    // Cloudflare sends no Content-Length to the Worker; the Response above
    // would not either once streamed, so drop any that Node adds.
    const fetchNoLength = async req => { const r = await env.ASSETS.fetch(req); const h = new Headers(r.headers); h.delete('Content-Length'); return new Response(r.body, { status: r.status, headers: h }); };
    const res = await worker.default.fetch(new Request(`https://athleanfast.com/videos/${name}`, { headers: { Range: 'bytes=10-19' } }), { ASSETS: { fetch: fetchNoLength } });
    expect(`the Worker on ${name}: bytes 10-19 of ${file.length}`,
      res.status === 206 && res.headers.get('Content-Range') === `bytes 10-19/${file.length}` && same(await bytes(res), new Uint8Array(file.subarray(10, 20))),
      `${res.status} ${res.headers.get('Content-Range')}`);
  }

  expect('parseRange: "bytes=0-" is the whole file', JSON.stringify(parseRange('bytes=0-', 10)) === '{"start":0,"end":9}');

  // On Cloudflare the slice comes from the cache, which answers Range itself:
  // slicing in JavaScript cost more CPU than the free plan's 10 ms a request.
  // A fake of caches.default: whole 200 responses in, ranges out.
  function fakeCache({ failPut = false } = {}) {
    const stored = new Map();
    const log = { puts: [], matches: [] };
    return {
      log,
      stored,
      async put(key, response) {
        if (failPut) throw new Error('cache full');
        log.puts.push({ key: String(key), status: response.status });
        stored.set(String(key), { headers: response.headers, data: await bytes(response) });
      },
      async match(request) {
        log.matches.push(request.url);
        const entry = stored.get(request.url);
        if (!entry) return undefined;
        const wanted = parseRange(request.headers.get('Range'), entry.data.length);
        const h = new Headers(entry.headers);
        h.set('CF-Cache-Status', 'HIT');
        const { start, end } = wanted;
        h.set('Content-Range', `bytes ${start}-${end}/${entry.data.length}`);
        return new Response(entry.data.slice(start, end + 1), { status: 206, headers: h });
      }
    };
  }
  const { serveFromCache } = worker;
  {
    const s = store(1000);
    const cache = fakeCache();
    const sizeOf = () => 1000;
    const first = await serveFromCache(ask({ Range: 'bytes=100-199' }), cache, s.fetchAsset, sizeOf);
    expect('cache: the first request stores the whole file once, as a 200',
      cache.log.puts.length === 1 && cache.log.puts[0].status === 200 && same(cache.stored.values().next().value.data, s.data), JSON.stringify(cache.log.puts));
    expect('cache: and gets its part from the cache', first && first.status === 206 && same(await bytes(first), s.data.subarray(100, 200)));
    expect('cache: the stored copy keeps the headers and says parts are fine',
      cache.stored.values().next().value.headers.get('Cache-Control') === 'public, max-age=604800' && cache.stored.values().next().value.headers.get('Accept-Ranges') === 'bytes');
    expect('cache: the file is asked for plainly, without the visitor\'s Range', s.log.asked.length === 1 && s.log.asked[0].range === null);

    const again = await serveFromCache(new Request(URL_ + '?x=1', { headers: { Range: 'bytes=900-' } }), cache, s.fetchAsset, sizeOf);
    expect('cache: later requests come from the cache alone, any query string',
      again && again.status === 206 && same(await bytes(again), s.data.subarray(900)) && s.log.asked.length === 1 && cache.log.puts.length === 1);
    expect('cache: the key is the path and the size from the build', cache.log.puts[0].key === 'https://athleanfast.com/videos/probni.mp4?size=1000', cache.log.puts[0].key);
  }
  {
    const s = store(1000);
    const cache = fakeCache();
    const skipped = [
      ['no Range', ask()],
      ['HEAD', ask({ Range: 'bytes=0-1' }, 'HEAD')],
      ['If-Range', ask({ Range: 'bytes=0-1', 'If-Range': '"old"' })]
    ];
    for (const [what, req] of skipped) {
      expect(`cache: ${what} is not for the cache (sliced as before)`, (await serveFromCache(req, cache, s.fetchAsset, () => 1000)) === null);
    }
    expect('cache: size unknown is not for the cache', (await serveFromCache(ask({ Range: 'bytes=0-1' }), cache, s.fetchAsset, () => undefined)) === null);
    const missing = store(10, { status: 404 });
    expect('cache: a missing file is not stored', (await serveFromCache(ask({ Range: 'bytes=0-1' }), cache, missing.fetchAsset, () => 10)) === null && cache.log.puts.length === 0);
  }
  // The Worker as Cloudflare runs it, with caches.default there.
  {
    const name = videos[0];
    const file = fs.readFileSync(path.join(ROOT, 'videos', name));
    let assetCalls = 0;
    const env = { ASSETS: { fetch: async () => { assetCalls++; return new Response(file, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=604800' } }); } } };
    const req = () => new Request(`https://athleanfast.com/videos/${name}`, { headers: { Range: 'bytes=10-19' } });
    try {
      globalThis.caches = { default: fakeCache() };
      const a = await worker.default.fetch(req(), env);
      const b = await worker.default.fetch(req(), env);
      expect(`the Worker on ${name}: parts from the cache, the file read once`,
        a.status === 206 && b.status === 206 && b.headers.get('CF-Cache-Status') === 'HIT' && same(await bytes(b), new Uint8Array(file.subarray(10, 20))) && assetCalls === 1,
        `${a.status} ${b.status} asset calls ${assetCalls}`);

      globalThis.caches = { default: fakeCache({ failPut: true }) };
      const quiet = console.log;
      console.log = () => {};
      const c = await worker.default.fetch(req(), env).finally(() => { console.log = quiet; });
      expect(`the Worker on ${name}: cache fails, the part is still sliced and sent`,
        c.status === 206 && c.headers.get('Content-Range') === `bytes 10-19/${file.length}` && same(await bytes(c), new Uint8Array(file.subarray(10, 20))));
    } finally {
      delete globalThis.caches;
    }
  }

  fs.rmSync(path.join(ROOT, '_site'), { recursive: true, force: true });
  console.log(`\n${failures ? failures + ' failed' : 'All passed'}`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
