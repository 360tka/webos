/* Prihlásenie cez mobil: QR kód vedie na worker (priečinok worker/), mobil tam uloží refresh token
 * zašifrovaný AES-GCM kľúčom, ktorý je len za # v QR odkaze (na server sa nedostane). TV ho vyzdvihne pollingom.
 *   Pair.start(onToken)   ukáž QR a čakaj; onToken(refreshToken) sa zavolá raz
 *   Pair.stop()           po 10 min sa QR nahradí tlačidlom #pairRetry, to volá Pair.start znova */
(function (w) {
  var URL = 'https://tka360-pair.tojemoc.workers.dev';   /* adresa nasadeného workera, napr. https://tka360-pair.<účet>.workers.dev; prázdna = QR sa neukáže */
  var POLL = 3000, TIMEOUT = 10000, GIVEUP = 10 * 60000, GRACE = 60000, MAXFLY = 2;
  /* po 10 min skry QR, ešte 60 s ticho čakaj (KV môže chýbajúci záznam cachovať až 60 s); TTL v KV beží až od zápisu z mobilu */
  var $ = function (id) { return document.getElementById(id); };
  var subtle = w.crypto && w.crypto.subtle, timer = null, cur = null, started = 0, cb = null, run = 0, fly = { n: 0 };   /* počet bežiacich požiadaviek, nový objekt pre každé spustenie */

  function hex(a) { return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  function b64u(a) { return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
  }
  function rnd(n) { return w.crypto.getRandomValues(new Uint8Array(n)); }

  function fresh() {
    cur = { id: hex(rnd(16)), key: rnd(16) };
    var q = qrcode(0, 'M'); q.addData(URL + '/#' + cur.id + '.' + b64u(cur.key)); q.make();
    $('pairQr').innerHTML = q.createSvgTag({ cellSize: 8, scalable: true });
    $('pairMsg').textContent = ''; show(true);
  }
  function show(qr) { $('pairQr').classList.toggle('hidden', !qr); $('pairHint').classList.toggle('hidden', !qr); $('pairRetry').classList.toggle('hidden', qr); }
  function decrypt(body, key) {
    var p = body.split('.');
    return subtle.importKey('raw', key, { name: 'AES-GCM' }, false, ['decrypt'])
      .then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64u(p[0]) }, k, unb64u(p[1])); })
      .then(function (pt) { return JSON.parse(String.fromCharCode.apply(null, new Uint8Array(pt))).r; });
  }
  function tick() {
    var my = run;
    var age = Date.now() - started;
    if (age > GIVEUP && !Pair.expired()) { show(false); $('pairMsg').textContent = 'QR kód vypršal'; }
    if (age > GIVEUP + GRACE) { run++; timer = null; return; }   /* koniec čakania: neskorá odpoveď už neprihlási (bez potvrdenia záznam v KV ostane) */
    var f = fly;
    if (f.n >= MAXFLY) { timer = setTimeout(tick, POLL); return; }   /* zaseknuté požiadavky sa nehromadia */
    var c = cur, next = false, freed = false, got = '';   /* kľúč patrí k tomuto id, aj keď medzitým príde nový QR */
    function free() { if (!freed) { freed = true; f.n--; } }   /* slot uvoľni raz: pri vypršaní guardu alebo pri odpovedi */
    function again() { if (!next && my === run) { next = true; timer = setTimeout(tick, POLL); } }
    var guard = setTimeout(function () { free(); again(); }, TIMEOUT);   /* zaseknutá požiadavka nesmie zastaviť polling; nerušíme ju, token z nej sa ešte použije */
    f.n++;
    fetch(URL + '/p/' + c.id, { cache: 'no-store' })
      .then(function (r) {
        if (my === run && !Pair.expired()) $('pairMsg').textContent = r.status === 429 ? 'Server je preťažený, skúšam znova…' : '';
        return r.status === 200 ? r.text().then(function (t) { got = t; return decrypt(t, c.key); }) : null; })
      .then(function (rt) {
        free(); clearTimeout(guard);
        if (my !== run) return;
        if (rt) {
          /* potvrdenie: až teraz worker označí záznam ako použitý; IV určuje presne ten prevzatý záznam
           * (textové telo = jednoduchá požiadavka bez CORS preflightu) */
          fetch(URL + '/p/' + c.id, { method: 'POST', body: got.split('.')[0] }).catch(function () {});
          Pair.stop(); cb(rt); return;
        }
        again();
      }, function () { free(); clearTimeout(guard); again(); });   /* výpadok siete / zlý obsah: skús znova */
  }

  w.Pair = {
    enabled: !!(URL && subtle && w.crypto.getRandomValues),
    start: function (onToken) {
      if (!Pair.enabled || (timer && !Pair.expired())) return;   /* po vypršaní (aj počas GRACE) spusti nový QR */
      clearTimeout(timer); cb = onToken; run++; fly = { n: 0 }; started = Date.now(); fresh(); $('pair').classList.remove('hidden');
      timer = setTimeout(tick, POLL);
    },
    stop: function () { run++; clearTimeout(timer); timer = null; },
    expired: function () { return !$('pairRetry').classList.contains('hidden'); }
  };
})(window);
