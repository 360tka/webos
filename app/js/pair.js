/* Prihlásenie cez mobil: QR kód vedie na worker (priečinok worker/), mobil tam uloží refresh token
 * zašifrovaný AES-GCM kľúčom, ktorý je len za # v QR odkaze (na server sa nedostane). TV ho vyzdvihne pollingom.
 *   Pair.start(onToken)   ukáž QR a čakaj; onToken(refreshToken) sa zavolá raz
 *   Pair.stop()           Pair.wake() po vypršaní začne znova */
(function (w) {
  var URL = '';   /* adresa nasadeného workera, napr. https://tka360-pair.<účet>.workers.dev; prázdna = QR sa neukáže */
  var POLL = 3000, ROTATE = 290000, GIVEUP = 30 * 60000;   /* nový QR pred TTL 300 s; po 30 min prestaň (limity KV) */
  var $ = function (id) { return document.getElementById(id); };
  var subtle = w.crypto && w.crypto.subtle, timer = null, cur = null, started = 0, cb = null, run = 0;

  function hex(a) { return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  function b64u(a) { return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
  }
  function rnd(n) { return w.crypto.getRandomValues(new Uint8Array(n)); }

  function fresh() {
    cur = { id: hex(rnd(16)), key: rnd(16), at: Date.now() };
    var q = qrcode(0, 'M'); q.addData(URL + '/#' + cur.id + '.' + b64u(cur.key)); q.make();
    $('pairQr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    $('pairMsg').textContent = '';
  }
  function decrypt(body) {
    var p = body.split('.');
    return subtle.importKey('raw', cur.key, { name: 'AES-GCM' }, false, ['decrypt'])
      .then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64u(p[0]) }, k, unb64u(p[1])); })
      .then(function (pt) { return JSON.parse(String.fromCharCode.apply(null, new Uint8Array(pt))).r; });
  }
  function tick() {
    var my = run;
    if (Date.now() - started > GIVEUP) { timer = null; $('pairQr').innerHTML = ''; $('pairMsg').textContent = 'QR kód vypršal, stlač ľubovoľné tlačidlo'; return; }
    if (Date.now() - cur.at > ROTATE) fresh();
    fetch(URL + '/p/' + cur.id, { cache: 'no-store' })
      .then(function (r) { return r.status === 200 ? r.text().then(decrypt) : null; })
      .then(function (rt) {
        if (my !== run) return;
        if (rt) { Pair.stop(); cb(rt); return; }
        timer = setTimeout(tick, POLL);
      }, function () { if (my === run) timer = setTimeout(tick, POLL); });   /* výpadok siete / zlý obsah: skús znova */
  }

  w.Pair = {
    enabled: !!(URL && subtle && w.crypto.getRandomValues),
    start: function (onToken) {
      if (!Pair.enabled || timer) return;
      cb = onToken; run++; started = Date.now(); fresh(); $('pair').classList.remove('hidden');
      timer = setTimeout(tick, POLL);
    },
    stop: function () { run++; clearTimeout(timer); timer = null; },
    wake: function () { if (Pair.enabled && !timer && cb) Pair.start(cb); }
  };
})(window);
