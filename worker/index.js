/* Relé na prihlásenie cez mobil (QR kód na TV).
 * GET  /         stránka pre mobil (pair.html)
 * PUT  /p/:id    mobil uloží zašifrovaný refresh token (kľúč pozná len TV a mobil, je za # v QR odkaze)
 * GET  /p/:id    TV si ho vyzdvihne (záznam ostáva, kým TV nepotvrdí, aby sa pri výpadku spojenia nestratil)
 * POST /p/:id    TV potvrdí prevzatie; záznam sa nahradí značkou „použité", obe vypršia po TTL
 * KV nemá atomické operácie: súbežné zápisy na to isté id môžu prejsť (id je náhodných 128 bitov). */
import page from './pair.html';

const TTL = 300, MAX = 4096, USED = '-', ID = /^[0-9a-f]{32}$/;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const res = (body, status, type) => new Response(body, { status, headers: { ...CORS, 'Content-Type': type || 'text/plain' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = url.pathname.match(/^\/p\/([^/]+)$/);
    if (url.pathname === '/' && req.method === 'GET') {
      return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer', 'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' https://www.googleapis.com" } });
    }
    if (!m || !ID.test(m[1])) return res('not found', 404);
    /* limity na IP (wrangler.toml [[ratelimits]]): polling TV a zápisy z mobilu majú oddelené počítadlá,
     * aby sa viac TV za jednou verejnou IP navzájom neblokovalo s mobilmi */
    const lim = req.method === 'GET' ? env.LIMIT_GET : env.LIMIT_PUT;   /* zápisy (PUT aj POST) majú prísnejší limit */
    if (lim && !(await lim.limit({ key: req.headers.get('cf-connecting-ip') || '' })).success) return res('slow down', 429);
    const key = 'p:' + m[1];
    if (req.method === 'GET') {
      const v = await env.PAIR.get(key, { cacheTtl: 30 });   /* najkratšia cache KV (aj pre chýbajúci záznam) */
      return v === null || v === USED ? res('', 404) : res(v, 200);
    }
    if (req.method === 'POST') {
      const v = await env.PAIR.get(key), iv = await req.text();   /* zapisuj len pre existujúci token: POST tak nepridá viac zápisov než PUT */
      if (v === null || v === USED) return res('', 404);
      if (!iv || v.split('.')[0] !== iv) return res('other record', 409);   /* potvrď len záznam, ktorý TV naozaj prevzala */
      await env.PAIR.put(key, USED, { expirationTtl: TTL });   /* značka „použité": ten istý QR už neprijme ďalší token */
      return res('ok', 200);
    }
    if (req.method === 'PUT') {
      const body = await req.text();
      if (!body || body.length > MAX) return res('bad body', 400);
      if (await env.PAIR.get(key) !== null) return res('exists', 409);
      await env.PAIR.put(key, body, { expirationTtl: TTL });
      return res('ok', 201);
    }
    return res('method not allowed', 405);
  }
};
