/* Fond animé « Nuit étoilée » du portfolio (canvas #sky, stylé dans assets/css/style.css) : ciel peint en touches, spirales et halos d'étoiles qui tournent.
   Si le visiteur a demandé de réduire les animations, le ciel s'affiche en image fixe. */
(function () {
  "use strict";
  /* ---------- Outils ---------- */
  function rng(seed) { // générateur déterministe : le décor est le même d'une page à l'autre
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(i, j) {
    var h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  var canvas, ctx, W = 0, H = 0, raf = 0, lastTs = 0, engine = null;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* =====================================================================
     1. NUIT ÉTOILÉE
     ===================================================================== */
  var nuit = (function () {
    var COLORS = ["#122A6E", "#1D3F94", "#2D5FC4", "#5B8FD9", "#A9C8EE", "#EEF0D8", "#F2C83A", "#F59E1B", "#6FAE9A"];
    var WIDTHS = [4, 4, 3.6, 3.4, 3.2, 3, 3.4, 3.2, 3];
    var strokes = [], buckets = [], stars = [], swirls = [], moon = null, S = 26, grad = null;

    function init() {
      var r = rng(1889), i, k;
      var big = Math.max(W, H);
      swirls = [
        { x: W * 0.36, y: H * 0.40, R: big * 0.15, dir: 1 },
        { x: W * 0.60, y: H * 0.52, R: big * 0.11, dir: -1 },
        { x: W * 0.05, y: H * 0.86, R: big * 0.075, dir: 1 } // une spirale dans la marge, jamais recouverte
      ];
      moon = { x: W * 0.90, y: Math.max(110, H * 0.17), R: Math.max(38, big * 0.035) };
      stars = [];
      var n = Math.max(7, Math.round(W * H / 150000));
      var tries = 0;
      while (stars.length < n && tries++ < 400) {
        // on favorise les marges, là où le contenu ne recouvre pas le ciel
        var side = r();
        var x = side < 0.4 ? r() * W * 0.16 : side < 0.8 ? W - r() * W * 0.16 : r() * W;
        var y = r() * H;
        var ok = Math.hypot(x - moon.x, y - moon.y) > moon.R * 4;
        for (k = 0; k < stars.length && ok; k++) if (Math.hypot(x - stars[k].x, y - stars[k].y) < 170) ok = false;
        for (k = 0; k < swirls.length && ok; k++) if (Math.hypot(x - swirls[k].x, y - swirls[k].y) < swirls[k].R * 1.2) ok = false;
        if (ok) stars.push({ x: x, y: y, R: 9 + r() * 12, dir: r() < 0.5 ? 1 : -1, ph: r() * 100 });
      }

      var vort = swirls.map(function (s) { return { x: s.x, y: s.y, R: s.R * 1.5, dir: s.dir, kind: 1 }; })
        .concat(stars.map(function (s) { return { x: s.x, y: s.y, R: s.R * 4.2, dir: s.dir, kind: 2 }; }))
        .concat([{ x: moon.x, y: moon.y, R: moon.R * 3.2, dir: 1, kind: 2 }]);

      strokes = [];
      buckets = COLORS.map(function () { return []; });
      for (var gy = -S; gy < H + S; gy += S) {
        for (var gx = -S; gx < W + S; gx += S) {
          var px = gx + (r() - 0.5) * S * 0.9, py = gy + (r() - 0.5) * S * 0.9;
          var vx = 0, vy = 0, wSwirl = 0, wStar = 0;
          for (i = 0; i < vort.length; i++) {
            var v = vort[i], dx = px - v.x, dy = py - v.y, d = Math.hypot(dx, dy) || 1;
            var w = Math.exp(-(d * d) / (v.R * v.R));
            if (w < 0.01) continue;
            // tangente + légère aspiration vers le centre : une spirale
            vx += w * v.dir * (-dy / d - 0.22 * dx / d);
            vy += w * v.dir * (dx / d - 0.22 * dy / d);
            if (v.kind === 1) wSwirl += w; else wStar += w;
          }
          var c, q = r();
          if (wStar > 0.45) c = q < 0.55 ? 6 : q < 0.8 ? 7 : 5;
          else if (wStar > 0.16) c = q < 0.4 ? 6 : q < 0.6 ? 8 : q < 0.8 ? 4 : 3;
          else if (wSwirl > 0.3) c = q < 0.35 ? 4 : q < 0.6 ? 3 : q < 0.8 ? 5 : 2;
          else c = q < 0.34 ? 0 : q < 0.68 ? 1 : q < 0.9 ? 2 : 3;
          var st = {
            x: px, y: py, vx: vx, vy: vy, w: Math.min(1, wSwirl + wStar),
            ph: r(), len: 11 + r() * 10, sp: 0.10 + r() * 0.08 + Math.min(1, wSwirl + wStar) * 0.16
          };
          strokes.push(st);
          buckets[c].push(st);
        }
      }
      grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#081238");
      grad.addColorStop(0.6, "#0D1E55");
      grad.addColorStop(1, "#12296A");
    }

    function spiral(s, t) {
      // bras de spirale en pointillés : le décalage des tirets les fait tourner
      ctx.lineCap = "round";
      var arms = 3, turns = 2.1, steps = 90;
      for (var a = 0; a < arms; a++) {
        ctx.beginPath();
        for (var i = 0; i <= steps; i++) {
          var u = i / steps;
          var ang = s.dir * (u * turns * Math.PI * 2 + t * 0.12) + a * (Math.PI * 2 / arms);
          var rad = s.R * (0.06 + 0.94 * u);
          var x = s.x + Math.cos(ang) * rad, y = s.y + Math.sin(ang) * rad * 0.86;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = a === 0 ? "rgba(238,240,216,0.85)" : a === 1 ? "rgba(169,200,238,0.8)" : "rgba(91,143,217,0.85)";
        ctx.lineWidth = 5;
        ctx.setLineDash([16, 13]);
        ctx.lineDashOffset = t * 26;
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    function halo(x, y, R, dir, t, warm) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, R * 3.6);
      g.addColorStop(0, warm ? "rgba(247,169,59,0.5)" : "rgba(245,207,74,0.42)");
      g.addColorStop(1, "rgba(245,207,74,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R * 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = "round";
      var rings = [["#F8E38C", 1.55], ["#F2C83A", 2.2], ["#C9D89A", 2.9]];
      for (var k = 0; k < rings.length; k++) {
        var rr = R * rings[k][1];
        ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2);
        ctx.strokeStyle = rings[k][0];
        ctx.globalAlpha = 0.9 - k * 0.2;
        ctx.lineWidth = 3.4;
        ctx.setLineDash([rr * 0.5, rr * 0.34]);
        ctx.lineDashOffset = dir * t * (22 - k * 5) * (k % 2 ? -1 : 1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.fillStyle = warm ? "#F7A93B" : "#FBF2B8";
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    }

    function draw(t) {
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.lineCap = "round";
      for (var b = 0; b < buckets.length; b++) {
        var list = buckets[b];
        ctx.beginPath();
        for (var i = 0; i < list.length; i++) {
          var s = list[i];
          var a = 0.55 * Math.sin(s.x * 0.0035 + s.y * 0.005 + t * 0.25);
          var k = 1 - s.w;
          var dx = Math.cos(a) * k + s.vx, dy = Math.sin(a) * k + s.vy;
          var d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
          var p = (t * s.sp + s.ph) % 1;
          var off = (p - 0.5) * S * 1.3, L = s.len * Math.sin(Math.PI * p) * 0.5;
          var cx = s.x + dx * off, cy = s.y + dy * off;
          ctx.moveTo(cx - dx * L, cy - dy * L);
          ctx.lineTo(cx + dx * L, cy + dy * L);
        }
        ctx.strokeStyle = COLORS[b];
        ctx.lineWidth = WIDTHS[b];
        ctx.stroke();
      }
      for (var j = 0; j < swirls.length; j++) spiral(swirls[j], t);
      for (j = 0; j < stars.length; j++) halo(stars[j].x, stars[j].y, stars[j].R, stars[j].dir, t + stars[j].ph, false);
      // lune : croissant orangé dans son halo
      halo(moon.x, moon.y, moon.R, 1, t, true);
      ctx.fillStyle = "#F2C83A";
      ctx.beginPath(); ctx.arc(moon.x, moon.y, moon.R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#F7A93B";
      ctx.beginPath(); ctx.arc(moon.x + moon.R * 0.38, moon.y - moon.R * 0.12, moon.R * 0.8, 0, Math.PI * 2); ctx.fill();
    }
    return { init: init, draw: draw };
  })();

  /* ---------- Boucle d'animation ---------- */
  function resize() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (engine) { engine.init(); engine.draw(lastTs / 1000 || 12); }
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (ts - lastTs < 30) return; // ~30 images/s suffisent pour un fond
    lastTs = ts;
    engine.draw(ts / 1000);
  }
  function start() {
    cancelAnimationFrame(raf); raf = 0;
    engine = nuit;
    if (!engine || !canvas) return;
    engine.init();
    engine.draw(lastTs / 1000 || 12);
    if (!reduce) raf = requestAnimationFrame(frame);
  }

  function build() {
    canvas = document.createElement("canvas");
    canvas.id = "sky";
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    ctx = canvas.getContext("2d");
    resize();
    start();
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(resize, 120); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();

/* Une image absente de assets/images/ est retirée plutôt qu'affichée cassée. */
document.querySelectorAll(".photo img").forEach(function (img) {
  img.addEventListener("error", function () {
    var fig = img.closest("figure");
    if (fig) fig.remove();
  });
});

/* Changer de langue en restant sur la même section de la page. */
document.querySelectorAll(".lang-switch").forEach(function (a) {
  a.addEventListener("click", function () {
    if (location.hash) a.href = a.href.split("#")[0] + location.hash;
  });
});
