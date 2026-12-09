// The Worker: it serves the built game's files from dist/. wrangler.jsonc sends nothing here first, so a
// request reaches this only when no file matches it, and the files' own 404 answers.
//
// One exception: /built/data/ is the "how it was built" page's data, the transcripts of every thread that made
// the game. They are too big for the build and are made on the Mac mini, so they live in the R2 bucket
// BUILD_LOG (`bun tools/build-log/publish.ts` sends them).
const DATA = '/built/data/';

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith(DATA)) return buildLog(request, env, url.pathname.slice(DATA.length));
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function buildLog(request: Request, env: Env, key: string): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  if (!/^(index\.json|threads\/[0-9a-f]{10}\.json)$/.test(key)) return new Response('Not found', { status: 404 });
  const object = await env.BUILD_LOG.get(key, { onlyIf: request.headers });
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    etag: object.httpEtag,
    // The index changes when the data is sent again; a thread's file rarely does.
    'cache-control': key === 'index.json' ? 'public, max-age=300' : 'public, max-age=3600',
  });
  if (!('body' in object)) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}
