// Results page: how many tokens each method saved on its latest run this visit, from the runs
// compare.js keeps under tokenz_runs. It only reads them; nothing here calls the engine.
// Prompt text is always written with textContent, never as HTML.
(function () {
  var RUNS_KEY = "tokenz_runs";
  var METHODS = ["nlp", "tfidf", "ai"];
  var NAMES = { nlp: "NLP", tfidf: "TF-IDF", ai: "AI rewrite" };
  var LEVELS = {
    conservative: "1 | Conservative", balanced: "2 | Balanced",
    aggressive: "3 | Aggressive", maximum: "4 | Maximum"
  };
  var OUTCOMES = { review_required: "Needs review", unchanged: "Original kept", error: "Couldn't run" };

  var box = document.querySelector("[data-results]");
  if (!box) return;
  // When the bars and numbers start: after the box has grown in when the page opens that way
  // (html.wb-arrive), at once otherwise. Fixed now, so it can't change when that class goes
  // mid-animation (styles.css, --rs-wait)
  box.style.setProperty("--rs-wait", document.documentElement.classList.contains("wb-arrive") ? "1.7s" : "0.15s");

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Dark panels, like Compare's prompt box: a name at the top, the content, and an optional strip
  // along the bottom
  function card(tagName, className, label) {
    var box = make(tagName, "wb-card " + className);
    var head = make("div", "wb-card-head");
    head.append(make("h2", "wb-card-title", label));
    box.append(head);
    return { box: box, head: head };
  }

  function foot(text) {
    var strip = make("div", "wb-card-foot");
    strip.append(make("span", "wb-count", text));
    return strip;
  }

  // A number that counts up to its value: it fades in from a little below and counts from 0,
  // quickly at first and slowing smoothly into the real number (the same easing as the bars, so a
  // bar's number lands as its bar does). Its width is held at the final number's from the start,
  // so nothing beside it shifts while the digits change. The real number is there as text for
  // screen readers; with reduced motion it just shows
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var WAIT = document.documentElement.classList.contains("wb-arrive") ? 1700 : 150;
  var countCount = 0;
  function easeOut(t) { return 1 - Math.pow(1 - t, 5); }
  // slot(node, "37.5%") or slot(node, "228", { delay: ms after the page's wait, duration: ms })
  function slot(node, text, timing) {
    node.textContent = "";
    var parts = /^(\d+(?:\.(\d+))?)(.*)$/.exec(text);
    if (still || !parts) { node.textContent = text; return node; }
    var end = parseFloat(parts[1]), places = parts[2] ? parts[2].length : 0, unit = parts[3];
    var delay = WAIT + (timing && timing.delay != null ? timing.delay : countCount * 120);
    var duration = timing && timing.duration || 1600;
    countCount++;
    var real = make("span", "rs-sr", text);
    var shown = make("span", "rs-count", text);
    shown.setAttribute("aria-hidden", "true");
    shown.style.setProperty("--count-delay", delay + "ms");
    node.append(real, shown);
    function show(k) { shown.textContent = (end * k).toFixed(places) + unit; }
    // (once it's on the page: the final number's width held, then 0 shown until it starts)
    requestAnimationFrame(function () {
      shown.style.minWidth = shown.getBoundingClientRect().width + "px";
      show(0);
      var start = performance.now() + delay;
      function step(now) {
        var t = Math.min(1, Math.max(0, (now - start) / duration));
        show(easeOut(t));
        if (t < 1) requestAnimationFrame(step);
        else shown.textContent = text;
      }
      requestAnimationFrame(step);
    });
    return node;
  }

  function compareLink(text) {
    var link = make("a", null, text);
    link.href = "compare.html";
    return link;
  }

  var runs = {};
  try { runs = JSON.parse(sessionStorage.getItem(RUNS_KEY)) || {}; } catch (e) {}
  var done = METHODS.filter(function (method) { return runs[method] && runs[method].result; });
  // Only the most recent prompt's runs: an older prompt's run stays in Compare's History, not here
  if (done.length) {
    var newest = done.reduce(function (a, b) { return (runs[b].at || 0) > (runs[a].at || 0) ? b : a; });
    var latestText = runs[newest].result.original_text;
    done = done.filter(function (method) { return runs[method].result.original_text === latestText; });
  }

  if (!done.length) {
    var empty = make("div", "rs-empty");
    var go = compareLink("Go to Compare");
    go.className = "wb-primary";
    empty.append(make("h2", null, "Nothing to compare yet"),
      make("p", null, "Paste a prompt on Compare, run NLP, TF-IDF or the AI rewrite on it, and the results show up here side by side."), go);
    box.append(empty);
    return;
  }

  var results = done.map(function (method) { return runs[method].result; });
  var samePrompt = results.every(function (r) { return r.original_text === results[0].original_text; });
  var encodings = done.map(function (method) { return runs[method].encoding; });
  var sameEncoding = encodings.every(function (name) { return name === encodings[0]; });

  // "NLP", "NLP and TF-IDF", "NLP, TF-IDF and AI rewrite"
  function names(list) {
    var words = list.map(function (method) { return NAMES[method]; });
    return words.length > 1 ? words.slice(0, -1).join(", ") + " and " + words[words.length - 1] : words[0];
  }

  if (done.length < METHODS.length) {
    var missing = METHODS.filter(function (method) { return done.indexOf(method) === -1; });
    var tip = make("p", "rs-notice");
    tip.append("Run " + names(missing) + " on ", compareLink("Compare"),
      " with the same prompt to see " + (done.length + missing.length === 2 ? "both methods" : "every method") + " side by side.");
    box.append(tip);
  }
  if (!sameEncoding) {
    box.append(make("p", "rs-notice is-warning", "These runs counted tokens in different ways (" + encodings.join(" and ") +
      "), so their numbers can't share a chart. Pick the same option under Advanced settings on Compare and run both again."));
  } else if (!samePrompt) {
    box.append(make("p", "rs-notice is-warning", "These runs used different prompts, so each method is shown against its own original. Use the same prompt for both for a fair comparison."));
  }

  // One card per method

  var cards = make("div", "rs-cards");
  done.forEach(function (method, i) {
    var r = results[i];
    var one = card("section", "rs-card", NAMES[method]);
    one.head.append(make("span", "wb-pill is-" + r.status, OUTCOMES[r.status] || r.status));
    one.box.append(slot(make("p", "rs-card-num"), r.reduction_percent.toFixed(1) + "%"),
      foot(r.original_target_tokens + " → " + r.candidate_target_tokens + " tokens | " + r.tokens_saved + " saved" +
        (method === "ai" && r.chosen ? " | " + String(r.chosen).replace(/ \u00b7 /g, " | ") : "")));
    cards.append(one.box);
  });
  box.append(cards);

  // The chart: one bar per prompt version, all measured from zero

  function describe(name, tokens, original) {
    if (original == null) return name + ": " + tokens + " tokens, the starting point.";
    var saved = original - tokens;
    var share = original ? (100 * saved / original).toFixed(1) : "0.0";
    return name + ": " + tokens + " tokens, " + saved + " fewer than the original (" + share + "%).";
  }

  if (sameEncoding) {
    var bars = [];
    if (samePrompt) {
      bars.push({ label: "Original prompt", tokens: results[0].original_target_tokens, baseline: true });
      done.forEach(function (method, i) {
        bars.push({ label: NAMES[method], tokens: results[i].candidate_target_tokens, original: results[i].original_target_tokens });
      });
    } else {
      done.forEach(function (method, i) {
        bars.push({ label: NAMES[method] + " original", tokens: results[i].original_target_tokens, baseline: true });
        bars.push({ label: NAMES[method], tokens: results[i].candidate_target_tokens, original: results[i].original_target_tokens });
      });
    }
    var top = Math.max.apply(null, bars.map(function (bar) { return bar.tokens; })) || 1;

    var chart = card("figure", "rs-chart", "Prompt tokens");
    var list = make("div", "rs-bars");
    list.setAttribute("role", "list");
    // Pointing at (or tabbing to) a bar shows a small dark card beside it with its numbers: a
    // title, then a row each with a coloured dot, a label and the value (styles.css .rs-tip). It
    // follows the pointer, and sits at the bar's end for the keyboard. Screen readers have each
    // bar's own label instead
    var tip = make("div", "rs-tip");
    tip.setAttribute("aria-hidden", "true");
    function tipRows(bar) {
      var rows = [["is-" + (bar.baseline ? "base" : "method"), "tokens", bar.tokens]];
      if (!bar.baseline) {
        var saved = bar.original - bar.tokens;
        rows.push(["is-base", "original", bar.original]);
        rows.push(["is-saved", "saved", saved + " | " + (bar.original ? (100 * saved / bar.original).toFixed(1) : "0.0") + "%"]);
      }
      return rows;
    }
    function showTip(bar, x, y) {
      tip.textContent = "";
      tip.append(make("p", "rs-tip-title", bar.label));
      var body = make("dl", "rs-tip-rows");
      tipRows(bar).forEach(function (row) {
        var item = make("div", "rs-tip-row " + row[0]);
        item.append(make("dt", null, row[1]), make("dd", null, String(row[2])));
        body.append(item);
      });
      tip.append(body);
      tip.classList.add("is-shown");
      placeTip(x, y);
    }
    function placeTip(x, y) {
      var area = chart.box.getBoundingClientRect();
      var left = x - area.left + 18, topAt = y - area.top + 18;
      // (kept inside the chart's box)
      left = Math.min(left, area.width - tip.offsetWidth - 12);
      topAt = Math.min(topAt, area.height - tip.offsetHeight - 12);
      tip.style.left = Math.max(12, left) + "px";
      tip.style.top = Math.max(12, topAt) + "px";
    }
    function hideTip() { tip.classList.remove("is-shown"); }

    bars.forEach(function (bar) {
      var row = make("div", "rs-bar" + (bar.baseline ? " is-baseline" : ""));
      row.setAttribute("role", "listitem");
      row.tabIndex = 0;
      var text = describe(bar.label, bar.tokens, bar.baseline ? null : bar.original);
      row.setAttribute("aria-label", text);
      var track = make("span", "rs-bar-track");
      var fill = make("span", "rs-bar-fill");
      fill.style.width = (100 * bar.tokens / top) + "%";
      fill.style.setProperty("--bar", bars.indexOf(bar));  // its turn to slide in (styles.css)
      track.append(fill);
      row.append(make("span", "rs-bar-label", bar.label), track, slot(make("span", "rs-bar-value"), String(bar.tokens), { delay: bars.indexOf(bar) * 300, duration: 2800 }));
      row.addEventListener("pointerenter", function (event) { showTip(bar, event.clientX, event.clientY); });
      row.addEventListener("pointermove", function (event) { placeTip(event.clientX, event.clientY); });
      row.addEventListener("pointerleave", hideTip);
      row.addEventListener("focus", function () {
        var end = fill.getBoundingClientRect();
        showTip(bar, end.right, end.top);
      });
      row.addEventListener("blur", hideTip);
      list.append(row);
    });
    chart.box.append(list, tip);
    box.append(chart.box);
  }

  // The table: the same numbers, plus outcome and settings

  var table = make("table", "wb-table rs-table");
  var thead = make("thead");
  var head = make("tr");
  ["Method", "Original", "After", "Saved", "Reduction", "Time", "Outcome", "Settings"].forEach(function (title) {
    head.append(make("th", null, title));
  });
  thead.append(head);
  var tbody = make("tbody");
  done.forEach(function (method, i) {
    var r = results[i];
    var settings = method === "nlp" ? "Strength " + (LEVELS[runs[method].nlp_mode] || runs[method].nlp_mode) :
      method === "ai" ? "Shortest: " + (r.chosen || "neither passed") :
      "Budget " + (r.selection_info ? r.selection_info.token_budget : "—") + " tokens";
    var tr = make("tr");
    [NAMES[method], r.original_target_tokens, r.candidate_target_tokens, r.tokens_saved,
      r.reduction_percent.toFixed(1) + "%", r.elapsed_seconds.toFixed(3) + " s",
      OUTCOMES[r.status] || r.status, settings + " | " + runs[method].encoding].forEach(function (value) {
      tr.append(make("td", null, String(value)));
    });
    tbody.append(tr);
  });
  table.append(thead, tbody);
  var numbers = card("section", "rs-numbers", "Run details");
  var wrap = make("div", "wb-table-wrap");
  wrap.append(table);
  numbers.box.append(wrap);
  box.append(numbers.box);

  // The texts themselves, for checking

  var details = make("details", "wb-details");
  var summary = make("summary", null, "Prompts and suggestions");
  // (everything under the line goes in one box, so it can open and close smoothly: below)
  var body = make("div", "rs-details-body");
  details.append(summary, body);
  // Your prompt once at the top (it's the same for every method), then one box per method:
  // its name, how many tokens it went from and to, and its suggestion
  var counts = done.map(function (method, i) { return results[i].original_target_tokens; });
  var same = counts.every(function (n) { return n === counts[0]; });
  var mine = make("section", "rs-text-group is-original");
  var mineHead = make("div", "rs-text-head");
  mineHead.append(make("h3", "rs-text-name", "Your prompt"));
  if (same) mineHead.append(make("span", "rs-text-count", counts[0] + " tokens"));
  mine.append(mineHead, make("div", "wb-text rs-text-body", results[0].original_text));
  body.append(mine);
  done.forEach(function (method, i) {
    var r = results[i];
    var kept = r.candidate_text === r.original_text;
    var group = make("section", "rs-text-group" + (kept ? " is-kept" : ""));
    var head = make("div", "rs-text-head");
    var saved = r.original_target_tokens - r.candidate_target_tokens;
    var pct = r.original_target_tokens ? (100 * saved / r.original_target_tokens).toFixed(1) : "0.0";
    head.append(make("h3", "rs-text-name", NAMES[method]),
      make("span", "rs-text-count", kept ? "Original kept | " + r.candidate_target_tokens + " tokens" :
        r.original_target_tokens + " → " + r.candidate_target_tokens + " tokens | saves " + saved + " (" + pct + "%)"));
    group.append(head, make("div", "wb-text rs-text-body", r.candidate_text));
    body.append(group);
  });
  box.append(details);

  // Opening and closing glide: the box under the line grows to its height and fades in, or
  // shrinks away and fades out, easing in and out, and the arrow turns with it (styles.css,
  // .rs-details-body and .is-open). A click part-way through turns it round from where it is.
  // With reduced motion it just opens and shuts
  var glide = null;
  summary.addEventListener("click", function (event) {
    event.preventDefault();
    var opening = !details.classList.contains("is-open");
    var from = details.open ? body.getBoundingClientRect().height : 0;
    var fade = details.open ? +getComputedStyle(body).opacity : 0;
    if (glide) { glide.cancel(); glide = null; }
    details.classList.toggle("is-open", opening);
    if (opening) details.open = true;
    if (still || !body.animate) {
      if (!opening) details.open = false;
      return;
    }
    var to = opening ? body.scrollHeight : 0;
    body.style.overflow = "hidden";
    var run = body.animate([
      { height: from + "px", opacity: fade },
      { height: to + "px", opacity: opening ? 1 : 0 }
    ], {
      duration: opening ? 560 : 420,
      easing: "cubic-bezier(0.65, 0, 0.35, 1)",
      fill: "forwards"
    });
    glide = run;
    run.onfinish = function () {
      if (glide !== run) return;
      if (!opening) details.open = false;
      body.style.overflow = "";
      run.cancel();
      glide = null;
    };
  });
})();
