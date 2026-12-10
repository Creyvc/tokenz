// Home's first screen and its dive, and the video tile. Only with a mouse or trackpad, and not with
// reduced motion: touch screens and people who prefer less motion keep the page as it was.
//
// - Home's first screen keeps the normal cursor, with a scroll sign at the bottom middle ("SCROLL"
//   over a thin line a violet stroke runs down, as on How it works) that fades once the page moves.
// - The dive: scrolling down from the top, the sentence, the headline's two lines and the buttons
//   mask out one after another (each slides down behind its own edge), and the window jumps to
//   warp speed, like travelling through time: stars stream out of the middle and stretch into
//   lines, violet squares fly past like a tunnel's walls, a light grows in the middle and flashes
//   the window white; the first screen holds meanwhile (Home is taller for it, html.home-film in
//   styles.css), and Three Methods comes out of the flash. It follows the scroll only, never the
//   clock; scrolling back up plays it all backwards.
// - The tile (on every page with the sidebar: Home from Three Methods on, the other pages always),
//   once the sidebar is in, the video sits as a small tile just right
//   of the sidebar's black Tokenz badge (bottom left, a little gap between), about a third of the badge's height,
//   moving with the badge; it slides out from behind the badge only once the badge has slid in, and
//   going back up it stays with the badge and slides out of the window with it,
//   still playing but pixelated, a mosaic you can't make out. Clicking it opens the showreel in a
//   window over the page (16:9, at most 80% of the screen, on a dimmed page), playing from the
//   start with its sound (assets/video/showreel.mp4, the same at 2560×1440; everything else is silent), with a close button (Esc or a click on the dimmed page close it too). Over the tile the
//   cursor becomes a small black box reading "VIEW REEL".
// - Sharp corners throughout.
(function () {
  var root = document.documentElement;
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!fine.matches || still.matches) return;

  var CLICKABLE = "a[href], button, [role='button'], summary, label, input, select, textarea";
  // Nearing these, the normal cursor comes back a little before the pointer reaches them, so the
  // box never covers them: Explore and Compare, and the cookie banner (its buttons and link)
  var NEAR = ".home-actions a, .consent";
  var NEAR_PX = 40;
  var BOX_W = 240, BOX_H = 135, RADIUS = 0;
  var MOSAIC_W = 24, MOSAIC_H = 14;   // the pixelated tile is drawn this small, then scaled up
  var TILE_GAP = 12;                  // the space between the badge and the tile
  var TILE_OF_BADGE = 0.42;           // the tile's height, as a share of the badge's
  var LINE_PAST_NAV = 8;              // the thin line beside the sidebar sits this far past its edge

  var box = document.createElement("div");
  box.className = "video-cursor";
  box.setAttribute("aria-hidden", "true");
  var video = document.createElement("video");
  video.src = "assets/video/promo-1440.mp4";
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  var mosaic = document.createElement("canvas");
  mosaic.width = MOSAIC_W; mosaic.height = MOSAIC_H;
  mosaic.className = "video-mosaic";
  var mosaicCtx = mosaic.getContext("2d");
  box.append(video, mosaic);
  // the cursor over the tile: a small box that reads "VIEW REEL"
  var reelLabel = document.createElement("div");
  reelLabel.className = "reel-cursor";
  reelLabel.setAttribute("aria-hidden", "true");
  reelLabel.textContent = "VIEW REEL";
  // the film's corner marks: a thin plus at each corner, like a viewfinder, once it fills the window
  var marks = document.createElement("div");
  marks.className = "film-marks";
  marks.setAttribute("aria-hidden", "true");
  ["tl", "tr", "bl", "br"].forEach(function (corner) {
    var plus = document.createElement("span");
    plus.className = "film-mark is-" + corner;
    marks.appendChild(plus);
  });
  // with the cursor box (after roshan-sahu.com): dashed lines across the whole window through its
  // middle, passing behind it
  var lineH = document.createElement("div"), lineV = document.createElement("div");
  lineH.className = "vc-line is-h"; lineV.className = "vc-line is-v";
  lineH.setAttribute("aria-hidden", "true"); lineV.setAttribute("aria-hidden", "true");
  // the dark behind the film as it dissolves into Three Methods (under the film, over the page)
  var dim = document.createElement("div");
  dim.className = "film-dim";
  dim.setAttribute("aria-hidden", "true");
  document.body.append(lineH, lineV, dim, box, marks, reelLabel);

  // ---- Home's dive: a jump to warp speed as the page scrolls (in the film's place) ----
  // Drawn on one canvas over the first screen (drawHole): stars streaming out of the middle, a
  // tunnel of violet squares, a growing light and a white flash; Three Methods' page then comes
  // out of the flash. It follows the scroll only, never the clock, and plays backwards going up.
  var hole = document.createElement("canvas");
  hole.className = "home-hole";
  hole.setAttribute("aria-hidden", "true");
  var hctx = hole.getContext("2d"), holeW = 0, holeH = 0, holeDpr = 0, holeDrawn = false;
  // and a scroll sign at the bottom of the first screen, as on How it works (gone once it scrolls)
  var hint = document.createElement("div");
  hint.className = "home-scroll-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML = '<span class="home-scroll-hint-label">Scroll</span><span class="home-scroll-hint-line"></span>';
  document.body.append(hole, hint);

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

  // The warp jump, drawn for how far in it is (k, 0 to 1, from the scroll alone): the window
  // darkens, stars stream out from the middle and stretch into lines as it speeds up, violet
  // squares (the site's pixels) fly past like the walls of a tunnel, a white light grows in the
  // middle, and at the end it flashes the whole window white, out of which Three Methods comes
  function drawHole(k, covered) {
    var W = window.innerWidth, H = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2);
    if (W !== holeW || H !== holeH || d !== holeDpr) {
      holeW = W; holeH = H; holeDpr = d;
      hole.width = Math.round(W * d); hole.height = Math.round(H * d);
      hctx.setTransform(d, 0, 0, d, 0, 0);
    }
    var g = hctx;
    g.clearRect(0, 0, W, H);
    holeDrawn = k > 0;
    // (it stays whole until Three Methods has come out of it and settled, then goes)
    hole.style.opacity = covered >= 1 && emK >= 1 ? "0" : "1";
    if (k <= 0) return;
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
    for (var i = 0; i < STARS.length; i++) {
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
  function clearHole() {
    if (!holeDrawn) return;
    hctx.clearRect(0, 0, holeW, holeH);
    holeDrawn = false;
  }
  // The hole follows the scroll, but never faster than DIVE_SPEED of the whole dive a second, so
  // the dive takes its time however fast the page is scrolled (a fling, a jump with the keys);
  // it stops a moment after the page does
  var DIVE_SPEED = 0.95, holeK = 0, holeTarget = 0, holeCovered = 0, holeFrame = 0, holeLast = 0;
  function holeTo(k, covered) {
    holeTarget = k;
    holeCovered = covered;
    if (!holeFrame) { holeLast = 0; holeFrame = requestAnimationFrame(holeTick); }
  }
  function holeTick(now) {
    holeFrame = 0;
    var dt = Math.min(now - (holeLast || now), 50) / 1000;
    holeLast = now;
    var most = DIVE_SPEED * dt, step = (holeTarget - holeK) * Math.min(1, dt / 0.12);
    holeK += Math.max(-most, Math.min(most, step));
    if (Math.abs(holeTarget - holeK) < 0.002) holeK = holeTarget;
    // (shared, so the first screen's pixels can dive in with it: home-pixels.js)
    window.TokenzDive = holeK;
    if (holeK > 0) drawHole(holeK, holeCovered);
    else clearHole();
    // (Three Methods waits on the hole: as it finishes opening, let it show)
    if (emH) placeEmerge();
    if (holeK !== holeTarget) holeFrame = requestAnimationFrame(holeTick);
  }
  function placeLines() {
    lineH.style.transform = "translateY(" + shownY.toFixed(1) + "px)";
    lineV.style.transform = "translateX(" + shownX.toFixed(1) + "px)";
  }
  var revealed = false, mosaicFrame = 0;
  // the mosaic copies the playing video, a few blocks across, every frame while the tile is pixelated
  function drawMosaic() {
    mosaicFrame = 0;
    if (!box.classList.contains("is-dock") || revealed) return;
    if (video.readyState >= 2) mosaicCtx.drawImage(video, 0, 0, MOSAIC_W, MOSAIC_H);
    mosaicFrame = requestAnimationFrame(drawMosaic);
  }
  var next = document.querySelector(".home-next");
  // Where an element sits on the page by its layout, not as drawn: Three Methods' page is scaled
  // as it comes out of the hole (video-cursor.js), and its drawn position would mislead
  function layoutTop(el) {
    var top = 0;
    for (; el; el = el.offsetParent) top += el.offsetTop;
    return top;
  }

  // Three Methods comes out of the hole: while its page comes up (its top between the window's
  // bottom and top), it's held at the top of the window and drawn a little smaller in the middle,
  // where the hole is, faint and slightly out of focus; as the page scrolls on it settles into
  // place (easing out, like a camera landing on it), sharpening and filling in, at full size just
  // as its top reaches the top. Its progress glides after the scroll (EMERGE_EASE) so wheel steps
  // blend; from there the page scrolls on as before
  var EMERGE_EASE = 110, emK = 0, emTarget = 0, emFrame = 0, emLast = 0, emH = 0;
  // (called on every scroll, and by scroll-pace.js the moment it moves the page, so the page is
  // held in place in the same frame the scroll happens: a frame late, it would shiver with the scroll)
  function emerge(H) {
    if (!next || !onHome) return;
    if (!diving()) {
      if (emFrame) { cancelAnimationFrame(emFrame); emFrame = 0; }
      emK = emTarget = 0;
      placeEmerge();
      return;
    }
    emH = H || window.innerHeight;
    var top = layoutTop(next) - window.scrollY;
    emTarget = top <= 0 ? 1 : top >= emH ? 0 : 1 - top / emH;
    placeEmerge();
    if (!emFrame && emK !== emTarget) { emLast = 0; emFrame = requestAnimationFrame(emergeTick); }
  }
  function emergeTick(now) {
    emFrame = 0;
    var dt = Math.min(now - (emLast || now), 50);
    emLast = now;
    // (the glide tightens near the end, so it lands exactly as the page reaches the top and hands
    // over to the scroll without a nudge)
    var tau = EMERGE_EASE * Math.min(1, 4 * (1 - emTarget));
    emK = tau < 1 ? emTarget : emK + (emTarget - emK) * Math.min(1, dt / tau);
    if (Math.abs(emTarget - emK) < 0.001) emK = emTarget;
    placeEmerge();
    if (emK !== emTarget) emFrame = requestAnimationFrame(emergeTick);
  }
  // Draws it where it is now: the scroll as it stands, and how far it has come out
  function placeEmerge() {
    var H = emH, top = layoutTop(next) - window.scrollY;
    // (scrolling back up quickly, it keeps going back into the hole, fading, until it's gone,
    // rather than snapping out of view)
    if (emK <= 0 || emK >= 1) {
      if (next.style.transform) {
        ["transform", "transformOrigin", "opacity", "filter", "willChange"].forEach(function (p) { next.style[p] = ""; });
      }
    } else {
      // (it shows only once the hole has opened all the way, white to every corner, so its own
      // edges never show against anything but white)
      var k = emK * Math.min(1, Math.max(0, (holeK - 0.94) / 0.06));
      var out = 1 - Math.pow(1 - k, 3);                   // easing out: quick, then settling
      var scale = 0.6 + 0.4 * out;
      var held = Math.max(0, top);                         // (held at the window's top while it comes up)
      var cx = window.innerWidth / 2 - next.offsetLeft, cy = H / 2;
      next.style.willChange = "transform, opacity, filter";
      next.style.transformOrigin = "0 0";
      next.style.transform = "translateY(" + (-held).toFixed(1) + "px) translate(" + cx.toFixed(1) + "px, " + cy.toFixed(1) + "px) scale(" +
        scale.toFixed(4) + ") translate(" + (-cx).toFixed(1) + "px, " + (-cy).toFixed(1) + "px)";
      var fade = Math.min(1, k / 0.7);
      next.style.opacity = (fade * fade * (3 - 2 * fade)).toFixed(3);
      var blur = 6 * Math.pow(1 - k, 2);
      next.style.filter = blur > 0.3 ? "blur(" + blur.toFixed(2) + "px)" : "";
    }
    if (emK >= 1 && top <= 0) hole.style.opacity = "0";
  }
  // Home has the cursor and the film; the other pages only the tile beside the sidebar's badge
  var onHome = !!document.querySelector(".content.home");
  if (onHome) root.classList.add("home-film");
  // The dive is for the desktop layout only (a window over 800px wide, as home.js); in a narrower
  // window Three Methods' cards simply scroll up under the top bar
  var wide = window.matchMedia("(min-width: 801px) and (hover: hover), (min-width: 801px) and (pointer: fine)");
  function diving() { return onHome && wide.matches; }

  var x = -500, y = -500, shownX = x, shownY = y, inside = false, overClickable = false, frame = 0;
  var filmFrom = null;    // where the box starts growing from (the cursor, or the middle)

  function nearAny() {
    return Array.prototype.some.call(document.querySelectorAll(NEAR), function (el) {
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
      return Math.hypot(dx, dy) < NEAR_PX;
    });
  }

  var clamp = function (v) { return Math.min(1, Math.max(0, v)); };
  var ease = function (k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  var lerp = function (a, b, k) { return a + (b - a) * k; };

  // ---- the first screen's text masking out, each piece behind its own bottom edge ----
  function maskOut(scrollY, H) {
    var intro = ".content.home .home-intro:not(.is-copy) ";
    var pieces = [];
    var lede = document.querySelector(intro + ".home-lede");
    if (lede) pieces.push({ el: lede, clip: true });
    document.querySelectorAll(intro + ".home-headline .mask-rise").forEach(function (el) { pieces.push({ el: el, clip: false }); });
    var actions = document.querySelector(intro + ".home-actions");
    if (actions) pieces.push({ el: actions, clip: true });
    pieces.forEach(function (p, i) {
      var k = ease(clamp((scrollY - (0.03 + 0.04 * i) * H) / (0.16 * H)));
      if (k <= 0) {
        p.el.style.removeProperty("transform"); p.el.style.removeProperty("clip-path"); p.el.style.removeProperty("transition");
        return;
      }
      p.el.style.transition = "none";
      if (p.clip) {
        // moved down by k of its height and cut off by the same amount from its bottom: it slides
        // down out of sight behind the edge where it stood
        p.el.style.transform = "translateY(" + (k * 100).toFixed(2) + "%)";
        p.el.style.clipPath = "inset(-20% -5% " + (k * 100).toFixed(2) + "% -5%)";
      } else {
        // the headline's lines already sit in masks: each slides down out of its own
        p.el.style.transform = "translateY(" + (k * 135).toFixed(2) + "%)";
      }
    });
  }

  // ---- how far into the film: the box's growth (0 to 1) and how much the next page covers it ----
  function filmState() {
    var H = window.innerHeight, scrollY = window.scrollY;
    // (another page: no film, and the sidebar is always in)
    if (!onHome) return { grow: 0, covered: 1, scrollY: scrollY, H: H };
    // (fully open, and white, a little before Three Methods' page starts coming up at 0.65 of a window)
    var grow = ease(clamp((scrollY - 0.08 * H) / (0.5 * H)));
    var covered = next ? clamp(1 - (layoutTop(next) - scrollY) / H) : 0;
    return { grow: grow, covered: covered, scrollY: scrollY, H: H };
  }

  function update() {
    var f = filmState();
    emerge(f.H);
    // (in a narrow window the text just scrolls away with the first screen)
    maskOut(diving() ? f.scrollY : 0, f.H);
    // Going back up, the tile stays with the badge and slides out with it, the film only taking over
    // once the badge has gone (or the page has scrolled well back)
    var badgeNow = document.querySelector("header.nav:not(.nav-copy) .tz-lockup");
    var badgeRect = badgeNow ? badgeNow.getBoundingClientRect() : null;
    var leavingWithBadge = box.classList.contains("is-dock") && tileIn !== null && badgeRect && badgeRect.right > 1 && f.covered > 0.3;
    var film = diving() && !leavingWithBadge && f.grow > 0 && f.covered < 1 && !root.classList.contains("intro-play");
    // The hole follows the scroll alone, never the tile's comings and goings (it used to close a
    // moment while the tile slid out with the badge, then open again); once Three Methods has come
    // out of it and settled, it stays full and out of sight behind
    if (root.classList.contains("intro-play") || !diving()) holeTo(0, 0);
    else if (f.covered < 1) holeTo(f.grow, f.covered);
    else hole.style.opacity = emK >= 1 ? "0" : "1";
    // the scroll sign: only at the top of Home, fading as soon as the page moves
    hint.style.opacity = onHome && !root.classList.contains("intro-play") ? (1 - clamp(f.scrollY / (0.08 * f.H))).toFixed(3) : "0";
    lineH.classList.toggle("is-shown", false); lineV.classList.toggle("is-shown", false);
    marks.style.opacity = "0"; dim.style.opacity = "0";
    if (film) {
      // (the video stays out of it: the hole is drawn instead, and the normal cursor stays)
      box.classList.remove("is-film", "is-shown");
      root.classList.toggle("video-cursor-on", false);
      if (box.classList.contains("is-dock")) {
        box.classList.remove("is-dock", "is-revealed");
        revealed = false; tileIn = null; badgeLast = null;
        ["left", "top", "width", "height", "borderRadius", "transform", "clipPath", "transition", "opacity"].forEach(function (p) { mosaic.style[p] = ""; video.style[p] = ""; });
      }
      if (!video.paused) video.pause();
      return;
    }
    // past the first screen, with the sidebar in: the tile beside the badge
    var badge = document.querySelector("header.nav:not(.nav-copy) .tz-lockup");
    var r = badge ? badge.getBoundingClientRect() : null;
    var docked = leavingWithBadge || (f.covered >= 1 && r && r.width > 0 && !root.classList.contains("home-nav-hidden") && !root.classList.contains("intro-play"));
    box.classList.toggle("is-dock", !!docked);
    if (docked) { lineH.classList.toggle("is-shown", false); lineV.classList.toggle("is-shown", false); }
    if (!docked && revealed) { revealed = false; box.classList.remove("is-revealed"); }
    if (docked) {
      filmFrom = null;
      box.style.transform = "none";
      if (!tileFrame) tileFrame = requestAnimationFrame(trackTile);
      if (!revealed && !mosaicFrame) mosaicFrame = requestAnimationFrame(drawMosaic);
      box.classList.add("is-shown");
      root.classList.toggle("video-cursor-on", false);
      if (video.paused) video.play().catch(function () {});
      return;
    }
    // back to being the cursor
    tileIn = null; badgeLast = null;
    if (filmFrom || video.style.width) {
      filmFrom = null;
      [video, mosaic].forEach(function (el) {
        ["left", "top", "width", "height", "borderRadius", "transform", "clipPath", "transition", "opacity", "maskImage", "webkitMaskImage"].forEach(function (p) { el.style[p] = ""; });
      });
      box.style.transform = "translate(" + shownX.toFixed(1) + "px, " + shownY.toFixed(1) + "px)";
    }
    // (the first screen: before the film begins, above the top edge of the Three Methods page)
    var firstScreen = f.grow <= 0 && (!next || y < layoutTop(next) - window.scrollY);
    // (no video cursor any more: the normal cursor, and the scroll sign at the bottom)
    var show = false;
    box.classList.toggle("is-shown", show);
    lineH.classList.toggle("is-shown", show); lineV.classList.toggle("is-shown", show);
    if (show) placeLines();
    // the normal cursor is hidden only while the box stands in for it
    root.classList.toggle("video-cursor-on", show);
    if (show && video.paused) video.play().catch(function () {});
    if (!show && !video.paused) video.pause();
  }

  // The tile follows the badge every frame (so it moves with the sidebar as it slides in or out),
  // and only once the badge has come to rest does the tile slide out from behind its right edge
  var tileFrame = 0, tileIn = null, badgeLast = null, badgeStill = 0;
  var TILE_IN = 450;   // ms for the tile to slide out
  function trackTile(now) {
    tileFrame = 0;
    if (!box.classList.contains("is-dock")) return;
    var badge = document.querySelector("header.nav:not(.nav-copy) .tz-lockup");
    if (!badge) return;
    var r = badge.getBoundingClientRect();
    // (leaving with the sidebar: once the badge is out of the window, let the page decide what's next)
    if (tileIn !== null && r.right <= 1 && filmState().covered < 1) { update(); return; }
    var tileH = Math.round(r.height * TILE_OF_BADGE), tileW = Math.round(tileH * 16 / 9);
    // it fills the space between the badge and the thin line just right of the sidebar (at its edge
    // plus 8px), with the same gap on both sides
    var nav = badge.closest("header.nav");
    if (nav) { tileW = Math.round(nav.getBoundingClientRect().right + LINE_PAST_NAV - TILE_GAP - (r.right + TILE_GAP)); tileH = Math.round(tileW * 9 / 16); }
    // the badge is at rest once it hasn't moved for a few frames, fully in view
    var moved = !badgeLast || Math.abs(r.left - badgeLast.left) > 0.2 || Math.abs(r.top - badgeLast.top) > 0.2;
    badgeStill = moved ? 0 : badgeStill + 1;
    badgeLast = { left: r.left, top: r.top };
    if (tileIn === null && badgeStill >= 3 && r.left >= -0.5 && r.width > 0) tileIn = now;
    var k = tileIn === null ? 0 : Math.min(1, (now - tileIn) / TILE_IN);
    var e = 1 - Math.pow(1 - k, 3);
    // going out, the tile draws back behind the badge as far as the badge has left the window
    var out = tileIn === null ? 0 : clamp(-r.left / Math.max(1, r.width));
    e = Math.min(e, 1 - out);
    [video, mosaic].forEach(function (el) {
      el.style.transition = "none";
      el.style.left = (r.right + TILE_GAP).toFixed(1) + "px";
      el.style.top = (r.bottom - tileH).toFixed(1) + "px";
      el.style.width = tileW + "px";
      el.style.height = tileH + "px";
      el.style.borderRadius = "0px";
      // slid left by what's still hidden, and cut off at its own left edge: it comes out from the badge's side
      el.style.transform = "translateX(" + (-(1 - e) * tileW).toFixed(1) + "px)";
      el.style.clipPath = "inset(0 0 0 " + ((1 - e) * tileW).toFixed(1) + "px)";
      el.style.opacity = k > 0 ? "1" : "0";
    });
    tileFrame = requestAnimationFrame(trackTile);
  }

  // The box eases after the pointer (a fifth of the way each frame), centred on it
  function follow() {
    shownX += (x - shownX) * 0.22;
    shownY += (y - shownY) * 0.22;
    if (!box.classList.contains("is-film") && !box.classList.contains("is-dock")) {
      box.style.transform = "translate(" + shownX.toFixed(1) + "px, " + shownY.toFixed(1) + "px)";
      placeLines();
    }
    frame = Math.abs(x - shownX) + Math.abs(y - shownY) > 0.3 ? requestAnimationFrame(follow) : 0;
  }

  document.addEventListener("pointermove", function (event) {
    if (event.pointerType !== "mouse") return;
    var first = !inside;
    x = event.clientX; y = event.clientY;
    if (first) { shownX = x; shownY = y; }
    inside = true;
    overClickable = !!(event.target instanceof Element && event.target.closest(CLICKABLE));
    var overTile = box.classList.contains("is-dock") && (event.target === video || event.target === mosaic);
    reelLabel.classList.toggle("is-shown", overTile);
    reelLabel.style.transform = "translate(" + x + "px, " + y + "px) translate(-50%, -50%)";
    update();
    if (!frame) frame = requestAnimationFrame(follow);
  });
  document.addEventListener("pointerdown", function () { box.classList.add("is-pressed"); });
  document.addEventListener("pointerup", function () { box.classList.remove("is-pressed"); });
  document.documentElement.addEventListener("mouseleave", function () { inside = false; reelLabel.classList.remove("is-shown"); update(); });
  window.addEventListener("blur", function () { inside = false; update(); });
  window.addEventListener("scroll", update, { passive: true });
  // (scroll-pace.js moves the page inside its own animation frame: told at once, Three Methods is
  // held in place in that same frame)
  window.TokenzAfterScroll = function () { emerge(window.innerHeight); };
  window.addEventListener("resize", update);
  // the tile: a click shows the video clearly, another click pixelates it again
  // ---- the showreel window, opened from the tile ----
  var reel = document.createElement("div");
  reel.className = "reel-modal";
  reel.hidden = true;
  reel.setAttribute("role", "dialog");
  reel.setAttribute("aria-modal", "true");
  reel.setAttribute("aria-label", "Showreel");
  var reelBack = document.createElement("div");
  reelBack.className = "reel-modal-back";
  var reelFrame = document.createElement("div");
  reelFrame.className = "reel-modal-frame";
  var reelVideo = document.createElement("video");
  // (its own copy, with the sound: only this window ever plays sound, and only after a click)
  reelVideo.src = "assets/video/showreel.mp4";
  reelVideo.muted = false;
  reelVideo.loop = true;
  reelVideo.playsInline = true;
  reelVideo.controls = true;
  reelVideo.preload = "none";
  var reelClose = document.createElement("button");
  reelClose.type = "button";
  reelClose.className = "reel-modal-close";
  reelClose.setAttribute("aria-label", "Close the showreel");
  reelClose.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/></svg>';
  reelFrame.append(reelVideo, reelClose);
  reel.append(reelBack, reelFrame);
  document.body.appendChild(reel);
  var reelFrom = null;
  function openReel() {
    reelFrom = document.activeElement;
    reel.hidden = false;
    reelLabel.classList.remove("is-shown");
    reelVideo.currentTime = 0;
    reelVideo.play().catch(function () {});
    // (shown on the next frame, so it fades and grows in)
    requestAnimationFrame(function () { requestAnimationFrame(function () { reel.classList.add("is-open"); }); });
    reelClose.focus({ preventScroll: true, focusVisible: false });
  }
  function closeReel() {
    if (reel.hidden) return;
    reel.classList.remove("is-open");
    setTimeout(function () { reel.hidden = true; reelVideo.pause(); }, 300);
    if (reelFrom && reelFrom.focus) reelFrom.focus({ preventScroll: true });
  }
  box.addEventListener("click", function () {
    if (box.classList.contains("is-dock")) openReel();
  });
  reelClose.addEventListener("click", closeReel);
  reelBack.addEventListener("click", closeReel);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeReel();
  });

  // (the intro ends by removing a class from <html>: show the box then, if the pointer's in)
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] });
  update();
})();
