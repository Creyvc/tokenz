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

  // The warp, for how far in it is (k, 0 to 1). Lighter than on a computer, so a phone draws every
  // frame of it in time: the canvas at 1.5 pixels a point (its streaks and glows are soft, and look
  // the same), and two thirds of the stars, plenty on a small screen
  var STAR_SHARE = 0.65;
  function paint(k) {
    var W = hole.clientWidth || window.innerWidth, H = hole.clientHeight || window.innerHeight;
    var d = Math.min(window.devicePixelRatio || 1, 1.5);
    if (W !== cw || H !== ch || d !== cd) {
      cw = W; ch = H; cd = d;
      hole.width = Math.round(W * d); hole.height = Math.round(H * d);
      g.setTransform(d, 0, 0, d, 0, 0);
    }
    g.clearRect(0, 0, W, H);
    drawn = k > 0;
    if (drawn) window.TokenzWarp.paint(g, W, H, k, STAR_SHARE);
  }

  // The warp follows the scroll, but never faster than SPEED of the whole jump a second (about 1.25s for all of it), so a hard
  // flick still lets it play; it stops a moment after the page does
  var SPEED = 0.8, k = 0, target = 0, frame = 0, last = 0;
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
    // (the warp takes most of a screen of scrolling, so it's the finger that flies through it; Three
    // Methods comes up from the bottom, unseen, behind it, and is just into the window as the flash
    // fills it. It has to end within the first screen's height: home-pixels.js stops drawing there)
    target = playing ? 0 : ease(clamp((y - 0.04 * H) / (0.9 * H)));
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
      // (by the layout, not as drawn: Three Methods is a little smaller while it fades in)
      var top = layoutTop(el) - window.scrollY;
      // (What We Measure turns black at its end: "Night falls", below)
      if (el !== next && window.TokenzNight > 0.5) return false;
      return top <= mid && top + el.offsetHeight > mid;
    }) || (on() && k >= 0.76 && hole.style.opacity !== "0");
    setClass("home-bar-light", light);
  }

  // On a touch screen the finger scrolls through the warp, and a gentle swipe comes to rest in it
  // like anywhere else on the page. The page only goes on by itself, at an even pace the eye can
  // follow (pacedTo), where stopping would look wrong:
  // - barely off the top (NEAR_TOP), it goes back to the top
  // - once the light has started to fill the window (PAST), it goes on to Three Methods, or back to
  //   the top if the hand was going up
  // - a flick hard enough to fly past Three Methods is slowed to the same pace and stops there
  // (no CSS scroll snap: it pulled the page back under a new touch)
  var touchScreen = window.matchMedia("(hover: none) and (pointer: coarse)");
  var NEAR_TOP = 0.12, PAST = 0.55;   // windows scrolled
  var PACE = 900;                     // ms for each window of the way
  var lastY = window.scrollY, lastAt = 0, speed = 0;   // speed in px a ms, down is more than 0
  var dir = 0, fingers = 0, settleTimer = 0, fromY = null, flung = false, glideFrame = 0;

  function stopGlide() {
    if (glideFrame) cancelAnimationFrame(glideFrame);
    glideFrame = 0;
  }
  // Scrolls the page to `to`, quick at first (it takes over from a moving page) and easing out
  function pacedTo(to) {
    stopGlide();
    clearTimeout(settleTimer);
    flung = false;
    var from = window.scrollY, began = 0;
    var time = Math.min(1700, Math.max(450, Math.abs(to - from) / windowH() * PACE));
    // (going down, never there before the warp has played out)
    if (to > from) time = Math.max(time, (1 - k) / SPEED * 1000 + 250);
    glideFrame = requestAnimationFrame(function step(now) {
      began = began || now;
      var p = Math.min(1, (now - began) / time);
      window.scrollTo({ top: from + (to - from) * Math.sin(p * Math.PI / 2), behavior: "instant" });
      glideFrame = p < 1 ? requestAnimationFrame(step) : 0;
    });
  }
  function free() {
    return !fingers && !glideFrame && flung && on() && touchScreen.matches && !root.classList.contains("intro-play");
  }
  // The finger is off and the page has stopped
  function settle() {
    if (!free()) return;
    flung = false;
    var y = window.scrollY, H = windowH(), stop = layoutTop(next);
    if (y <= 1 || y >= stop - 1) return;
    // (which way it went is from where the finger first touched: the browser may nudge the page
    // back a little after the finger lifts, which isn't the way the hand was going)
    var way = Math.abs(y - fromY) > 2 ? y - fromY : dir;
    if (y < NEAR_TOP * H) pacedTo(0);
    else if (y > PAST * H) pacedTo(way < 0 ? 0 : stop);
  }
  function settleSoon() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 140);
  }
  window.addEventListener("scroll", function (event) {
    var y = window.scrollY, now = event.timeStamp, dt = now - lastAt;
    if (y !== lastY) dir = y > lastY ? 1 : -1;
    if (dt > 0) speed = dt > 100 ? 0 : 0.5 * speed + 0.5 * (y - lastY) / dt;
    lastY = y; lastAt = now;
    if (!free()) return;
    var stop = layoutTop(next);
    // (a flick runs on for about half a second's worth of its speed)
    if (y > 1 && y < stop - 1 && speed > 0 && y + speed * 500 > stop - 0.25 * windowH()) pacedTo(stop);
    else settleSoon();
  }, { passive: true });
  ["touchstart", "touchend", "touchcancel"].forEach(function (type) {
    window.addEventListener(type, function (e) {
      fingers = e.touches.length;
      if (type === "touchstart") {
        // (a new touch takes the page back from a glide)
        if (fingers === 1) { fromY = window.scrollY; speed = 0; }
        flung = false;
        stopGlide();
        clearTimeout(settleTimer);
        return;
      }
      // (a tap doesn't count: only a finger that moved the page)
      if (!fingers && fromY != null && Math.abs(window.scrollY - fromY) > 2) { flung = true; settleSoon(); }
    }, { passive: true });
  });

  // Explore (home.js) goes down at the same pace, so the warp has time to play
  window.TokenzDiveTo = function (to) {
    if (!on() || !touchScreen.matches) return false;
    pacedTo(to);
    return true;
  };

  window.addEventListener("scroll", function () { update(); barTone(); }, { passive: true });
  window.addEventListener("resize", function () { update(); barTone(); });
  if (narrow.addEventListener) { narrow.addEventListener("change", update); still.addEventListener("change", update); }
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] });
  update();
  barTone();
})();

// Night falls: between What We Measure and the FAQ on a phone or in a narrow window, the page turns
// from white to black as it's scrolled (styles.css, .home-night), and back going up. It starts once
// the last measure has been read, its end above the middle of the screen, and is done just before
// the FAQ comes in at the bottom. Not with reduced motion
(function () {
  var end = document.querySelector(".home-end"), cover = document.querySelector(".home-cover");
  var last = end && end.querySelector(".measure-item:last-child");
  if (!end || !cover || !last) return;
  var narrow = window.matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var night = document.createElement("div");
  night.className = "home-night";
  night.setAttribute("aria-hidden", "true");
  end.append(night);
  function layoutTop(el) {
    var top = 0;
    for (; el; el = el.offsetParent) top += el.offsetTop;
    return top;
  }
  // (the tallest the window has been at this width, so the browser's bars sliding in and out don't
  // make the colour jump)
  var w = 0, H = 0, shown = -1;
  function fall() {
    if (window.innerWidth !== w) { w = window.innerWidth; H = 0; }
    H = Math.max(H, window.innerHeight);
    var k = 0;
    if (narrow.matches && !still.matches) {
      var from = layoutTop(last) + last.offsetHeight - 0.45 * H, to = layoutTop(cover) - H;
      k = Math.min(1, Math.max(0, (window.scrollY - from) / Math.max(1, to - from)));
      k = k * k * (3 - 2 * k);
    }
    if (k === shown) return;
    shown = window.TokenzNight = k;
    night.style.opacity = k.toFixed(3);
  }
  // (capture: before the glass bar, above, looks at how dark it is)
  window.addEventListener("scroll", fall, { passive: true, capture: true });
  window.addEventListener("resize", fall, true);
  if (narrow.addEventListener) { narrow.addEventListener("change", fall); still.addEventListener("change", fall); }
  fall();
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

// On a phone or in a narrow window, the piece nearest the middle of the screen (below the glass
// bar) is picked out as the page scrolls:
// - the FAQ: with no pointer to hover, that question is lit, its violet sweeping in as it reaches
//   the middle and back out as it leaves (.qa-item.is-lit, styles.css)
// - What We Measure: that measure grows to its full size, the width of the screen, and the others
//   shrink to half (.measure-item.is-focus, styles.css)
// (where each sits is read from the page's layout, not from how it's drawn, so a measure growing or
// shrinking never changes which one is picked)
(function () {
  var narrow = window.matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)");
  var bar = document.querySelector("header.nav:not(.nav-copy)");
  var groups = [
    { items: document.querySelectorAll(".home-cover .qa-item"), name: "is-lit", reach: 0.3, on: null },
    { items: document.querySelectorAll(".home-end .measure-item"), name: "is-focus", reach: 0.5, on: null }
  ].filter(function (group) { return group.items.length; });
  if (!groups.length) return;
  groups.forEach(function (group) { group.items = [].slice.call(group.items); });
  function layoutTop(el) {
    var top = 0;
    for (; el; el = el.offsetParent) top += el.offsetTop;
    return top;
  }
  var queued = false;
  function pick() {
    queued = false;
    var top = bar ? bar.getBoundingClientRect().bottom : 0, H = window.innerHeight;
    var mid = window.scrollY + (top + H) / 2;
    groups.forEach(function (group) {
      var best = null, gap = Infinity;
      if (narrow.matches) {
        group.items.forEach(function (item) {
          var from = layoutTop(item), to = from + item.offsetHeight;
          // (0 when the middle line runs through it, otherwise how far it is from the line)
          var d = from > mid ? from - mid : to < mid ? mid - to : 0;
          if (d < gap && d <= (H - top) * group.reach) { gap = d; best = item; }
        });
      }
      if (best === group.on) return;
      if (group.on) group.on.classList.remove(group.name);
      if (best) best.classList.add(group.name);
      group.on = best;
    });
  }
  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(pick); }
  }
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  if (narrow.addEventListener) narrow.addEventListener("change", queue);
  pick();
})();
