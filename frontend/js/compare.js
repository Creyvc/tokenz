// Compare page: paste a prompt, pick NLP, TF-IDF or the AI rewrite, run it through the TokenSaver
// engine (via api.js) and show the original and the suggestion side by side. The AI rewrite is the
// one option that sends the prompt on to an outside AI service (Groq and Google, through the engine). The form is kept for this visit
// under tokenz_compare_draft, and each finished run under tokenz_runs, which results.js reads.
// Prompt text is always written with textContent, never as HTML.
(function () {
  var DRAFT_KEY = "tokenz_compare_draft";
  var RUNS_KEY = "tokenz_runs";
  // Every finished run this visit, newest first, with the form as it was when it ran
  var HISTORY_KEY = "tokenz_history";
  var HISTORY_MAX = 30;
  var LIMIT_KEY = "tokenz_ai_limit";
  var LEVEL_NAMES = { conservative: "1 | Conservative", balanced: "2 | Balanced", aggressive: "3 | Aggressive", maximum: "4 | Maximum" };
  var NAMES = { nlp: "NLP", tfidf: "TF-IDF", ai: "AI rewrite" };
  // Names for the AI models; the engine's health check sends the same ones with each model
  var AI_LABELS = { qwen: "Qwen | Groq", gemini_flash: "Gemini Flash | Google", gpt_oss_120b: "GPT-OSS 120B | Groq" };
  var AI_PROVIDERS = { qwen: "groq", gemini_flash: "gemini", gpt_oss_120b: "groq" };
  var AI_STATES = { accepted: ["Shorter", "review_required"], rejected: ["Original kept", "unchanged"],
    failed: ["Couldn't run", "error"], limited: ["Limit reached", "unchanged"], running: ["Still working…", "running"] };
  var OUTCOMES = { review_required: "Needs review", unchanged: "Original kept", error: "Couldn't run", running: "Working…" };
  // The engine's warnings, in plainer words. Anything not listed is shown as the engine wrote it.
  var NOTE_TEXT = {
    "Human review required: mechanical checks cannot prove equivalent meaning.": null,
    "Low lexical similarity does not establish that a sentence is safe to remove.":
      "TF-IDF judges sentences by the words they share with your task, so it can drop something important that's worded differently.",
    "Substantial deletion: more than half the text tokens were removed. Inspect the diff.":
      "More than half the prompt was removed. Read the suggestion carefully before using it."
  };
  var SHORT_PROMPT = "TF-IDF needs at least 3 sentences";
  var NOTHING_TO_CUT = "Every sentence has to stay";
  var BELOW_LEAST = "That's below what must stay";
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  // The engine's own wording for "pick a task"; this page asks for that with the sentence list
  var TASK_PROBLEM = "Choose a main-task sentence";
  // Why Run is off when the box is empty; kept off, but nothing is said (the empty box says it)
  var NO_PROMPT = "no prompt";

  var form = document.querySelector("[data-workbench]");
  if (!form || !window.TokenzApi) return;
  var api = window.TokenzApi;

  function find(name) { return document.querySelector("[data-" + name + "]"); }
  var el = {
    prompt: find("prompt"), composer: find("composer"), promptTokens: find("prompt-tokens"), runWhy: find("run-why"), clear: find("clear"),
    least: find("budget-least"), share: find("budget-share"), shortcut: find("shortcut"),
        nlp: document.querySelector('[data-for="nlp"]'), tfidf: document.querySelector('[data-for="tfidf"]'),
    ai: document.querySelector('[data-for="ai"]'), aiStatus: find("ai-status"), aiLimit: find("ai-limit"),
    aiLimitTitle: find("ai-limit-title"), aiLimitText: find("ai-limit-text"),
    sentences: find("sentences"), budget: find("budget"),
    suggest: find("suggest"), problems: find("problems"),
    phrases: find("phrases"), phrasesSection: find("phrases-section"), run: find("run"), runLabel: find("run-label"), runHelp: find("run-help"),
    result: find("result"), notice: find("engine-notice"), noticeMessage: find("engine-message"),
    retry: find("engine-retry"), history: find("history"), historyList: find("history-list"),
    historyClear: find("history-clear"), historyOpen: find("history-open"), historyClose: find("history-close"),
    historyCount: find("history-count")
  };

  function read(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  var state = {
    text: "", method: "nlp", level: "conservative", phrases: "", encoding: "o200k_base",
    task: null, taskText: "", keep: [], confirmed: false, budget: null, budgetTouched: false,
    aiModels: []  // none ticked at first: the visitor picks which models to ask
  };
  var saved = read(DRAFT_KEY);
  if (saved && typeof saved === "object") {
    Object.keys(state).forEach(function (name) {
      if (typeof saved[name] === typeof state[name] || state[name] === null) state[name] = saved[name];
    });
  }
  // Tokens are always counted with o200k_base (GPT-4o and newer); it isn't a choice on the page
  state.encoding = "o200k_base";
  if (!NAMES[state.method]) state.method = "nlp";
  if (!LEVEL_NAMES[state.level]) state.level = "conservative";
  if (!Array.isArray(state.keep)) state.keep = [];
  if (!Array.isArray(state.aiModels)) state.aiModels = [];
  state.aiModels = state.aiModels.filter(function (key) { return AI_LABELS[key]; });

  // "How much to keep": the bar slider (wake-slider.js), in the site's near-black and grey
  // On a phone the track is short and a finger moves slowly across it, so the wave there is
  // livelier: it rises sooner and higher (up to 90% of the bars' height) over about 8 bars each
  // side, so the curve under the finger is easy to see
  var touchy = window.matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)").matches;
  var budgetSlider = find("budget-slider");
  var slider = window.WakeSlider(budgetSlider, {
    min: 1, max: 100, value: 50, step: 1, bars: 32, barWidth: 6, height: 44, restHeight: 10, gap: 4,
    // (a soft, low wave: about 11 bars each side of the handle, and however fast the drag it rises
    // to at most 45% of the bars' height, so it never curves too much; it settles gently)
    fillColor: "#16171A", trackColor: "#E5E4DF", sensitivity: touchy ? 2.6 : 1.3, reach: touchy ? 8 : 11, skew: 0.45,
    glide: 0.42, smoothing: 150, maxLift: touchy ? 0.9 : 0.45, ariaLabel: "Token budget", disabled: true,
    // More bars on a wider screen: the "least" mark is placed by bar, so it moves with them
    onLayout: function () { render(); },
    onChange: function (value) {
      state.budget = value;
      state.budgetTouched = true;
      save();
      // (the slider stays put under the finger: if anything above it changes height as the budget
      // changes, the page is moved by the same amount, so nothing jumps up or down while dragging)
      var before = budgetSlider.getBoundingClientRect().top;
      render();
      var moved = budgetSlider.getBoundingClientRect().top - before;
      if (moved) window.scrollBy(0, moved);
      autoRun();
    }
  });

  var engineReady = null;  // null until the first check answers
  var aiStatus = null;     // whether the engine has Groq and Gemini set up (from its health check)
  var plan = null;         // the engine's latest look at this prompt's sentences
  var inspectTimer = null;
  var inspectCount = 0;
  var running = false;
  // Goes up each time Clear is pressed, so a run that was going then doesn't bring its result back
  var clears = 0;
  // A run you start shows the logo's loading loop for at least this long: two full loops of its
  // 1.4 s animation (wb-mark in styles.css), so it always stops at the end of a squeeze. Reruns
  // from a settings change don't wait
  var MIN_RUN_MS = 2800;
  function whenShown(started, quiet, then) {
    setTimeout(then, quiet ? 0 : Math.max(0, MIN_RUN_MS - (Date.now() - started)));
  }
  var rerunAfterCheck = false;  // run again once the sentence check for a restored sentence is back
  var autoTimer = null;
  var quietRun = false;         // a rerun from a settings change: update in place, don't scroll
  var runError = "";       // why the last run or check failed, until the form changes
  var shown = null;        // the run whose result is on screen

  function save() {
    runError = "";
    write(DRAFT_KEY, state);
  }

  // Everything a result depends on, so an edited form can mark it out of date
  function signature(method) {
    // The AI rewrite ignores protected phrases, so they don't make its result out of date
    if (method === "ai") return JSON.stringify([method, state.text, state.encoding, state.aiModels.slice().sort()]);
    var parts = [method, state.text, state.phrases, state.encoding];
    if (method === "nlp") parts.push(state.level);
    else parts.push(state.taskText, state.confirmed, state.budget, state.keep.slice().sort());
    return JSON.stringify(parts);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // Engine status

  function setEngine(ready) {
    engineReady = ready;
    el.notice.hidden = ready;
    el.noticeMessage.textContent = "";
    if (ready) {
      scheduleInspect(0);
    } else if (api.hosted) {
      // the online copy: the public engine didn't answer
      el.noticeMessage.append("The Tokenz engine isn't answering right now. It may still be starting up: press Try again in a minute.");
      el.retry.hidden = false;
    } else if (api.fromDisk) {
      var link = make("a", null, "open Compare through it");
      link.href = api.address + "compare.html";
      el.noticeMessage.append("This page was opened from a file, so it can't reach the engine. Start the engine (",
        make("code", null, "./start-web.sh"), " in the backend folder), then ", link, ".");
      el.retry.hidden = true;
    } else {
      el.noticeMessage.append("The engine isn't running. In the backend folder run ",
        make("code", null, "./start-web.sh"), " (on Windows, ", make("code", null, "Start-TokenzWeb.ps1"),
        "), then press Try again.");
      el.retry.hidden = false;
    }
    render();
  }

  var retried = false;
  // Online the engine is on Render's free plan, which sleeps after a quiet spell and takes about a
  // minute to wake, sometimes answering with an error meanwhile: any failed check then just means
  // "still waking", and it keeps checking quietly for up to WAKE_MS before saying it isn't answering
  var WAKE_MS = 180000, checkStarted = 0;
  function engineLost() {
    if (api.hosted) { checkStarted = 0; retried = false; engineReady = null; render(); checkEngine(); }
    else setEngine(false);
  }
  function checkEngine() {
    if (!checkStarted) checkStarted = Date.now();
    // Online, the engine may be asleep: after a few seconds without an answer, say it's waking
    var waking = api.hosted ? setTimeout(function () {
      if (engineReady) return;
      el.notice.hidden = false;
      el.noticeMessage.textContent = "Starting the Tokenz engine. The first visit after a quiet spell can take up to a minute.";
      el.retry.hidden = true;
    }, 3000) : null;
    api.health().finally(function () { clearTimeout(waking); }).then(function (data) {
      aiStatus = data.ai || null;
      el.aiStatus.dataset.key = "";
      setEngine(true);
    }, function () {
      if (api.hosted && Date.now() - checkStarted < WAKE_MS) {
        el.notice.hidden = false;
        el.noticeMessage.textContent = "Starting the Tokenz engine. The first visit after a quiet spell can take up to a minute.";
        el.retry.hidden = true;
        return setTimeout(checkEngine, 4000);
      }
      // One quiet second try before saying the engine isn't running, so a request that failed
      // only for a moment (the engine starting up, the page still arriving) doesn't flash the
      // notice up and away again
      if (!retried) {
        retried = true;
        return setTimeout(checkEngine, 800);
      }
      checkStarted = 0;
      setEngine(false);
    });
  }

  // Whether Groq and Gemini are set up, and how to set them up when they aren't
  function renderAiStatus() {
    var box = el.aiStatus;
    var key = JSON.stringify([engineReady, aiStatus]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.textContent = "";
    if (engineReady === false) return;  // the engine notice above the form covers this
    // While the engine is first being checked, the three models already stand in their places,
    // greyed out and "checking…", so the box is its full size from the first frame (it used to
    // grow when the list arrived, and the page's entrance measured it too early)
    if (engineReady === null) {
      var waiting = make("fieldset", "wb-ai-models");
      waiting.append(make("legend", "wb-label", "AI Models"));
      Object.keys(AI_LABELS).forEach(function (key) {
        var row = make("label", "wb-check wb-ai-model is-off");
        var tick = make("input");
        tick.type = "checkbox";
        tick.disabled = true;
        var text = make("span");
        text.append(make("span", "wb-ai-model-name", AI_LABELS[key]), make("span", "wb-ai-model-id", " checking…"));
        row.append(tick, text);
        waiting.append(row);
      });
      box.append(waiting);
      return;
    }
    if (!aiStatus) {
      box.append(make("p", "wb-help", "This engine is older than the AI rewrite. Restart it (./start-web.sh in the backend folder)."));
      return;
    }
    // One box per model; a model that isn't set up says why and can't be ticked
    var picker = make("fieldset", "wb-ai-models");
    picker.append(make("legend", "wb-label", "AI Models"));
    aiStatus.optimizers.forEach(function (row) {
      var label = make("label", "wb-check wb-ai-model" + (row.available ? "" : " is-off"));
      var box = make("input");
      box.type = "checkbox";
      box.name = "ai-model";
      box.value = row.key;
      box.disabled = !row.available;
      var text = make("span");
      text.append(make("span", "wb-ai-model-name", String(row.label).replace(/ \u00b7 /g, " | ")), make("span", "wb-ai-model-id", " " + row.model));
      if (!row.available) text.append(make("span", "wb-ai-model-id", " | " + row.reason));
      label.append(box, text);
      picker.append(label);
    });
    box.append(picker);
    if (aiStatus.available) return syncAiModels();
    var how = make("p", "wb-help");
    how.append("To set it up, copy ", make("code", null, "backend/optimizer/.env.example"), " to ",
      make("code", null, ".env"), " in the same folder, add ", make("code", null, "GROQ_API_KEY"), " and ",
      make("code", null, "GEMINI_API_KEY"), ", and set both free-plan confirmations to true once billing is off on each account. Then check again.");
    var again = make("button", "wb-secondary", "Check again");
    again.type = "button";
    again.addEventListener("click", function () {
      again.disabled = true;
      again.textContent = "Checking…";
      checkEngine();
    });
    if (api.hosted) {
      // (online the keys are the site owner's to set up, not the visitor's)
      box.append(make("p", "wb-ai-missing", "The AI rewrite isn't available online right now. NLP and TF-IDF still work."));
      return syncAiModels();
    }
    box.append(make("p", "wb-ai-missing", "Not set up on this computer yet."), how, again);
    syncAiModels();
  }

  // Tick the chosen models (the boxes are rebuilt only when the engine's answer changes)
  function syncAiModels() {
    el.aiStatus.querySelectorAll('input[name="ai-model"]').forEach(function (box) {
      box.checked = !box.disabled && state.aiModels.indexOf(box.value) !== -1;
    });
  }

  // The chosen models the engine can run, in the engine's order
  function chosenAiModels() {
    return (aiStatus ? aiStatus.optimizers : []).filter(function (row) {
      return row.available && state.aiModels.indexOf(row.key) !== -1;
    });
  }

  // The AI rewrite's limits. The public engine allows each visitor so many rewrites an hour, and the
  // whole site so many a day; past that it answers 429. It's remembered on this device until it
  // lifts, so the notice is still there after a reload: { kind: "visitor" or "site", most, until }

  var aiLimit = null;
  try { aiLimit = JSON.parse(localStorage.getItem(LIMIT_KEY)); } catch (e) {}

  // The limit in force, or null once it has lifted
  function limitNow() {
    if (aiLimit && !(aiLimit.until > Date.now())) {
      aiLimit = null;
      try { localStorage.removeItem(LIMIT_KEY); } catch (e) {}
    }
    return aiLimit;
  }

  // Reads the engine's message (web_api.py, check_limits): the wait is in its words only, because
  // a browser can't read the Retry-After header from another address
  function reachLimit(message) {
    var site = /for everyone/.test(message);
    var wait = /in (a|\d+) minutes?/.exec(message);
    var most = /(\d+) times/.exec(message);
    // The engine rounds to the nearest minute: half a minute more is never too soon. The site's
    // daily limit comes without a time, so Run comes back on hourly (a refused try costs nothing)
    var mins = site ? 60 : !wait ? 10 : wait[1] === "a" ? 1 : Number(wait[1]);
    aiLimit = { kind: site ? "site" : "visitor", most: most ? Number(most[1]) : null,
      until: Date.now() + mins * 60000 + 30000 };
    try { localStorage.setItem(LIMIT_KEY, JSON.stringify(aiLimit)); } catch (e) {}
  }

  function limitWait(limit) {
    if (limit.kind === "site") return "tomorrow";
    var mins = Math.max(1, Math.floor((limit.until - Date.now()) / 60000));
    return "in " + (mins === 1 ? "a minute" : mins + " minutes");
  }

  // The notice above the models, its minutes counting down while it's open
  var limitTimer = null;
  function renderLimit() {
    var limit = limitNow();
    clearTimeout(limitTimer);
    el.aiLimit.hidden = !limit;
    if (!limit) return;
    limitTimer = setTimeout(render, Math.min(15000, limit.until - Date.now() + 50));
    var title = limit.kind === "site" ? "The AI rewrite has reached today's limit" : "You've reached the AI rewrite limit";
    var text = (limit.kind === "site" ? "Everyone's rewrites for today are used up." :
      limit.most ? "You can use it " + limit.most + " times an hour, and each model you tick counts as one." :
        "You've used all your rewrites for now.") +
      " Try again " + limitWait(limit) + ". NLP and TF-IDF still work.";
    // (only when they change, so a screen reader doesn't repeat them)
    if (el.aiLimitTitle.textContent !== title) el.aiLimitTitle.textContent = title;
    if (el.aiLimitText.textContent !== text) el.aiLimitText.textContent = text;
  }

  find("ai-limit-nlp").addEventListener("click", function () { switchMethod("nlp"); });

  // Sentence preflight for TF-IDF (it also counts the prompt's tokens)

  // The sentence most likely to be the main task: of those the engine reads as a request or
  // instruction, the longest (the main ask, rather than a short role like "Act as a tutor."), or
  // else the last question, or else the last sentence
  function likelyTask(sentences) {
    if (!sentences.length) return null;
    var best = null;
    for (var i = 0; i < sentences.length; i++) {
      if ((sentences[i].mandatory_reasons || []).indexOf("Request or instruction") === -1) continue;
      if (best === null || sentences[i].text.length > sentences[best].text.length) best = i;
    }
    if (best !== null) return best;
    for (var j = sentences.length - 1; j >= 0; j--) {
      if (/\?\s*$/.test(sentences[j].text)) return j;
    }
    return sentences.length - 1;
  }

  function scheduleInspect(delay) {
    clearTimeout(inspectTimer);
    inspectTimer = setTimeout(inspect, delay);
  }

  function inspect() {
    if (!engineReady) return;
    if (!state.text.trim()) {
      plan = null;
      return render();
    }
    var count = ++inspectCount;
    api.inspect({
      text: state.text, main_question: state.taskText, locked_sentences: state.keep,
      locked_spans: state.phrases.split("\n"), encoding: state.encoding
    }).then(function (reply) {
      if (count !== inspectCount) return;  // a newer check is on its way
      plan = reply;
      // No main task chosen yet: pick the likeliest one, so Run works straight away, and check
      // again with it (clicking another sentence still changes it)
      var guess = state.task === null ? likelyTask(reply.sentences || []) : null;
      if (guess !== null) {
        state.task = guess;
        state.taskText = reply.sentences[guess].text;
        state.keep = state.keep.filter(function (index) { return index !== guess; });
        render();
        return inspect();
      }
      if (!state.budgetTouched) state.budget = reply.suggested_budget;
      state.budget = clampBudget(state.budget);
      var restoring = rerunAfterCheck;
      rerunAfterCheck = false;
      if (restoring) {
        // Make room for the sentence that was just brought back
        var least = reply.minimum_required_tokens;
        if (least != null && state.budget < least) state.budget = least;
      }
      write(DRAFT_KEY, state);
      render();
      if (restoring && !blocker()) {
        quietRun = true;
        form.requestSubmit();
      } else {
        autoRun();
      }
    }, function (error) {
      if (count !== inspectCount) return;
      if (error.offline) return engineLost();
      runError = error.message;
      render();
    });
  }

  // Drawing the form

  function renderSentences() {
    var rows = plan ? plan.sentences : [];
    var empty = rows.length ? "" : state.text.trim() ? "Reading your sentences…" : "";
    // Nothing to list before there's a prompt, so the list, its lines and its heading stay out of the way
    el.sentences.hidden = !rows.length && !empty;
    document.getElementById("wb-sentences-label").hidden = el.sentences.hidden;
    var key = JSON.stringify([rows.map(function (row) { return row.text; }), empty]);
    if (el.sentences.dataset.key !== key) {
      el.sentences.dataset.key = key;
      el.sentences.textContent = "";
      if (empty) el.sentences.append(make("li", "wb-sentence-empty", empty));
      rows.forEach(function (row) {
        var item = make("li", "wb-sentence");
        var task = make("label", "wb-sentence-task");
        var radio = make("input");
        radio.type = "radio";
        radio.name = "task";
        radio.value = row.index;
        task.append(radio, make("span", "wb-sentence-text", row.text));
        var keep = make("label", "wb-sentence-keep");
        var box = make("input");
        box.type = "checkbox";
        box.value = row.index;
        keep.append(box, make("span", null, "Keep"));
        item.append(task, keep, make("p", "wb-sentence-why"));
        el.sentences.append(item);
      });
    }
    rows.forEach(function (row, index) {
      var item = el.sentences.children[index];
      var isTask = state.task === index;
      var box = item.querySelector('input[type="checkbox"]');
      item.querySelector('input[type="radio"]').checked = isTask;
      box.checked = isTask || state.keep.indexOf(index) !== -1;
      box.disabled = isTask;
      item.classList.toggle("is-task", isTask);
      // Sentences the engine keeps whatever the budget, and why
      var words = row.mandatory_reasons.filter(function (reason) {
        return reason.indexOf("Protected requirement: ") === 0;
      }).map(function (reason) { return "“" + reason.slice(23) + "”"; });
      var why = [];
      if (row.mandatory_reasons.indexOf("Request or instruction") !== -1) why.push("it asks for something");
      if (row.mandatory_reasons.indexOf("Text the task works on") !== -1) why.push("it's the text your task works on");
      if (words.length) why.push("contains " + words.join(", "));
      item.querySelector(".wb-sentence-why").textContent = why.length && !isTask ? "Always kept: " + why.join(" | ") : "";
    });
  }

  function tfidfIssues() {
    var issues = plan ? plan.problems.filter(function (problem) {
      return problem.indexOf(TASK_PROBLEM) !== 0;
    }) : [];
    var minimum = plan && plan.minimum_required_tokens;
    if (minimum != null && minimum >= plan.original_tokens) {
      issues.push(NOTHING_TO_CUT + " in this prompt: " + mustStay() + ". To cut something, untick Keep or choose a different main task, or tidy the wording with NLP.");
    }
    if (minimum != null && state.budget < minimum) {
      issues.push(BELOW_LEAST + ": " + mustStay() + " add up to " + minimum + " tokens, so a budget of " + state.budget + " can't be met.");
    }
    return issues;
  }

  // What TF-IDF has to keep, counted from the engine's reasons: "2 sentences you ticked Keep on,
  // your main task and 1 sentence with a protected word (“12”)"
  function mustStay() {
    var ticked = 0, task = false, asks = 0, material = false, guarded = 0, words = [];
    plan.sentences.forEach(function (row) {
      var reasons = row.mandatory_reasons;
      if (reasons.indexOf("Confirmed main task") !== -1) task = true;
      else if (reasons.indexOf("User-locked sentence") !== -1) ticked++;
      else if (reasons.indexOf("Request or instruction") !== -1) asks++;
      else if (reasons.indexOf("Text the task works on") !== -1) material = true;
      else if (reasons.length) {
        guarded++;
        reasons.forEach(function (reason) {
          var word = "“" + reason.slice(23) + "”";
          if (reason.indexOf("Protected requirement: ") === 0 && words.indexOf(word) === -1 && words.length < 4) words.push(word);
        });
      }
    });
    var parts = [];
    if (ticked) parts.push(ticked + (ticked === 1 ? " sentence" : " sentences") + " you ticked Keep on");
    if (task) parts.push("your main task");
    if (asks) parts.push(asks + (asks === 1 ? " instruction" : " instructions"));
    if (material) parts.push("the text your task works on");
    if (guarded) parts.push(guarded + (guarded === 1 ? " sentence" : " sentences") + " with protected words" +
      (words.length ? " (" + words.join(", ") + ")" : ""));
    if (parts.length > 1) parts[parts.length - 1] = "and " + parts[parts.length - 1];
    return parts.join(parts.length > 2 ? ", " : " ") || "the sentences that must stay";
  }

  function untickAll() {
    state.keep = [];
    save();
    render();
    scheduleInspect(0);
  }

  // The fix buttons in the messages under the budget, handled in one place
  el.problems.addEventListener("click", function (event) {
    var button = event.target.closest("[data-fix]");
    if (!button) return;
    var fix = button.dataset.fix;
    if (fix === "nlp") return switchMethod("nlp");
    if (fix === "untick") return untickAll();
    if (fix === "least" && plan && plan.minimum_required_tokens != null) {
      state.budget = plan.minimum_required_tokens;
      state.budgetTouched = true;
      save();
      render();
      autoRun();
    }
  });

  // Keep the budget between 1 and the whole prompt (more than the prompt means nothing)
  function clampBudget(value) {
    if (value == null || isNaN(value)) return value;
    var most = plan ? Math.max(plan.original_tokens, 1) : 6000;
    return Math.min(Math.max(Math.round(value), 1), most);
  }

  function validBudget() {
    return Number.isInteger(state.budget) && state.budget >= 1 && state.budget <= 6000;
  }

  // Why the Run button can't be pressed yet, or "" when it can
  function blocker() {
    if (engineReady === null) return "Checking the engine…";
    if (!engineReady) return "Start the engine to run this.";
    if (!state.text.trim()) return NO_PROMPT;
    if (state.method === "nlp") return "";
    if (state.method === "ai") {
      if (!aiStatus || !aiStatus.available) return "Set up Groq and Gemini first (above).";
      if (limitNow()) return "AI rewrite limit reached. Try again " + limitWait(aiLimit) + ".";
      return chosenAiModels().length ? "" : "Tick at least one model.";
    }
    if (!plan) return "Reading your sentences…";
    if (state.task === null) return "Click the sentence with your main task.";
    if (!validBudget()) return "Set how many tokens to keep.";
    var blocking = tfidfIssues().filter(function (issue) { return issue.indexOf(NOTHING_TO_CUT) !== 0; });
    if (blocking.length || plan.minimum_required_tokens == null) return "Fix the points above first.";
    return "";
  }

  function render() {
    var isNlp = state.method === "nlp";
    var isTfidf = state.method === "tfidf";
    if (el.prompt.value !== state.text) el.prompt.value = state.text;
    if (el.phrases.value !== state.phrases) el.phrases.value = state.phrases;
    form.elements.method.value = state.method;
    form.elements.level.value = state.level;
    el.nlp.hidden = !isNlp;
    el.tfidf.hidden = !isTfidf;
    el.ai.hidden = state.method !== "ai";
    el.phrasesSection.hidden = state.method === "ai";
    if (state.method === "ai") {
      renderLimit();
      renderAiStatus();
      syncAiModels();
    }
    el.promptTokens.textContent = plan ? plan.original_tokens + " tokens" : "";

    if (isTfidf) {
      renderSentences();
      if (document.activeElement !== el.budget) el.budget.value = state.budget == null ? "" : state.budget;
      var minimum = plan && plan.minimum_required_tokens;
      var nothingToCut = minimum != null && plan && minimum >= plan.original_tokens;
      // The slider always runs from 1 to the whole prompt, so it can always be moved; a mark
      // under it shows the least that can work
      if (plan) {
        var high = Math.max(plan.original_tokens, 1);
        el.budget.max = String(high);
        var showLeast = minimum != null && !nothingToCut;
        slider.set({ min: 1, max: high, value: state.budget == null ? high : state.budget,
          floor: showLeast ? minimum : null, disabled: false });
        el.least.hidden = !showLeast;
        if (showLeast) {
          el.least.style.setProperty("--at", slider.positionOf(minimum));
          el.least.textContent = "least " + minimum;
        }
        var share = state.budget ? Math.round(100 * state.budget / plan.original_tokens) : null;
        el.share.textContent = share == null ? "" : state.budget + " of " + plan.original_tokens + " tokens | keeps about " + share + "%";
      } else if (!state.text.trim()) {
        // No prompt (after Clear, or before one is typed): the bars sit empty, at 0
        slider.set({ min: 0, max: 1, value: 0, disabled: true, floor: null });
        el.least.hidden = true;
        el.share.textContent = "";
      } else {
        slider.set({ disabled: true, floor: null });
        el.least.hidden = true;
        el.share.textContent = "";
      }
      el.suggest.disabled = !plan || state.budget === plan.suggested_budget;
      // Rebuilt only when the messages change: a redraw between pressing and releasing a fix
      // button (the budget box losing focus causes one) would otherwise swallow the click
      var issues = tfidfIssues();
      var issueKey = JSON.stringify([issues, state.keep.length, nothingToCut, minimum]);
      if (el.problems.dataset.key !== issueKey) {
        el.problems.dataset.key = issueKey;
        el.problems.textContent = "";
        issues.forEach(function (issue) {
          var item = make("li", null, issue);
          var fixes = [];
          if (issue.indexOf(SHORT_PROMPT) === 0) {
            fixes.push(["Use NLP instead", "nlp"]);
          } else if (issue.indexOf(NOTHING_TO_CUT) === 0) {
            if (state.keep.length) fixes.push(["Untick all Keep", "untick"]);
            fixes.push(["Use NLP instead", "nlp"]);
          } else if (issue.indexOf(BELOW_LEAST) === 0) {
            if (state.keep.length) fixes.push(["Untick all Keep", "untick"]);
            if (!nothingToCut) fixes.push(["Use " + minimum + " tokens", "least"]);
          }
          fixes.forEach(function (fix) {
            var button = make("button", "wb-link", fix[0]);
            button.type = "button";
            button.dataset.fix = fix[1];
            item.append(" ", button);
          });
          el.problems.append(item);
        });
      }
    }

    var reason = blocker();
    // (while it runs, its three dots count up and down beside it: .wb-send-dots in styles.css)
    el.runLabel.textContent = running ? "Running" : "Run " + NAMES[state.method];
    el.run.disabled = running || reason !== "";
    el.run.classList.toggle("is-running", running);
    el.composer.classList.toggle("is-running", running);
    // (nothing while the engine is first being checked: that takes a moment, and a line shown
    // only for it made the box jump taller and back as the page opened)
    el.runHelp.textContent = running ? (state.method === "ai" ? "Groq's models usually answer in seconds; Gemini can take up to 30." : "") :
      (reason === NO_PROMPT || engineReady === null ? "" : reason) || runError;
    // (beside Run, briefly; the notes themselves are further down)
    var quiet = !reason || reason === NO_PROMPT || reason === "Checking the engine…" || running;
    var firstIssue = reason === "Fix the points above first." ? tfidfIssues().filter(function (issue) { return issue.indexOf(NOTHING_TO_CUT) !== 0; })[0] : null;
    // (short: the full reason, with its fix buttons, is in the notes under the slider)
    var least = plan && plan.minimum_required_tokens;
    el.runWhy.textContent = quiet ? "" : !firstIssue ? reason :
      firstIssue.indexOf(BELOW_LEAST) === 0 ? "Budget too low: at least " + least + " tokens must stay." :
      firstIssue.split(/(?<=\.)\s/)[0];
    el.clear.hidden = !state.text;
    el.shortcut.textContent = reason || running ? "" : (MAC ? "⌘" : "Ctrl") + " + Enter also runs it";
    renderHistory();

    if (shown && shown.method !== state.method) {
      hideResult();
    } else if (shown) {
      var stale = shown.signature !== signature(shown.method);
      el.result.classList.toggle("is-stale", stale);
      el.result.querySelector(".wb-stale-note").hidden = !stale;
    }
  }

  // Once a result is on screen, changing a setting (budget, Keep, strength, protected phrases)
  // runs the method again by itself, so the result follows the slider. Editing the prompt
  // doesn't: that only marks the result out of date.
  function autoRun() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      // Never for the AI rewrite: each run sends the prompt away and uses the free plans' limits
      if (!shown || shown.method !== state.method || state.method === "ai" || running || blocker()) return;
      if (shown.signature === signature(state.method)) return;
      quietRun = true;
      form.requestSubmit();
    }, 450);
  }

  // Changes from the form

  function resetForNewText() {
    state.task = null;
    state.taskText = "";
    state.keep = [];
    state.confirmed = false;
    state.budgetTouched = false;
    plan = null;
  }

  el.prompt.addEventListener("input", function () {
    state.text = el.prompt.value;
    resetForNewText();
    save();
    render();
    scheduleInspect(350);
  });

  // Clear empties the box and takes the results away with it: the one here and the ones the
  // Results page shows
  el.clear.addEventListener("click", function () {
    clears++;
    hideResult();
    try { sessionStorage.removeItem(RUNS_KEY); } catch (e) {}
    state.text = "";
    state.budget = null;
    resetForNewText();
    save();
    render();
    el.prompt.focus();
  });

  // ---- History: every finished run this visit, newest first ----

  // The parts of the form a result depends on, so opening it from History brings them all back
  function snapshot() {
    return { text: state.text, method: state.method, level: state.level, phrases: state.phrases,
      task: state.task, taskText: state.taskText, keep: state.keep.slice(), confirmed: state.confirmed,
      budget: state.budget, aiModels: state.aiModels.slice() };
  }

  // A finished run: Results' latest for its method, and the top of History (the same run again
  // moves up rather than showing twice)
  function keep(run, form0) {
    run.at = Date.now();
    var runs = read(RUNS_KEY) || {};
    runs[run.method] = run;
    write(RUNS_KEY, runs);
    var list = (read(HISTORY_KEY) || []).filter(function (item) { return item.run.signature !== run.signature; });
    list.unshift({ at: run.at, form: form0, run: run });
    write(HISTORY_KEY, list.slice(0, HISTORY_MAX));
    renderHistory();
  }

  function ago(at) {
    var mins = Math.floor((Date.now() - at) / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return mins + " min ago";
    var d = new Date(at);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function renderHistory() {
    var list = read(HISTORY_KEY) || [];
    // Rebuilt only when the list or the run on screen changes (render() calls this often)
    var key = JSON.stringify([list.map(function (item) { return item.at; }), shown && shown.signature,
      list.length && ago(list[0].at)]);
    if (el.historyList.dataset.key === key) return;
    el.historyList.dataset.key = key;
    el.historyList.textContent = "";
    el.historyClear.hidden = !list.length;
    el.historyCount.hidden = !list.length;
    el.historyCount.textContent = list.length;
    if (!list.length) el.historyList.append(make("li", "wb-history-empty", "No runs yet."));
    list.forEach(function (item, index) {
      var r = item.run.result;
      var row = make("li");
      var open = make("button", "wb-history-item");
      open.type = "button";
      if (shown && shown.signature === item.run.signature) {
        open.classList.add("is-current");
        open.setAttribute("aria-current", "true");
      }
      var top = make("span", "wb-history-top");
      top.append(make("span", "wb-history-method", NAMES[item.run.method]), make("span", "wb-history-time", ago(item.at)));
      var saved = make("span", "wb-history-saved");
      saved.append(make("span", "wb-history-num", r.status === "error" ? "—" : (r.reduction_percent || 0).toFixed(1) + "%"),
        make("span", "wb-history-sub", r.status === "error" ? OUTCOMES.error :
          r.original_target_tokens + " → " + r.candidate_target_tokens + " tokens"));
      open.append(top, make("span", "wb-history-text", item.form.text), saved);
      open.addEventListener("click", function () { openHistory(item); });
      // Its place in the list, for the stagger as the panel slides in and out
      row.style.setProperty("--i", index);
      row.append(open);
      el.historyList.append(row);
    });
  }

  // The panel: slides in from the right as a window over the page; slides back out to close
  el.historyOpen.addEventListener("click", function (event) {
    renderHistory();
    el.history.classList.remove("is-closing");
    el.history.showModal();
    // Opened with a tap or a click, the panel itself takes the focus, not its first button, so
    // "Clear history" isn't drawn with the keyboard's outline; opened from the keyboard (detail 0)
    // the browser's own choice stays, so Tab and Enter work as usual
    if (event.detail > 0) {
      el.history.tabIndex = -1;
      el.history.focus({ preventScroll: true });
    }
  });

  // (0.9s: as long as the panel takes to slide out, wb-menu-out in styles.css)
  function closeHistory() {
    if (!el.history.open || el.history.classList.contains("is-closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return el.history.close();
    el.history.classList.add("is-closing");
    setTimeout(function () {
      el.history.classList.remove("is-closing");
      el.history.close();
    }, 900);
  }

  el.historyClose.addEventListener("click", closeHistory);
  // Esc slides it out too, rather than snapping shut
  el.history.addEventListener("cancel", function (event) {
    event.preventDefault();
    closeHistory();
  });
  // A click outside the panel (on the dimmed page around it) closes it
  el.history.addEventListener("click", function (event) {
    if (event.target !== el.history) return;
    var box = el.history.getBoundingClientRect();
    var inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) closeHistory();
  });

  // Back to a past run: its prompt and settings in the form, its result under it, and on Results
  function openHistory(item) {
    if (running) return;
    closeHistory();
    Object.keys(item.form).forEach(function (name) { state[name] = item.form[name]; });
    state.budgetTouched = true;
    plan = null;
    var runs = read(RUNS_KEY) || {};
    item.run.at = Date.now();
    runs[item.run.method] = item.run;
    write(RUNS_KEY, runs);
    save();
    showResult(item.run);
    if (state.method === "tfidf") scheduleInspect(0);
    renderHistory();
    var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.result.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }

  // Runs from before History existed (this visit) start it off, newest first
  (function seedHistory() {
    if (read(HISTORY_KEY)) return;
    var runs = read(RUNS_KEY) || {};
    var list = Object.keys(runs).filter(function (method) { return runs[method] && runs[method].result; })
      .map(function (method) {
        var run = runs[method];
        return { at: run.at || Date.now(), run: run,
          form: { text: run.result.original_text, method: method, level: run.nlp_mode || state.level, phrases: "",
            task: null, taskText: "", keep: [], confirmed: false, budget: null, aiModels: state.aiModels.slice() } };
      })
      .sort(function (a, b) { return b.at - a.at; });
    if (list.length) write(HISTORY_KEY, list);
  })();

  el.historyClear.addEventListener("click", function () {
    try { sessionStorage.removeItem(HISTORY_KEY); } catch (e) {}
    renderHistory();
  });

  function switchMethod(method) {
    state.method = method;
    var run = (read(RUNS_KEY) || {})[method];
    if (run && run.signature === signature(method)) showResult(run);
    if (method === "tfidf" && !plan) scheduleInspect(0);
    save();
    render();
    blinkSwitch(method);
  }

  // ---- Switching method: what changes blinks in, the same blink as the cookie banner's
  // (intro-blink in styles.css). The chosen tab blinks, then each part that's showing below the
  // prompt box, then the words inside it in reading order ----
  var BLINK_TIME = 120;   // ms, one blink
  var blinkClear = null;

  function blinkSwitch(method) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var tab = form.querySelector('input[name="method"][value="' + method + '"] + span');
    var parts = [el[method], el.phrasesSection, el.result].filter(function (part) { return part && !part.hidden; });
    var pieces = tab ? [tab] : [];
    parts.forEach(function (part) { pieces = pieces.concat([part], words(part)); });
    // About half a second in all, however many words there are
    var step = Math.min(10, 450 / pieces.length);
    pieces.forEach(function (piece) { piece.classList.remove("intro-blink"); });
    void form.offsetWidth;   // let the browser see the class gone, so each blink starts again
    pieces.forEach(function (piece, i) {
      piece.style.animationDelay = (i === 0 ? 0 : 60 + i * step) + "ms";
      piece.classList.add("intro-blink");
    });
    // Once it's played, the class comes off again, so nothing re-blinks later when it's shown
    clearTimeout(blinkClear);
    blinkClear = setTimeout(function () {
      pieces.forEach(function (piece) {
        piece.classList.remove("intro-blink");
        piece.style.animationDelay = "";
      });
    }, 60 + pieces.length * step + BLINK_TIME + 50);
  }

  // Each word in an element, in its own span (made once, then reused). Text the user typed and
  // the inside of form fields are left alone
  function words(root) {
    var found = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var parent = node.parentNode;
      if (!node.nodeValue.trim() || parent.closest("textarea, select, option")) return;
      if (parent.classList.contains("blink-word")) return found.push(parent);
      var fragment = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (!part.trim()) return fragment.append(part);
        var span = make("span", "blink-word", part);
        fragment.append(span);
        found.push(span);
      });
      parent.replaceChild(fragment, node);
    });
    return found;
  }

  form.addEventListener("change", function (event) {
    var target = event.target;
    if (target.name === "method") {
      return switchMethod(target.value);
    } else if (target.name === "level") {
      state.level = target.value;
      autoRun();
    } else if (target.name === "task") {
      // Clicking the sentence is the user's own choice of task, which counts as confirming it
      state.task = Number(target.value);
      state.taskText = plan.sentences[state.task].text;
      state.keep = state.keep.filter(function (index) { return index !== state.task; });
      state.confirmed = true;
      scheduleInspect(0);
    } else if (target.name === "ai-model") {
      state.aiModels = state.aiModels.filter(function (key) { return key !== target.value; });
      if (target.checked) state.aiModels.push(target.value);
    } else if (target.type === "checkbox" && target.closest(".wb-sentence")) {
      var index = Number(target.value);
      state.keep = state.keep.filter(function (kept) { return kept !== index; });
      if (target.checked) state.keep.push(index);
      scheduleInspect(0);
    } else {
      return;
    }
    save();
    render();
  });

  el.phrases.addEventListener("input", function () {
    state.phrases = el.phrases.value;
    save();
    render();
    scheduleInspect(350);
  });

  el.budget.addEventListener("input", function () {
    state.budget = el.budget.value === "" ? null : clampBudget(Number(el.budget.value));
    state.budgetTouched = true;
    save();
    render();
    autoRun();
  });

  // Show the capped number once the box is left (typing 100 into a 68-token prompt shows 68)
  el.budget.addEventListener("blur", render);

  // Cmd/Ctrl + Enter runs the method from anywhere in the form
  form.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (!running && !blocker()) form.requestSubmit();
    }
  });

  el.suggest.addEventListener("click", function () {
    if (!plan) return;
    state.budget = plan.suggested_budget;
    state.budgetTouched = true;
    save();
    render();
    autoRun();
  });

  el.retry.addEventListener("click", function () { checkStarted = 0; retried = false; checkEngine(); });

  // Running a method

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (running || blocker()) return;
    var method = state.method;
    var body = {
      method: method, text: state.text, locked_spans: state.phrases.split("\n"), encoding: state.encoding
    };
    if (method === "nlp") {
      body.nlp_mode = state.level;
    } else {
      body.main_question = state.taskText;
      body.token_budget = state.budget;
      body.locked_sentences = state.keep;
    }
    var sig = signature(method);
    var text = state.text;
    var started = Date.now();
    var clearsAtStart = clears;
    var form0 = snapshot();
    running = true;
    runError = "";
    render();
    if (method === "ai") return runAi(text, state.encoding, sig, started, clearsAtStart, form0);
    var quiet = quietRun;
    api.compress(body).then(function (reply) {
      return { method: method, result: reply.result, nlp_mode: reply.nlp_mode, encoding: reply.encoding, signature: sig };
    }).then(function (run) {
      // Cleared while it ran: it's dropped, here and on Results
      if (clears !== clearsAtStart) {
        running = false;
        quietRun = false;
        return render();
      }
      keep(run, form0);
      whenShown(started, quiet, function () {
        running = false;
        quietRun = false;
        // Cleared during the loading wait
        if (clears !== clearsAtStart) return render();
        showResult(run);
        if (!quiet) {
          var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.result.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
        }
      });
    }, function (error) {
      running = false;
      quietRun = false;
      if (error.offline) return engineLost();
      runError = error.message;
      render();
    });
  });

  // The AI rewrite asks each model on its own, so a quick model's rewrite shows at once and a slow
  // one fills in when it lands. The run is kept for Results once they've all answered. On this
  // computer they're asked together. The public engine runs one rewrite at a time and turns the rest
  // away (still counting them), so online they're asked one after another, Google's slower one last.
  function runAi(text, encoding, sig, started, clearsAtStart, form0) {
    var rows = chosenAiModels();
    var answers = {};
    var meta = { original_tokens: null, note: "" };
    var left = rows.length, offline = 0, limited = 0, scrolled = false, latest = null;
    function draw() {
      var reply = { encoding: encoding, note: meta.note, original_tokens: meta.original_tokens,
        candidates: rows.map(function (row) {
          return answers[row.key] || { key: row.key, provider: AI_PROVIDERS[row.key], model: row.model, status: "running", checks: [] };
        }) };
      var run = aiRun(reply, text, (Date.now() - started) / 1000, sig);
      var done = !left;
      // Cleared while it ran: it's dropped, here and on Results
      if (clears !== clearsAtStart) {
        if (done) running = false;
        return render();
      }
      if (done) keep(run, form0);
      // Shown once the logo has had its loading time; always the newest answers by then
      latest = run;
      whenShown(started, false, function () {
        if (latest !== run) return;
        if (done) running = false;
        // Cleared during the loading wait (Clear has already emptied Results)
        if (clears !== clearsAtStart) return render();
        showResult(run);
        if (!scrolled) {
          var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.result.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
          scrolled = true;
        }
      });
    }
    function ask(row) {
      return api.optimize({ text: text, encoding: encoding, models: [row.key] }).then(function (reply) {
        answers[row.key] = reply.candidates[0];
        meta.original_tokens = reply.original_tokens;
        meta.note = reply.note;
      }, function (error) {
        if (error.offline) offline++;
        if (error.status === 429) {
          limited++;
          reachLimit(error.message);
        }
        answers[row.key] = { key: row.key, provider: AI_PROVIDERS[row.key], model: row.model,
          status: error.status === 429 ? "limited" : "failed", checks: [], error: error.message };
      }).then(function () {
        left--;
        if (offline === rows.length) {
          running = false;
          return setEngine(false);
        }
        // No model was asked: there's no result to show or keep, only the notice about the limit
        if (limited === rows.length) {
          return whenShown(started, false, function () {
            running = false;
            render();
            if (state.method !== "ai") return;
            var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            el.aiLimit.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest" });
          });
        }
        // Wait for a token count before the first drawing, unless nothing more is coming
        if (meta.original_tokens != null || !left) draw();
      });
    }
    if (!api.hosted) return rows.forEach(ask);
    var queue = rows.filter(function (row) { return AI_PROVIDERS[row.key] !== "gemini"; })
      .concat(rows.filter(function (row) { return AI_PROVIDERS[row.key] === "gemini"; }));
    (function next() {
      if (!queue.length) return;
      // Cleared while it ran: the models not asked yet aren't asked
      if (clears !== clearsAtStart) {
        running = false;
        return render();
      }
      ask(queue.shift()).then(next);
    })();
  }

  function aiLabel(candidate) {
    return AI_LABELS[candidate.key] || candidate.model || candidate.provider;
  }

  // The AI rewrite's reply as a run like the others: the shortest accepted rewrite is its result,
  // so Results can chart it next to NLP and TF-IDF. Both models' rewrites are kept for this page.
  function aiRun(reply, text, seconds, sig) {
    var best = null;
    reply.candidates.forEach(function (candidate) {
      if (candidate.status === "accepted" && (!best || candidate.optimized_tokens < best.optimized_tokens)) best = candidate;
    });
    var anyRejected = reply.candidates.some(function (candidate) { return candidate.status === "rejected"; });
    var anyRunning = reply.candidates.some(function (candidate) { return candidate.status === "running"; });
    return {
      method: "ai", encoding: reply.encoding, signature: sig, candidates: reply.candidates, note: reply.note,
      result: {
        original_text: text, candidate_text: best ? best.optimized_prompt : text,
        original_target_tokens: reply.original_tokens,
        candidate_target_tokens: best ? best.optimized_tokens : reply.original_tokens,
        tokens_saved: best ? best.tokens_saved : 0, reduction_percent: best ? best.reduction_percent : 0,
        still_running: reply.candidates.filter(function (candidate) { return candidate.status === "running"; })
          .map(aiLabel),
        status: best ? "review_required" : anyRunning ? "running" : anyRejected ? "unchanged" : "error",
        elapsed_seconds: seconds, warnings: [], changes: [], protected_constraints: [],
        chosen: best ? aiLabel(best) : null
      }
    };
  }

  // Showing a result

  function hideResult() {
    shown = null;
    el.result.hidden = true;
    el.result.textContent = "";
  }

  // Word-level changes between the original and the suggestion, for highlighting. Words are
  // compared without their spacing. Very long prompts skip it (the table would be too large).
  function wordChanges(before, after) {
    var a = before.match(/\s*\S+\s*/g) || [];
    var b = after.match(/\s*\S+\s*/g) || [];
    if (a.length * b.length > 4000000) return null;
    var key = function (word) { return word.trim(); };
    var rows = [];
    for (var i = a.length; i >= 0; i--) {
      rows[i] = new Int32Array(b.length + 1);
      for (var j = b.length - 1; i < a.length && j >= 0; j--) {
        rows[i][j] = key(a[i]) === key(b[j]) ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
      }
    }
    var left = [], right = [];
    i = 0; j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && key(a[i]) === key(b[j])) {
        left.push(["same", a[i++]]);
        right.push(["same", b[j++]]);
      } else if (j >= b.length || (i < a.length && rows[i + 1][j] >= rows[i][j + 1])) {
        left.push(["del", a[i++]]);
      } else {
        right.push(["ins", b[j++]]);
      }
    }
    return { left: left, right: right };
  }

  // Joins neighbouring words of the same kind into one marked span. The spaces around a
  // change stay outside its mark, so the shading only covers the words themselves.
  function marked(parts) {
    var groups = [];
    parts.forEach(function (part) {
      var last = groups[groups.length - 1];
      if (last && last.kind === part[0]) last.text += part[1];
      else groups.push({ kind: part[0], text: part[1] });
    });
    var box = make("div", "wb-text");
    groups.forEach(function (group) {
      if (group.kind === "same") return box.append(group.text);
      var pieces = group.text.match(/^(\s*)([\s\S]*?)(\s*)$/);
      box.append(pieces[1], make(group.kind, "wb-" + group.kind, pieces[2]), pieces[3]);
    });
    return box;
  }

  // The texts as a chat, in a dark panel: your prompt in a light bubble on the right, the shorter
  // version in a violet bubble on the left, each with its name and token count under it
  function bubble(kind, title, box, count) {
    var figure = make("figure", "wb-bubble " + kind);
    box.classList.add("wb-bubble-text");
    figure.append(box, make("figcaption", "wb-bubble-meta", title + (count == null ? "" : " | " + count + " tokens")));
    return figure;
  }

  function chat() {
    var panel = make("div", "wb-card wb-chat");
    Array.prototype.forEach.call(arguments, function (part) { panel.append(part); });
    return panel;
  }

  function stat(list, label, value) {
    var item = make("div", "wb-stat");
    item.append(make("dt", null, label), make("dd", null, value));
    list.append(item);
  }

  // The engine's reasons for keeping a sentence, in plain words
  function reasonText(reasons) {
    var words = [], parts = [];
    reasons.forEach(function (reason) {
      if (reason === "Confirmed main task") parts.push("Your main task");
      else if (reason === "User-locked sentence") parts.push("You ticked Keep");
      else if (reason === "Request or instruction") parts.push("It asks for something");
      else if (reason === "Text the task works on") parts.push("The text your task works on");
      else if (reason.indexOf("Protected requirement: ") === 0) words.push("“" + reason.slice(23) + "”");
      else parts.push(reason);
    });
    if (words.length) parts.push("Contains " + words.join(", "));
    return parts.join(" | ");
  }

  // Tick Keep on a removed sentence and run again, without scrolling back up
  function restoreSentence(index) {
    if (state.keep.indexOf(index) === -1) state.keep.push(index);
    save();
    rerunAfterCheck = true;
    render();
    scheduleInspect(0);
  }

  function sentenceTable(rows) {
    var table = make("table", "wb-table");
    var thead = make("thead");
    var head = make("tr");
    ["Sentence", "Kept", "Match with task", "Why it was kept"].forEach(function (title) {
      head.append(make("th", null, title));
    });
    thead.append(head);
    var tbody = make("tbody");
    rows.forEach(function (row) {
      var tr = make("tr", row.selected ? null : "is-removed");
      var kept = make("td", null, row.selected ? "Yes" : "No");
      if (!row.selected) {
        var restore = make("button", "wb-link wb-restore", "Keep it");
        restore.type = "button";
        restore.addEventListener("click", function () {
          restore.disabled = true;
          restore.textContent = "Running…";
          restoreSentence(row.index);
        });
        kept.append(" | ", restore);
      }
      tr.append(make("td", null, row.text), kept,
        make("td", "wb-num", row.score == null ? "—" : Math.round(row.score * 100) + "%"),
        make("td", null, reasonText(row.mandatory_reasons)));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    var wrap = make("div", "wb-table-wrap");
    wrap.append(table);
    return wrap;
  }

  // The AI rewrite: the best of the two at the top, then each model's own rewrite
  function showAiResult(run) {
    var r = run.result;
    shown = run;
    el.result.textContent = "";
    el.result.classList.remove("is-stale");
    el.result.hidden = false;

    var head = make("header", "wb-result-head");
    head.append(make("h2", null, "AI rewrite result"),
      make("span", "wb-pill is-" + r.status, OUTCOMES[r.status] || r.status));
    var stale = make("p", "wb-stale-note", "You changed the prompt or settings. Run again to refresh this result.");
    stale.hidden = true;
    el.result.append(head, stale);

    var summary = make("div", "wb-summary");
    var hero = make("div", "wb-hero");
    var waiting = r.still_running || [];
    var single = run.candidates.length === 1;
    hero.append(make("span", "wb-hero-num", r.reduction_percent.toFixed(1) + "%"),
      make("span", "wb-hero-label", waiting.length ? "fewer tokens so far" : single ? "fewer tokens" : "fewer tokens, the shortest rewrite"));
    var stats = make("dl", "wb-stats");
    var tokens = function (n) { return n == null ? "—" : n + " tokens"; };
    stat(stats, "Original", tokens(r.original_target_tokens));
    stat(stats, "Shortest", tokens(r.candidate_target_tokens));
    stat(stats, "Saved", r.tokens_saved + " tokens");
    stat(stats, "Time", r.elapsed_seconds.toFixed(1) + " s");
    summary.append(hero, stats);
    el.result.append(summary);

    if (waiting.length && r.status !== "running") {
      el.result.append(make("p", "wb-help", "Still waiting for " + waiting.join(" and ") + ". Its rewrite shows here as soon as it answers."));
    }

    var original = chat(bubble("is-mine", "Original", make("div", "wb-text", r.original_text), r.original_target_tokens));
    original.classList.add("wb-ai-original");
    el.result.append(original);
    var list = make("div", "wb-candidates");
    run.candidates.forEach(function (candidate) {
      var look = AI_STATES[candidate.status] || [candidate.status, "error"];
      // Each model's answer in its own dark panel, its rewrite in a violet bubble
      var card = make("section", "wb-candidate wb-card");
      var top = make("div", "wb-card-head wb-candidate-head");
      top.append(make("h3", null, aiLabel(candidate)), make("span", "wb-pill is-" + look[1], look[0]));
      var body = make("div", "wb-candidate-body");
      card.append(top, body);
      body.append(make("p", "wb-candidate-model", candidate.model));
      if (candidate.optimized_tokens != null) {
        body.append(make("p", "wb-candidate-num", candidate.optimized_tokens + " tokens | " +
          candidate.reduction_percent.toFixed(1) + "% fewer"));
      }
      if (candidate.status === "accepted") {
        var changes = wordChanges(r.original_text, candidate.optimized_prompt);
        body.append(bubble("is-reply", "Rewrite", changes ? marked(changes.right) : make("div", "wb-text", candidate.optimized_prompt),
          candidate.optimized_tokens));
      } else if (candidate.status === "running") {
        body.append(make("p", "wb-help", "Waiting for its answer…"));
      } else if (candidate.status === "rejected") {
        body.append(make("p", "wb-help", "Rejected, so the original is kept: " + candidate.checks.join(" ")));
      } else if (candidate.status === "limited") {
        body.append(make("p", "wb-help", "You reached the AI rewrite limit, so this model wasn't asked. Run it again once the limit lifts."));
      } else {
        // The optimizer's timeout wording, in plainer words for the website's 30-second limit
        var timedOut = /timed out/i.test(candidate.error || "");
        body.append(make("p", "wb-help", timedOut ?
          "Took longer than 30 seconds, so it was stopped. Its free plan is sometimes busy: run it again in a moment." :
          candidate.error || "This model didn't finish."));
      }
      list.append(card);
    });
    el.result.append(list);
    el.result.append(make("p", "wb-help", run.note));

    var next = make("div", "wb-next");
    var link = make("a", null, "See Results →");
    link.href = "results.html";
    next.append(link);
    el.result.append(next);
    render();
  }

  function showResult(run) {
    if (run.method === "ai") return showAiResult(run);
    var r = run.result;
    var changed = r.candidate_text !== r.original_text;
    shown = run;
    el.result.textContent = "";
    el.result.classList.remove("is-stale");
    el.result.hidden = false;

    var head = make("header", "wb-result-head");
    head.append(make("h2", null, NAMES[run.method] + " result"),
      make("span", "wb-pill is-" + r.status, OUTCOMES[r.status] || r.status));
    var stale = make("p", "wb-stale-note", "You changed the prompt or settings. Run again to refresh this result.");
    stale.hidden = true;
    el.result.append(head, stale);

    // The headline number, then the counts behind it
    var summary = make("div", "wb-summary");
    var hero = make("div", "wb-hero");
    hero.append(make("span", "wb-hero-num", r.reduction_percent.toFixed(1) + "%"),
      make("span", "wb-hero-label", "fewer tokens"));
    var stats = make("dl", "wb-stats");
    stat(stats, "Original", r.original_target_tokens + " tokens");
    stat(stats, "Suggestion", r.candidate_target_tokens + " tokens");
    stat(stats, "Saved", r.tokens_saved + " tokens");
    stat(stats, "Time", r.elapsed_seconds.toFixed(3) + " s");
    if (run.method === "nlp") stat(stats, "Strength", LEVEL_NAMES[run.nlp_mode] || run.nlp_mode);
    summary.append(hero, stats);
    el.result.append(summary);

    var changes = changed ? wordChanges(r.original_text, r.candidate_text) : null;
    el.result.append(chat(
      bubble("is-mine", "Original", changes ? marked(changes.left) : make("div", "wb-text", r.original_text), r.original_target_tokens),
      bubble("is-reply", changed ? "Suggestion" : "Original kept", changes ? marked(changes.right) : make("div", "wb-text", r.candidate_text),
        r.candidate_target_tokens)));

    // The engine's notes stay hidden, except the ones that say what to do: why a method couldn't
    // run, and TF-IDF's budget being too small for the sentences that must stay
    var plain = r.warnings.map(function (warning) {
      var tight = warning.match(/^Budget is (\d+) tokens, but the main task and mandatory sentences need (\d+) tokens/);
      if (tight) return "Nothing was removed: the sentences that must stay need " + tight[2] +
        " tokens, more than the budget of " + tight[1] + ". Untick Keep on some sentences or raise the budget, then run again.";
      if (r.status !== "error") return null;
      return warning in NOTE_TEXT ? NOTE_TEXT[warning] : warning;
    }).filter(Boolean);
    if (plain.length) {
      var notes = make("ul", "wb-notes");
      plain.forEach(function (warning) { notes.append(make("li", null, warning)); });
      el.result.append(notes);
    }

    if (r.sentences && r.sentences.length) {
      el.result.append(make("h3", null, "Sentences kept and removed"), sentenceTable(r.sentences),
        make("p", "wb-help", "Removed something you need? Press Keep it next to that sentence and it runs again with it kept."));
    }

    // What to do next: see it next to the other methods on Results
    var other = run.method === "nlp" ? "tfidf" : "nlp";
    var otherRun = (read(RUNS_KEY) || {})[other];
    var next = make("div", "wb-next");
    var link = make("a", null, otherRun && otherRun.result.original_text === r.original_text ?
      "Both methods have run on this prompt: see them side by side on Results →" : "See Results →");
    link.href = "results.html";
    next.append(link);
    el.result.append(next);
    render();
  }

  // Start: show this method's last run if the form still matches it
  var runs = read(RUNS_KEY) || {};
  render();
  if (runs[state.method] && runs[state.method].signature === signature(state.method)) showResult(runs[state.method]);
  checkEngine();
})();
