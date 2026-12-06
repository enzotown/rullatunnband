/* Rulla tunnband — rull-lek för barn 4–7 år.
 *
 * Ett tunnband står på ängen. Barnet håller fingret och släpper för att knuffa
 * det framåt: hur länge fingret hålls avgör hur hård knuffen blir. Bandet rullar
 * och saktar in av sig självt, så det gäller att knuffa lagom och i tid ända
 * fram till Kotten. En för hård knuff (när bandet redan rullar fort) eller ett
 * band som stannar lägger sig ner — då reser Kotten upp det och leken fortsätter
 * på samma ställe. Inget går förlorat.
 */
(function () {
  'use strict';

  var c = document.getElementById('c');
  var ctx = c.getContext('2d');
  var W = 1024, H = 768, DPR = 1;
  window.__errs = [];
  window.onerror = function (m) { window.__errs.push(String(m)); };

  var K = {
    himmel: '#cfeaf6', himmel2: '#eef7e2',
    gras: '#8fd06e', grasD: '#5fa84a', grasL: '#a9dd88', grasM: '#77c25c',
    jord: '#b98f5d', jordD: '#8f6a3f',
    sten: '#9aa4ab', stenL: '#dfe6ea', stenD: '#5f6970',
    guld: '#ffd24a', guldK: '#dda52a',
    vit: '#fffdf6', ink: '#3d3529',
    trad: '#b98449', tradD: '#8a5a2c'
  };

  /* ---------------- ljud ---------------- */
  var aktx = null;
  function ac() {
    if (!aktx) {
      var T = window.AudioContext || window.webkitAudioContext;
      if (!T) return null;
      try { aktx = new T(); } catch (e) { return null; }
    }
    if (aktx.state === 'suspended') aktx.resume().catch(function () {});
    return aktx;
  }
  function ton(f, dur, vol, typ, till) {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = typ || 'sine';
    o.frequency.setValueAtTime(f, a.currentTime);
    if (till) o.frequency.exponentialRampToValueAtTime(Math.max(30, till), a.currentTime + dur);
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, a.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur + 0.02);
  }
  function brus(dur, vol, frekvens) {
    var a = ac(); if (!a) return;
    var n = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, n, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = a.createBufferSource(); src.buffer = buf;
    var f = a.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = frekvens || 1400; f.Q.value = 1.1;
    var g = a.createGain(); g.gain.value = vol || 0.1;
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
  }
  function ljudKnuff(styrka) {
    ton(120 + 70 * styrka, 0.12, 0.10 + 0.10 * styrka, 'sine', 70);
    brus(0.07, 0.04 + 0.05 * styrka, 900 + 500 * styrka);
  }
  function ljudRull() { brus(0.05, 0.018, 2400); }
  function ljudValt() { ton(300, 0.34, 0.16, 'triangle', 110); brus(0.22, 0.07, 700); }
  function ljudRes() { ton(240, 0.16, 0.13, 'triangle', 420); ton(520, 0.14, 0.08, 'sine'); }
  function ljudStjarna(n) {
    var skala = [523, 587, 659, 784, 880];
    var f = skala[Math.min(4, n)] || 660;
    ton(f, 0.22, 0.16, 'triangle');
    setTimeout(function () { ton(f * 1.5, 0.20, 0.10, 'sine'); }, 90);
  }
  function ljudFest() {
    [523, 659, 784, 1047, 1319].forEach(function (f, i) {
      setTimeout(function () { ton(f, 0.30, 0.15, 'triangle'); }, i * 130);
    });
  }

  /* ---------------- röst ---------------- */
  var texten = '', textTid = 9;
  function say(t) {
    texten = t; textTid = 0;
    if (window.__rost && window.__rost(t)) return true; // röst från Shipholm
    return false;
  }

  /* ---------------- rundor ---------------- */
  var RUNDOR = [
    { dist: 1100, fric: 1.00 },
    { dist: 1400, fric: 0.96 },
    { dist: 1700, fric: 0.92 },
    { dist: 2000, fric: 0.88 }
  ];
  var MAXFART = 430;       /* snabbare än så välter bandet */
  var STJARNOR = 4;

  var G = {
    fas: 'intro', tid: 0, fasT: 0, lvl: 0, stj: 0,
    v: 0, x: 0, dist: RUNDOR[0].dist, cam: 0,
    haller: false, hallT: 0, kraft: 0, knuffar: 0,
    lagT: 0, tystT: 0, tips: 0, tipsTot: 0, hjalp: 0,
    valtT: 0, valtSkal: 0, valtOrsak: '',
    klarT: 0, festT: 0, kottenGlad: 0, roter: 0,
    partiklar: [], stjFlyg: [], knapp: null, knappIgen: null,
    damm: 0, vink: 0
  };
  var L = {};

  function layout() {
    var land = W > H * 1.02;
    L.land = land;
    L.gy = H * (land ? 0.795 : 0.745);
    L.ks = Math.min(W, H) * (land ? 0.175 : 0.155);
    L.ks = Math.max(74, L.ks);
    L.r = Math.min(W, H) * (land ? 0.092 : 0.080);
    L.r = Math.max(30, Math.min(74, L.r));
    L.hx = W * (land ? 0.315 : 0.30);
    L.hy = L.gy - L.r;
    L.fs = Math.max(15, Math.min(30, Math.min(W, H) * 0.032));
    L.midX = W * 0.5;
    L.knapp = { x: W * 0.5, y: H * (land ? 0.66 : 0.60), r: Math.min(W, H) * 0.105 };
    var bw = Math.max(190, Math.min(300, W * 0.30)), bh = Math.max(56, Math.min(76, H * 0.09));
    L.knappIgen = { x: W * 0.5 - bw / 2, y: H * 0.86 - bh, w: bw, h: bh };
    G.knapp = L.knapp; G.knappIgen = L.knappIgen;
  }

  function resize() {
    DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    W = Math.max(300, window.innerWidth);
    H = Math.max(300, window.innerHeight);
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
    c.style.width = W + 'px';
    c.style.height = H + 'px';
    layout();
  }

  /* ---------------- spelregler ---------------- */

  function borjaRunda(n) {
    G.lvl = n;
    G.dist = RUNDOR[Math.min(RUNDOR.length - 1, n)].dist;
    G.x = 0; G.cam = 0; G.v = 130; G.lagT = 0; G.tystT = 0;
    G.knuffar = 0; G.tips = 0; G.hjalp = 0;
    G.haller = false; G.hallT = 0; G.kraft = 0;
    G.fas = 'rullar'; G.fasT = 0;
    if (n === 0) say('Rulla tunnbandet till Kotten!');
    else say(n === 1 ? 'Nu blir det längre!' : 'Rulla igen!');
  }

  function knuffa(kraft) {
    if (G.fas !== 'rullar' && G.fas !== 'fest') return;
    var dv = 40 + 235 * kraft;
    G.v += dv;
    G.knuffar++;
    G.tystT = 0; G.lagT = 0; G.hjalp = 0;
    ljudKnuff(kraft);
    if (G.fas === 'rullar' && kraft > 0.93) valta('hard');
    else if (G.fas === 'rullar' && G.v > MAXFART) valta('fort');
    else if (G.fas === 'rullar' && kraft > 0.02 && G.knuffar === 3) say('Så ja!');
  }

  function valta(orsak) {
    if (G.fas !== 'rullar') return;
    G.fas = 'valt'; G.fasT = 0; G.valtT = 0;
    G.valtOrsak = orsak; G.valtSkal = 0;
    G.haller = false; G.kraft = 0;
    G.tips++; G.tipsTot++;
    ljudValt();
    say(orsak === 'fort' ? 'Oj, det gick för fort!' :
        (orsak === 'hard' ? 'Oj, för hård knuff!' : 'Oj, det stannade!'));
  }

  function klarRunda() {
    G.fas = 'klar'; G.fasT = 0; G.klarT = 0;
    G.v = 0;
    G.stj = Math.min(STJARNOR, G.stj + 1);
    G.kottenGlad = 1;
    ljudStjarna(G.stj - 1);
    for (var i = 0; i < 12; i++) {
      G.stjFlyg.push({ x: L.hx, y: L.hy - 10, vx: (Math.random() - 0.5) * 260,
                       vy: -120 - Math.random() * 180, t: 0 });
    }
    say(G.lvl >= RUNDOR.length - 1 ? 'Rätt! Du rullade hela vägen!' : 'Där är du! Så fint rullat!');
  }

  function fest() {
    G.fas = 'fest'; G.fasT = 0; G.festT = 0;
    G.stj = STJARNOR; G.kottenGlad = 1;
    G.x = 0; G.cam = 0; G.v = 0;
    ljudFest();
    say('Fest! Du kan rulla tunnband!');
    for (var i = 0; i < 70; i++) {
      G.partiklar.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.6,
                         vx: (Math.random() - 0.5) * 50, vy: 60 + Math.random() * 130,
                         f: ['#ffd24a', '#ef8064', '#7bcbb6', '#fffdf6', '#b98449'][i % 5],
                         s: 4 + Math.random() * 6, a: Math.random() * 6.28, sp: (Math.random() - 0.5) * 4 });
    }
  }

  function nasta() {
    if (G.lvl + 1 >= RUNDOR.length) fest();
    else borjaRunda(G.lvl + 1);
  }

  /* ---------------- uppdatering ---------------- */
  function update(dt) {
    if (dt > 0.1) dt = 0.1;
    G.tid += dt; G.fasT += dt;
    if (textTid < 9) textTid += dt;

    if (G.fas === 'rullar') {
      if (G.haller) {
        G.hallT += dt;
        G.kraft = Math.min(1, G.hallT / 0.62);
        if (G.hallT > 2.2) { G.haller = false; knuffa(G.kraft); G.kraft = 0; }
      }
      /* friktion: bandet saktar in av sig självt */
      var fric = RUNDOR[Math.min(RUNDOR.length - 1, G.lvl)].fric;
      if (G.tips >= 2) fric *= 0.72;
      var broms = (30 + 0.50 * G.v) * fric;
      G.v = Math.max(0, G.v - broms * dt);
      G.x += G.v * dt;
      G.roter += (G.v / Math.max(18, L.r)) * dt;

      if (G.v > 55) { G.damm += dt * (G.v / 240); if (G.damm > 0.22) { G.damm = 0; ljudRull(); } }

      /* tyst stund: bandet står nästan still */
      if (G.fasT > 1.2 && G.v < 22) {
        G.lagT += dt;
        if (G.lagT > 1.0) valta('stannade');
      } else G.lagT = 0;

      /* tyst tryck-hjälp */
      if (!G.haller) { G.tystT += dt; if (G.tystT > 8) G.hjalp = Math.max(G.hjalp, 1); }
      else G.tystT = 0;

      /* efter två vält: Kotten hjälper till med en mjuk knuff så det aldrig låser sig */
      if (G.tips >= 2 && G.v < 26 && !G.haller) {
        G.kraft = 0.5;
        G.haller = false;
        G.v += 130;
        G.kraft = 0;
        G.lagT = 0;
        ton(200, 0.1, 0.09, 'sine', 320);
      }

      if (G.x >= G.dist) { G.x = G.dist; klarRunda(); }
    } else if (G.fas === 'valt') {
      G.valtT += dt;
      G.valtSkal = Math.min(1, G.valtT / 0.42);
      if (G.valtT > 1.05 && !G.valtRes) { G.valtRes = true; ljudRes(); say('Jag reser upp det igen.'); }
      if (G.valtT > 1.85) {
        G.valtRes = false;
        G.fas = 'rullar'; G.fasT = 0; G.v = 95; G.lagT = 0; G.tystT = 0;
      }
    } else if (G.fas === 'klar') {
      G.klarT += dt;
      if (G.klarT > 1.7) nasta();
    } else if (G.fas === 'fest') {
      G.festT += dt;
      G.kottenGlad = 0.7 + 0.3 * Math.sin(G.festT * 6);
      G.v = Math.max(0, G.v - (26 + 0.45 * G.v) * dt);
      G.x += G.v * dt;
      G.roter += (G.v / Math.max(18, L.r)) * dt;
      if (G.x > W * 0.40) { G.x = 0; }
    }

    if (G.fas === 'rullar' || G.fas === 'valt') {
      G.cam = G.x;
    }

    /* partiklar */
    for (var i = G.partiklar.length - 1; i >= 0; i--) {
      var p = G.partiklar[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.sp * dt; p.vy += 40 * dt;
      if (p.y > H + 30) G.partiklar.splice(i, 1);
    }
    for (var j = G.stjFlyg.length - 1; j >= 0; j--) {
      var s = G.stjFlyg[j];
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 320 * dt;
      if (s.t > 1.2) G.stjFlyg.splice(j, 1);
    }
    G.kottenGlad = Math.max(0, G.kottenGlad - dt * (G.fas === 'fest' ? 0 : 0.45));
  }

  /* ---------------- ritning ---------------- */
  function rrect(x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(t, x, y, fs, col, align, vagt) {
    ctx.save();
    ctx.font = (vagt || 700) + ' ' + Math.round(fs) + "px ui-rounded, 'Trebuchet MS', system-ui, sans-serif";
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col || K.ink;
    ctx.fillText(t, x, y);
    ctx.restore();
  }
  function textB(t, x, y, fs, col) {
    ctx.save();
    ctx.font = '700 ' + Math.round(fs) + "px ui-rounded, 'Trebuchet MS', system-ui, sans-serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, fs * 0.22);
    ctx.strokeStyle = 'rgba(255,253,246,0.92)';
    ctx.strokeText(t, x, y);
    ctx.fillStyle = col || K.ink;
    ctx.fillText(t, x, y);
    ctx.restore();
  }
  function stjarna(x, y, r, fylld, alfa) {
    ctx.save();
    ctx.globalAlpha = alfa == null ? 1 : alfa;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? r * 0.46 : r;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = fylld ? K.guld : 'rgba(255,253,246,0.55)';
    ctx.fill();
    if (fylld) { ctx.strokeStyle = K.guldK; ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.stroke(); }
    ctx.restore();
  }

  function himmel() {
    var g = ctx.createLinearGradient(0, 0, 0, L.gy);
    g.addColorStop(0, K.himmel); g.addColorStop(1, K.himmel2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, L.gy + 2);

    /* sol */
    var sx = W * 0.84, sy = Math.min(H * 0.13, L.gy * 0.28), sr = Math.min(W, H) * 0.055;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 1.9, 0, 6.29);
    ctx.fillStyle = 'rgba(255,232,160,0.28)'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.29); ctx.fillStyle = '#ffe28e'; ctx.fill();

    /* moln, parallax 0.12 */
    var moln = [[120, 0.13, 1.0], [520, 0.20, 0.75], [860, 0.10, 1.15], [1250, 0.17, 0.85]];
    for (var i = 0; i < moln.length; i++) {
      var m = moln[i];
      var cx = ((m[0] - G.cam * 0.12) % 1500 + 1500) % 1500 - 150;
      var cy = H * m[1], s = sr * 0.9 * m[2];
      ctx.fillStyle = 'rgba(255,253,246,0.85)';
      ctx.beginPath();
      ctx.arc(cx, cy, s, 0, 6.29);
      ctx.arc(cx + s * 0.9, cy + s * 0.18, s * 0.78, 0, 6.29);
      ctx.arc(cx - s * 0.9, cy + s * 0.22, s * 0.68, 0, 6.29);
      ctx.arc(cx + s * 0.2, cy - s * 0.55, s * 0.66, 0, 6.29);
      ctx.fill();
    }
  }

  function backar() {
    /* två kullar, parallax 0.18 och 0.30 */
    var lager = [[0.18, 0.62, 0.055, '#b9e0a4'], [0.30, 0.72, 0.075, '#a3d68c']];
    for (var l = 0; l < lager.length; l++) {
      var p = lager[l], off = G.cam * p[0];
      ctx.beginPath();
      ctx.moveTo(0, L.gy);
      for (var x = 0; x <= W + 40; x += 40) {
        var y = L.gy - H * p[2] - Math.sin((x + off) * 0.0031 + l * 2.1) * H * 0.045
                - Math.sin((x + off) * 0.0011 + l) * H * 0.03;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, L.gy); ctx.closePath();
      ctx.fillStyle = p[3]; ctx.fill();
    }
  }

  function mark() {
    var g = ctx.createLinearGradient(0, L.gy, 0, H);
    g.addColorStop(0, K.gras); g.addColorStop(1, '#68b04e');
    ctx.fillStyle = g; ctx.fillRect(0, L.gy, W, H - L.gy);
    ctx.fillStyle = K.grasD; ctx.fillRect(0, L.gy, W, 3);

    /* stig där bandet rullar */
    ctx.fillStyle = 'rgba(233,200,148,0.34)';
    ctx.fillRect(0, L.gy + 4, W, Math.min(26, (H - L.gy) * 0.20));
    ctx.fillStyle = 'rgba(169,221,136,0.55)';
    ctx.fillRect(0, L.gy + 4 + Math.min(26, (H - L.gy) * 0.20), W, 3);
  }

  function trad(x, bas, h, typ) {
    if (typ === 0) {
      /* björk */
      ctx.fillStyle = '#f4efe2';
      rrect(x - h * 0.045, bas - h, h * 0.09, h, h * 0.03); ctx.fill();
      ctx.fillStyle = '#5b5148';
      for (var i = 1; i <= 3; i++) ctx.fillRect(x - h * 0.045, bas - h + h * 0.18 * i, h * 0.09, h * 0.022);
      ctx.fillStyle = '#6fbf57';
      ctx.beginPath();
      ctx.arc(x, bas - h * 0.98, h * 0.30, 0, 6.29);
      ctx.arc(x - h * 0.20, bas - h * 0.84, h * 0.22, 0, 6.29);
      ctx.arc(x + h * 0.20, bas - h * 0.86, h * 0.23, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath(); ctx.arc(x - h * 0.08, bas - h * 1.06, h * 0.11, 0, 6.29); ctx.fill();
    } else {
      /* gran */
      ctx.fillStyle = K.tradD;
      rrect(x - h * 0.035, bas - h * 0.35, h * 0.07, h * 0.35, h * 0.02); ctx.fill();
      for (var k = 0; k < 3; k++) {
        var ww = h * (0.34 - k * 0.075), yy = bas - h * (0.22 + k * 0.26);
        ctx.beginPath();
        ctx.moveTo(x, yy - h * 0.34);
        ctx.lineTo(x + ww, yy);
        ctx.lineTo(x - ww, yy);
        ctx.closePath();
        ctx.fillStyle = k % 2 ? '#4e9a4b' : '#5aa855'; ctx.fill();
      }
    }
  }

  function tradOchBlommor() {
    /* träd i parallax 0.55 */
    var sp = 330, off = G.cam * 0.55;
    var forsta = Math.floor((off - 200) / sp), sista = Math.ceil((off + W + 200) / sp);
    for (var i = forsta; i <= sista; i++) {
      var x = i * sp - off + (i % 3) * 46;
      var typ = ((i % 4) + 4) % 4 === 0 ? 0 : 1;
      var hh = H * (0.17 + ((i * 37) % 11) / 100);
      if (typ === 0) hh *= 1.05;
      trad(x, L.gy - 2, hh, typ);
    }

    /* gräs, blommor och småsten i bandets plan */
    var sp2 = 86, off2 = G.cam;
    var f2 = Math.floor(off2 / sp2) - 1, s2 = Math.ceil((off2 + W) / sp2) + 1;
    for (var j = f2; j <= s2; j++) {
      var bx = j * sp2 - off2 + ((j * 53) % 37);
      var by = L.gy + 16 + (((j * 29) % 7) / 7) * Math.max(20, (H - L.gy) * 0.62);
      if (by > H - 8) continue;
      var fra = ((j % 5) + 5) % 5;
      ctx.strokeStyle = fra === 0 ? 'rgba(80,150,60,0.65)' : 'rgba(80,150,60,0.45)';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + 3, by - 8, bx + 7, by - 12); ctx.stroke();
      if (fra === 0) {
        ctx.beginPath(); ctx.arc(bx + 8, by - 14, 3.2, 0, 6.29);
        ctx.fillStyle = '#fff6d8'; ctx.fill();
      } else if (fra === 2) {
        ctx.beginPath(); ctx.arc(bx + 8, by - 14, 3.0, 0, 6.29);
        ctx.fillStyle = '#ffb3a0'; ctx.fill();
      } else if (fra === 3) {
        ctx.beginPath(); ctx.arc(bx + 8, by - 14, 3.0, 0, 6.29);
        ctx.fillStyle = '#ffd24a'; ctx.fill();
      }
    }
  }

  function ritaKotten(x, y, bredd, glad, vink) {
    ctx.save();
    if (vink) { ctx.translate(x, y); ctx.rotate(vink); ctx.translate(-x, -y); }
    if (window.KOTTEN && KOTTEN.drawAtFeet) {
      KOTTEN.drawAtFeet(ctx, x, y, bredd, { wave: Math.min(1, 0.12 + glad * 0.88) });
    }
    ctx.restore();
  }

  function ritaTunnband(cx, cy, r, vinkel, valt) {
    var lut = valt || 0;   /* 0 = står, 1 = ligger platt */
    ctx.save();
    /* skugga */
    ctx.beginPath();
    ctx.ellipse(cx, L.gy + 2, r * (0.85 + 0.35 * lut), r * 0.20, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(60,80,40,0.20)'; ctx.fill();

    /* bandet ritar vi i lokal skala: en ring som trycks ihop när den välter */
    ctx.translate(cx, L.gy);
    ctx.scale(1 + 0.20 * lut, 1 - 0.70 * lut);
    var cy2 = cy - L.gy;   /* ringens mitt i lokal koordinat */

    var lw = Math.max(5, r * 0.155);
    ctx.beginPath(); ctx.arc(0, cy2, r, 0, 6.29);
    ctx.lineWidth = lw; ctx.strokeStyle = K.stenD; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, cy2, r, 0, 6.29);
    ctx.lineWidth = lw * 0.72; ctx.strokeStyle = K.sten; ctx.stroke();
    /* ljus på ovansidan */
    ctx.beginPath(); ctx.arc(0, cy2, r, Math.PI * 1.06, Math.PI * 1.94);
    ctx.lineWidth = lw * 0.34; ctx.strokeStyle = K.stenL; ctx.stroke();
    /* märke som visar att bandet rullar */
    ctx.beginPath(); ctx.arc(0, cy2, r, vinkel - 0.18, vinkel + 0.18);
    ctx.lineWidth = lw; ctx.strokeStyle = '#e0603f'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, cy2, r, vinkel + 2.96, vinkel + 3.24);
    ctx.lineWidth = lw; ctx.strokeStyle = '#f0a03f'; ctx.stroke();
    ctx.restore();
  }

  function ritaKraftmatare() {
    if (!G.haller) return;
    var cx = L.hx, cy = L.hy, r = L.r;
    var p = G.kraft;
    ctx.save();
    ctx.lineCap = 'round';
    /* yttre spår med det gröna fältet – syns hela tiden */
    var R1 = r * 1.34, w1 = Math.max(7, r * 0.15);
    ctx.beginPath(); ctx.arc(cx, cy, R1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
    ctx.lineWidth = w1; ctx.strokeStyle = 'rgba(255,253,246,0.62)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R1, -Math.PI / 2 + Math.PI * 2 * 0.30, -Math.PI / 2 + Math.PI * 2 * 0.72);
    ctx.lineWidth = w1; ctx.strokeStyle = 'rgba(93,200,120,0.92)'; ctx.stroke();
    /* inre båge som fylls: visar hur hård knuffen blir */
    var R2 = r * 1.10, w2 = Math.max(6, r * 0.11);
    var farg = p < 0.30 ? '#8fc7e8' : (p < 0.72 ? '#5dc878' : '#ef8064');
    ctx.beginPath(); ctx.arc(cx, cy, R2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p));
    ctx.lineWidth = w2; ctx.strokeStyle = farg; ctx.stroke();
    /* prick i änden */
    var a = -Math.PI / 2 + Math.PI * 2 * p;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R2, cy + Math.sin(a) * R2, w2 * 0.62, 0, 6.29);
    ctx.fillStyle = '#fffdf6'; ctx.fill();
    ctx.lineWidth = Math.max(2, w2 * 0.24); ctx.strokeStyle = farg; ctx.stroke();
    ctx.restore();
  }

  function ritaHjalp() {
    if (G.fas !== 'rullar' || G.haller) return;
    var visa = G.hjalp > 0 || (G.v < 80 && G.fasT > 2.2) || G.tystT > 4;
    if (!visa) return;
    var pul = 0.5 + 0.5 * Math.sin(G.tid * 4.4);
    ctx.save();
    ctx.beginPath(); ctx.arc(L.hx, L.hy, L.r * (1.34 + 0.10 * pul), 0, 6.29);
    ctx.lineWidth = Math.max(4, L.r * 0.10);
    ctx.strokeStyle = 'rgba(255,210,74,' + (0.30 + 0.45 * pul).toFixed(2) + ')';
    ctx.stroke();
    /* handflata + pil: håll här, släpp */
    var hx = L.hx + L.r * 0.05, hy = L.hy + L.r * 1.55 + (1 - pul) * 6;
    ctx.fillStyle = 'rgba(255,253,246,0.92)';
    ctx.beginPath(); ctx.ellipse(hx, hy, L.r * 0.34, L.r * 0.26, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(61,53,41,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(61,53,41,0.55)'; ctx.lineWidth = Math.max(3, L.r * 0.06);
    ctx.beginPath();
    ctx.moveTo(hx, hy - L.r * 0.30);
    ctx.lineTo(hx, hy - L.r * 0.78);
    ctx.moveTo(hx - L.r * 0.14, hy - L.r * 0.62);
    ctx.lineTo(hx, hy - L.r * 0.82);
    ctx.lineTo(hx + L.r * 0.14, hy - L.r * 0.62);
    ctx.stroke();
    ctx.restore();
  }

  function ritaHUD() {
    /* stjärnor uppe till höger (Kotten-fliken äger övre vänstra hörnet) */
    var r = Math.max(9, Math.min(15, W * 0.013));
    for (var i = 0; i < STJARNOR; i++) {
      var x = W - 18 - r - (STJARNOR - 1 - i) * (r * 2.5);
      stjarna(x, 20 + r * 0.3, r, i < G.stj, i < G.stj ? 1 : 0.85);
    }

    /* framstegsrad i mitten högst upp */
    if (G.fas === 'rullar' || G.fas === 'valt' || G.fas === 'klar') {
      var bw = Math.min(W * 0.40, 380), bh = Math.max(8, H * 0.012);
      var bx = W * 0.5 - bw / 2, by = Math.max(16, H * 0.035);
      rrect(bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(255,253,246,0.60)'; ctx.fill();
      var p = Math.max(0, Math.min(1, G.x / G.dist));
      rrect(bx, by, Math.max(bh, bw * p), bh, bh / 2);
      ctx.fillStyle = 'rgba(93,200,120,0.85)'; ctx.fill();
      /* bandet som prick */
      ctx.beginPath(); ctx.arc(bx + bw * p, by + bh / 2, bh * 0.95, 0, 6.29);
      ctx.fillStyle = K.sten; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = K.stenD; ctx.stroke();
      /* Kotten som flagga i slutet */
      ctx.beginPath(); ctx.arc(bx + bw + bh * 0.9, by + bh / 2, bh * 0.75, 0, 6.29);
      ctx.fillStyle = K.trad; ctx.fill();
    }
  }

  function ritaIntro() {
    var fs = Math.max(22, Math.min(46, Math.min(W, H) * 0.055));
    var tit = 'Rulla tunnband';
    textB(tit, W * 0.5, H * (L.land ? 0.22 : 0.20), fs, '#4a3f39');
    var fs2 = Math.max(14, Math.min(22, Math.min(W, H) * 0.027));
    text('Håll fingret och släpp lagom', W * 0.5, H * (L.land ? 0.22 : 0.20) + fs * 0.95, fs2, 'rgba(61,53,41,0.78)');

    /* spelknapp */
    var br = L.knapp.r;
    var by = L.knapp.y;
    G.knapp = L.knapp;
    ctx.beginPath(); ctx.arc(W * 0.5, by, br * 1.10, 0, 6.29);
    ctx.fillStyle = 'rgba(255,253,246,0.35)'; ctx.fill();
    ctx.beginPath(); ctx.arc(W * 0.5, by, br, 0, 6.29);
    ctx.fillStyle = '#5dc878'; ctx.fill();
    ctx.lineWidth = Math.max(3, br * 0.09); ctx.strokeStyle = '#3f9c5c'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - br * 0.26, by - br * 0.36);
    ctx.lineTo(W * 0.5 + br * 0.42, by);
    ctx.lineTo(W * 0.5 - br * 0.26, by + br * 0.36);
    ctx.closePath(); ctx.fillStyle = K.vit; ctx.fill();
  }

  function ritaFest() {
    var fs = Math.max(26, Math.min(52, Math.min(W, H) * 0.065));
    textB('Fest!', W * 0.5, H * 0.18, fs, '#4a3f39');
    var fs2 = Math.max(13, Math.min(20, Math.min(W, H) * 0.025));
    text('Du rullade hela vägen!', W * 0.5, H * 0.18 + fs * 0.92, fs2, 'rgba(61,53,41,0.78)');

    var bw = Math.max(190, Math.min(300, W * 0.30)), bh = Math.max(56, Math.min(76, H * 0.09));
    var bx = W * 0.5 - bw / 2, by = H * 0.86 - bh;
    G.knappIgen = { x: bx, y: by, w: bw, h: bh };
    rrect(bx, by, bw, bh, bh / 2);
    ctx.fillStyle = '#5dc878'; ctx.fill();
    ctx.lineWidth = Math.max(3, bh * 0.055); ctx.strokeStyle = '#3f9c5c'; ctx.stroke();
    text('En gång till?', W * 0.5, by + bh / 2, Math.min(24, bh * 0.36), K.vit);
  }

  function draw() {
    try {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      himmel();
      backar();

      if (G.fas === 'intro') {
        mark();
        tradOchBlommor();
        ritaTunnband(W * 0.32, L.gy - L.r, L.r, 0.6, 0);
        ritaKotten(W * 0.76, L.gy, L.ks, 0.35 + 0.25 * Math.sin(G.tid * 2.2), 0);
        ritaIntro();
        return;
      }

      mark();
      tradOchBlommor();

      /* Kotten vid målet */
      var kx = G.fas === 'fest' ? W * 0.80
             : L.hx + (G.dist - G.cam) + L.r * 2.0 + L.ks * 0.40;
      if (kx < W + L.ks * 1.2) {
        var glad = G.fas === 'klar' || G.fas === 'fest' ? 1 : 0.25 + 0.2 * Math.sin(G.tid * 1.8);
        ritaKotten(kx, L.gy, L.ks, glad, 0);
      }

      /* bandet */
      var hx = L.hx + (G.fas === 'fest' ? G.x : 0);
      var hy = L.hy;
      var valt = G.fas === 'valt' ? (G.valtT < 1.05 ? G.valtSkal : Math.max(0, 1 - (G.valtT - 1.05) / 0.5)) : 0;
      var hopp = 0;
      if (G.fas === 'rullar') hopp = -Math.abs(Math.sin(G.roter * 1.1)) * Math.min(3, G.v * 0.012);
      if (G.fas === 'fest') hopp = -Math.abs(Math.sin(G.roter * 1.4)) * 4;
      ritaTunnband(hx, hy + hopp, L.r, G.roter, valt);

      /* Kotten som reser upp bandet */
      if (G.fas === 'valt') {
        var hk = L.hx + L.r * (3.7 - 1.2 * Math.min(1, G.valtT / 0.5));
        ritaKotten(hk, L.gy, L.ks * 0.92, 0.3, 0);
      }

      ritaKraftmatare();
      ritaHjalp();
      ritaHUD();

      /* stjärnor som flyger vid klar runda */
      for (var i = 0; i < G.stjFlyg.length; i++) {
        var s = G.stjFlyg[i];
        stjarna(s.x, s.y, Math.max(5, L.r * 0.22) * (1 - s.t / 1.4), true, 1 - s.t / 1.2);
      }

      /* festkonfetti */
      for (var j = 0; j < G.partiklar.length; j++) {
        var p = G.partiklar[j];
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.f; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }

      if (G.fas === 'fest') ritaFest();

      /* talad mening som text om rösten inte hörs */
      if (textTid < 2.4 && texten && G.fas !== 'fest') {
        var al = textTid < 1.9 ? 1 : (2.4 - textTid) / 0.5;
        ctx.save(); ctx.globalAlpha = Math.max(0, al);
        var fs = Math.max(13, Math.min(19, W * 0.017));
        ctx.font = '700 ' + Math.round(fs) + "px ui-rounded, 'Trebuchet MS', system-ui, sans-serif";
        var tw = Math.min(W - 40, ctx.measureText(texten).width + 34);
        var ty = H * (L.land ? 0.16 : 0.155);
        rrect(W / 2 - tw / 2, ty - fs, tw, fs * 2, fs);
        ctx.fillStyle = 'rgba(255,253,246,0.88)'; ctx.fill();
        ctx.fillStyle = K.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(texten, W / 2, ty);
        ctx.restore();
      }
    } catch (e) {
      window.__errs.push('draw: ' + (e && e.message ? e.message : e));
    }
  }

  /* ---------------- inmatning ---------------- */
  function ned(x, y) {
    ac();
    if (G.fas === 'intro') {
      if (G.knapp && Math.hypot(x - G.knapp.x, y - G.knapp.y) < G.knapp.r * 1.25) {
        borjaRunda(0);
      } else {
        borjaRunda(0);
      }
      return;
    }
    if (G.fas === 'fest') {
      var k = G.knappIgen;
      if (k && x > k.x && x < k.x + k.w && y > k.y && y < k.y + k.h) {
        G.stj = 0; G.partiklar = []; G.festT = 0;
        borjaRunda(0);
        return;
      }
      G.haller = true; G.hallT = 0; G.kraft = 0;
      return;
    }
    if (G.fas === 'klar') { G.klarT = 99; return; }
    if (G.fas === 'valt') { G.valtT = Math.max(G.valtT, 1.6); return; }
    if (G.fas === 'rullar') {
      G.haller = true; G.hallT = 0; G.kraft = 0;
    }
  }

  function upp() {
    if (G.haller) {
      G.haller = false;
      var p = G.kraft;
      G.kraft = 0;
      if (G.fas === 'rullar' || G.fas === 'fest') knuffa(p);
    }
  }

  function ror(x, y) { /* inget att styra med fingrets väg */ }

  c.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    c.setPointerCapture && c.setPointerCapture(e.pointerId);
    ned(e.clientX, e.clientY);
  }, { passive: false });
  c.addEventListener('pointermove', function (e) { e.preventDefault(); ror(e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('pointerup', function () { upp(); });
  window.addEventListener('pointercancel', function () { upp(); });
  c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ---------------- testkrok ---------------- */
  window.__tt = {
    state: function () {
      return {
        fas: G.fas, lvl: G.lvl, stj: G.stj, v: Math.round(G.v), x: Math.round(G.x),
        dist: G.dist, tips: G.tips, tipsTot: G.tipsTot, haller: G.haller,
        kraft: Math.round(G.kraft * 100) / 100, knuffar: G.knuffar,
        errs: window.__errs.slice()
      };
    },
    ned: function (x, y) { ned(x, y); },
    upp: function () { upp(); },
    step: function (s) {
      var n = Math.max(1, Math.round(s / 0.016));
      for (var i = 0; i < n; i++) update(0.016);
    },
    hall: function (s) {
      ned(W / 2, H / 2);
      this.step(s);
      upp();
      this.step(0.02);
    },
    start: function () { borjaRunda(0); },
    knuffa: function (p) { knuffa(p); },
    valta: function (o) { valta(o || 'fort'); },
    auto: function () {
      if (G.fas === 'intro') borjaRunda(0);
      var varv = 0;
      while (G.fas !== 'fest' && varv < 4000) {
        varv++;
        if (G.fas === 'rullar') {
          if (!G.haller && G.v < 150) {
            ned(W / 2, H / 2);
            var holdN = Math.max(1, Math.round((0.30 + 0.30 * (150 - G.v) / 150) / 0.016));
            for (var i = 0; i < holdN; i++) update(0.016);
            upp();
          } else this.step(0.016);
        } else if (G.fas === 'valt') this.step(0.05);
        else if (G.fas === 'klar') this.step(0.05);
        else this.step(0.05);
      }
      return { fas: G.fas, stj: G.stj, varv: varv, errs: window.__errs.slice() };
    },
    rects: function () {
      return { W: W, H: H, gy: L.gy, hx: L.hx, hy: L.hy, r: L.r, ks: L.ks,
               knapp: G.knapp, knappIgen: G.knappIgen };
    },
    dbg: function () {
      return { fas: G.fas, x: G.x, cam: G.cam, dist: G.dist,
               kx: L.hx + (G.dist - G.cam) + L.r * 2.0 + L.ks * 0.40, hx: L.hx };
    }
  };

  resize();
  (function loop() {
    update(1 / 60);
    draw();
    requestAnimationFrame(loop);
  })();
})();
