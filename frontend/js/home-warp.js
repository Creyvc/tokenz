// The warp jump between Home's first screen and Three Methods, drawn on a canvas for how far in it
// is (k, 0 to 1, from the scroll alone): the window darkens, stars stream out from the middle and
// stretch into lines as it speeds up, violet squares (the site's pixels) fly past like the walls of
// a tunnel, a white light grows in the middle, and at the end it flashes the whole window white,
// out of which Three Methods comes. Used by video-cursor.js (a computer) and home-dive-phone.js (a
// phone or a narrow window): window.TokenzWarp.paint(context, width, height, k, share), share (0 to 1,
// all of them if left out) being how many of the stars to draw
(function () {
  // The warp's stars: each a fixed direction out from the middle, a starting point along it, a
  // brightness and a colour (white, lilac or violet), the same every time (a fixed seed)
  var STARS = [], seed = 7;
  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  for (var si = 0; si < 240; si++) {
    STARS.push({ a: rand() * Math.PI * 2, p: rand(), b: 0.45 + 0.55 * rand(), c: rand() < 0.55 ? 0 : rand() < 0.6 ? 1 : 2 });
  }
  var STAR_RGB = ["255,255,255", "203,196,255", "139,127,242"];
  var smooth = function (v) { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
  var frac = function (v) { return v - Math.floor(v); };

  function paint(g, W, H, k, share) {
    var cx = W / 2, cy = H / 2, reach = Math.hypot(W, H) / 2;
    // the dark deepens as it speeds up, most at the window's edges (a tunnel's depth)
    var veil = smooth(k / 0.5);
    var dim = g.createRadialGradient(cx, cy, 0, cx, cy, reach);
    dim.addColorStop(0, "rgba(6, 6, 10, " + (0.45 * veil).toFixed(3) + ")");
    dim.addColorStop(1, "rgba(6, 6, 10, " + (0.9 * veil).toFixed(3) + ")");
    g.fillStyle = dim;
    g.fillRect(0, 0, W, H);
    // how far it has travelled: slow at first, then faster and faster
    var travel = 2.4 * Math.pow(k, 1.6);
    var stretch = 0.04 + 1.1 * Math.pow(k, 1.5);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    // the stars: each runs out from the middle along its own line, faster further out, and
    // stretches into a streak as the speed builds (a faint violet trail and a bright core)
    var count = Math.round(STARS.length * (share > 0 && share < 1 ? share : 1));
    for (var i = 0; i < count; i++) {
      var st = STARS[i];
      var q = frac(st.p + travel);
      var r2 = 12 + reach * 1.1 * Math.pow(q, 2.2);
      var r1 = Math.max(6, r2 * (1 - stretch * (0.35 + 0.65 * q)));
      var fade = smooth(q / 0.18) * smooth((1 - q) / 0.04) * st.b * smooth(k / 0.12);
      if (fade <= 0.01) continue;
      var ca = Math.cos(st.a), sa = Math.sin(st.a);
      var x1 = cx + ca * r1, y1 = cy + sa * r1, x2 = cx + ca * r2, y2 = cy + sa * r2;
      // a soft violet trail the whole length, then the core in three pieces, faint at the tail and
      // brightest at the head, so each streak reads as motion rather than a drawn line
      g.strokeStyle = "rgba(139,127,242," + (0.3 * fade).toFixed(3) + ")";
      g.lineWidth = 1 + 3 * q * k;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.lineWidth = 0.6 + 1.6 * q;
      for (var piece = 0; piece < 3; piece++) {
        var f0 = piece / 3, f1 = (piece + 1) / 3;
        g.strokeStyle = "rgba(" + STAR_RGB[st.c] + "," + (fade * (0.25 + 0.375 * piece)).toFixed(3) + ")";
        g.beginPath();
        g.moveTo(x1 + (x2 - x1) * f0, y1 + (y2 - y1) * f0);
        g.lineTo(x1 + (x2 - x1) * f1, y1 + (y2 - y1) * f1);
        g.stroke();
      }
    }
    // the tunnel: squares, turned a little more each, rushing past from the middle
    var RINGS = 7, turn = 0.6 * k;
    for (var j = 0; j < RINGS; j++) {
      var rq = frac(j / RINGS + 1.3 * Math.pow(k, 1.4));
      var size = 10 + reach * 1.25 * Math.pow(rq, 2.4);
      var ra = smooth(rq / 0.25) * smooth((1 - rq) / 0.2) * smooth((k - 0.05) / 0.25) * (1 - smooth((k - 0.75) / 0.2));
      if (ra <= 0.01) continue;
      g.save();
      g.translate(cx, cy);
      g.rotate(turn + j * 0.12);
      g.strokeStyle = "rgba(139,127,242," + (0.85 * ra).toFixed(3) + ")";
      g.lineWidth = 1.5 + 3 * rq;
      g.strokeRect(-size, -size, size * 2, size * 2);
      // (a pixel at each corner, like the band's squares)
      g.fillStyle = "rgba(203,196,255," + ra.toFixed(3) + ")";
      var px = 3 + 7 * rq;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        g.fillRect(c[0] * size - px / 2, c[1] * size - px / 2, px, px);
      });
      g.restore();
    }
    g.restore();
    // the light at the end: a white glow in the middle, growing faster and faster
    var R = 6 + reach * 1.2 * Math.pow(k, 2.6);
    var glow = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.35, "rgba(236,234,254," + (0.75 + 0.25 * k).toFixed(3) + ")");
    glow.addColorStop(1, "rgba(139,127,242,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    // and the flash: the light swells out from the middle past every corner, a solid white that
    // spreads (never a grey fade over the dark), whole by the time Three Methods starts to come out
    // (it waits for 0.94 of the way); a last even lift makes sure no corner is left
    var bloom = smooth((k - 0.58) / 0.34);
    if (bloom > 0) {
      // (a wide, soft edge, so it reads as light spreading rather than a disc growing)
      var RB = reach * 1.9 * bloom;
      var white = g.createRadialGradient(cx, cy, 0, cx, cy, RB);
      white.addColorStop(0, "rgba(255,255,255,1)");
      white.addColorStop(0.45, "rgba(255,255,255,1)");
      white.addColorStop(0.72, "rgba(242,240,255,0.75)");
      white.addColorStop(1, "rgba(236,234,254,0)");
      g.fillStyle = white;
      g.fillRect(0, 0, W, H);
    }
    var lift = smooth((k - 0.86) / 0.07);
    if (lift > 0) {
      g.fillStyle = "rgba(255,255,255," + lift.toFixed(3) + ")";
      g.fillRect(0, 0, W, H);
    }
    }
  window.TokenzWarp = { paint: paint };
})();
