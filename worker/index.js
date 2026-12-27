/* Relé na prihlásenie cez mobil (QR kód na TV).
 * GET  /         stránka pre mobil (pair.html)
 * PUT  /p/:id    mobil uloží zašifrovaný refresh token (kľúč pozná len TV a mobil, je za # v QR odkaze)
 * GET  /p/:id    TV si ho vyzdvihne; záznam sa hneď zmaže, inak vyprší po TTL */
import page from './pair.html';

const TTL = 300, MAX = 4096, ID = /^[0-9a-f]{32}$/;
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
    const key = 'p:' + m[1];
    if (req.method === 'GET') {
      const v = await env.PAIR.get(key);
      if (v === null) return res('', 404);
      await env.PAIR.delete(key);
      return res(v, 200);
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
