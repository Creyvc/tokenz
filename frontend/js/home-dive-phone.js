// Home's dive on a phone or in a narrow window: the same warp jump as on a computer
// (video-cursor.js), from the first screen into Three Methods. Scrolling down from the top, the
// first screen holds (html.home-dive-ph in styles.css makes Home taller and keeps the first screen
// in place, the browser doing it, so it never shakes under a finger); the sentence, the headline's
// two lines and the buttons slide down out of sight one after another; the pixel band zooms in and
// fades (home-pixels.js); stars stream out of the middle, violet squares fly past and the light
// flashes the window white (home-warp.js). Three Methods then comes up out of the white, faint and a
// little smaller at first, filling in and settling to full size as it reaches the top. It follows
// the scroll only, never the clock, and plays backwards going up. Not with reduced motion: then the
// page just scrolls.
(function () {
  var root = document.documentElement;
  var next = document.querySelector(".home-next");
  if (!document.querySelector(".content.home") || !next || !window.TokenzWarp) return;
  var narrow = window.matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  function on() { return narrow.matches && !still.matches; }

  var hole = document.createElement("canvas");
  hole.className = "home-hole is-phone";
  hole.setAttribute("aria-hidden", "true");
  document.body.appendChild(hole);
  var g = hole.getContext("2d"), cw = 0, ch = 0, cd = 0, drawn = false;

  // (<html>'s classes are only written when one actually changes: any write, even of the same
  // value, wakes the watcher at the end, which runs update again, round and round for ever)
  function setClass(name, want) {
    if (root.classList.contains(name) !== !!want) root.classList.toggle(name, !!want);
  }
  var clamp = function (v) { return Math.min(1, Math.max(0, v)); };
  var ease = function (k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  function layoutTop(el) {
    var top = 0;
    for (; el; el = el.offsetParent) top += el.offsetTop;
    return top;
  }

  // The warp, for how far in it is (k, 0 to 1)
  function paint(k) {
    var W = hole.clientWidth || window.innerWidth, H = hole.clientHeight || window.innerHeight;
    var d = Math.min(window.devicePixelRatio || 1, 2);
    if (W !== cw || H !== ch || d !== cd) {
      cw = W; ch = H; cd = d;
      hole.width = Math.round(W * d); hole.height = Math.round(H * d);
      g.setTransform(d, 0, 0, d, 0, 0);
    }
    g.clearRect(0, 0, W, H);
    drawn = k > 0;
    if (drawn) window.TokenzWarp.paint(g, W, H, k);
  }

  // The warp follows the scroll, but never faster than SPEED of the whole jump a second, so a hard
  // flick still lets it play; it stops a moment after the page does
  var SPEED = 0.95, k = 0, target = 0, frame = 0, last = 0;
  function tick(now) {
    frame = 0;
    var dt = Math.min(now - (last || now), 50) / 1000;
    last = now;
    var most = SPEED * dt, step = (target - k) * Math.min(1, dt / 0.12);
    k += Math.max(-most, Math.min(most, step));
    if (Math.abs(target - k) < 0.002) k = target;
    window.TokenzDive = k;
    paint(k);
    place();
    barTone();
    if (k !== target) frame = requestAnimationFrame(tick);
  }

  // The window's height, held steady: on a phone Safari's bars slide in and out as the page scrolls,
  // changing it; going by it, everything would shift as they do. The tallest it has been at this
  // width (a new width, a turned phone, starts over)
  var steadyW = 0, steadyH = 0;
  function windowH() {
    if (window.innerWidth !== steadyW) { steadyW = window.innerWidth; steadyH = 0; }
    steadyH = Math.max(steadyH, window.innerHeight);
    return steadyH;
  }

  // Three Methods coming up out of the white: once the flash has filled the window and its top is
  // on the way up, it fades in and settles from a little smaller (html.home-next-in, styles.css),
  // played over a moment rather than step by step with the scroll, so it's smooth under a finger
  function place() {
    var H = windowH(), top = layoutTop(next) - window.scrollY;
    var come = top <= 0 ? 1 : top >= H ? 0 : 1 - top / H;
    setClass("home-next-in", !on() || (k >= 0.94 && come > 0) || top <= 0);
    // the white goes once Three Methods is in, at the top
    hole.style.opacity = come >= 1 && k >= 1 ? "0" : "1";
  }

  function update() {
    var active = on();
    setClass("home-dive-ph", active);
    if (!active) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      if (k || drawn) { k = target = 0; window.TokenzDive = 0; paint(0); }
      setClass("home-dive-out", false);
      place();
      return;
    }
    var H = windowH(), y = window.scrollY, playing = root.classList.contains("intro-play");
    // The first screen's text slides down out of sight as soon as the page moves, one piece after
    // another, and comes back the same way at the top (html.home-dive-out, styles.css: played over a
    // moment, so it never shivers with the scroll)
    var out = !playing && y > 0.02 * H;
    if (out) setClass("home-dive-moved", true);
    setClass("home-dive-out", out);
    var top = layoutTop(next) - y;
    // (a shorter run than on a computer: Three Methods here rises from the bottom rather than
    // waiting at the top, so it comes up, unseen, behind the warp, and is a quarter of the way up
    // as the flash fills the window)
    target = playing ? 0 : ease(clamp((y - 0.04 * H) / (0.36 * H)));
    // (already past it, Three Methods at or above the top, after a jump down the page: no warp to
    // play, it's simply over)
    if (top <= 0 && target >= 1 && k < 1) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      k = 1; window.TokenzDive = 1; paint(1);
    }
    if (!frame && k !== target) { last = 0; frame = requestAnimationFrame(tick); }
    place();
  }

  // The glass bar at the top is clear, so on Home it takes the tone of what's behind it: dark glass
  // with light links over the black (the first screen, the FAQ), white glass with dark links over
  // the white (Three Methods, What We Measure, the warp's white flash). styles.css, home-bar-light
  var bar = document.querySelector("header.nav:not(.nav-copy)");
  var whites = [next, document.querySelector(".home-end")].filter(Boolean);
  function barTone() {
    if (!bar || !narrow.matches) { setClass("home-bar-light", false); return; }
    var mid = bar.getBoundingClientRect().height / 2;
    var light = whites.some(function (el) {
      var r = el.getBoundingClientRect();
      return r.top <= mid && r.bottom > mid;
    }) || (on() && k >= 0.76 && hole.style.opacity !== "0");
    setClass("home-bar-light", light);
  }

  window.addEventListener("scroll", function () { update(); barTone(); }, { passive: true });
  window.addEventListener("resize", function () { update(); barTone(); });
  if (narrow.addEventListener) { narrow.addEventListener("change", update); still.addEventListener("change", update); }
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] });
  update();
  barTone();
})();

// Home's end on a phone or in a narrow window: the page stops with the last question in the middle
// of the screen. styles.css leaves just enough black under it, from its height, measured here
// (again when the width changes, since the text wraps differently)
(function () {
  var last = document.querySelector(".content.home ~ .home-cover .qa-item:last-child");
  if (!last) return;
  var root = document.documentElement, w = 0;
  function measure() {
    if (window.innerWidth === w) return;
    w = window.innerWidth;
    root.style.setProperty("--qa-last-h", last.offsetHeight + "px");
  }
  window.addEventListener("resize", measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { w = 0; measure(); });
  measure();
})();
