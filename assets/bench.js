/* DaemonBytz Labs — What's on the Bench?
   The bench is live only when The Warlock hooks a system up from the Labs' own
   machine. To open the bench for a session:
     1. Run the system locally (Bridge, Lucid Dream, a raw model — anything that
        answers the two calls below).
     2. Expose it through a tunnel (e.g. cloudflared) so it has a public https URL.
     3. Set BENCH_ENDPOINT to that URL and push. The page lights up on its own.
   Contract the endpoint must answer:
     GET  {endpoint}/status -> { online:true, name:"...", kind:"...", note:"..." }
     POST {endpoint}/chat   { message, session } -> { reply, session? }
   For a one-off test without republishing, open bench.html?bench=<tunnel-url>.
*/
const BENCH_ENDPOINT = "https://bench.candlelightai.com";

(function () {
  const params = new URLSearchParams(location.search);
  const endpoint = (params.get("bench") || BENCH_ENDPOINT || "").replace(/\/+$/, "");
  const pill = document.getElementById("bench-pill");
  const detail = document.getElementById("bench-detail");
  const chatBox = document.getElementById("bench-log");
  const form = document.getElementById("bench-form");
  const input = document.getElementById("bench-input");
  const toggleBox = document.getElementById("bench-toggle");
  let session = null;
  let live = false;
  let occupants = [];
  let selected = null;

  function current() { return occupants.find((o) => o.id === selected) || null; }
  // Thread persistence: the conversation lives in the visitor's own browser
  // (localStorage) so a reload or a dropped tab no longer wipes it. The site
  // itself stores nothing.
  const TKEY = "bench-thread-v1";
  let saved = { session: null, lines: [] };
  try { const raw = localStorage.getItem(TKEY); if (raw) saved = JSON.parse(raw) || saved; } catch (e) {}
  if (saved.session) session = saved.session;
  function persist() { try { localStorage.setItem(TKEY, JSON.stringify(saved)); } catch (e) {} }
  function record(who, text) { saved.lines.push({ who, text }); if (saved.lines.length > 60) saved.lines = saved.lines.slice(-60); persist(); }

  function setDark(msg) {
    live = false;
    occupants = [];
    selected = null;
    if (pill) { pill.textContent = "Bench dark"; pill.className = "bench-pill dark"; }
    if (detail) detail.textContent = msg || "Nothing is hooked up right now. The bench lights up when The Warlock puts a system on it — check back, or watch Demon Bite for session announcements.";
    if (toggleBox) toggleBox.innerHTML = "";
    if (input) { input.disabled = true; input.placeholder = "The bench is dark right now."; }
    if (form) form.querySelector('button[type="submit"]').disabled = true;
  }
  function renderToggle() {
    if (!toggleBox) return;
    toggleBox.innerHTML = "";
    for (const o of occupants) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bench-toggle-btn" + (o.id === selected ? " on" : "");
      b.textContent = o.name + (o.awake ? "" : " (asleep)");
      b.disabled = !o.awake;
      b.addEventListener("click", () => {
        if (selected === o.id) return;
        selected = o.id;
        renderToggle();
        showDetail();
        addLine("bench", "— You're now talking to " + o.name + " —");
        record("note", "— You're now talking to " + o.name + " —");
      });
      toggleBox.appendChild(b);
    }
  }
  function showDetail() {
    const o = current();
    if (!detail || !o) return;
    detail.textContent = o.name + (o.kind ? " · " + o.kind : "") + (o.note ? " — " + o.note : "");
  }
  function setLive(status) {
    live = true;
    occupants = status.occupants || [];
    if (!occupants.length && status.name) occupants = [{ id: "main", name: status.name, kind: status.kind, note: status.note, awake: true }];
    if (pill) { pill.textContent = "On the bench now"; pill.className = "bench-pill live"; }
    if (!current() || !current().awake) {
      const first = occupants.find((o) => o.awake) || occupants[0];
      selected = first ? first.id : null;
    }
    renderToggle();
    showDetail();
    const anyAwake = occupants.some((o) => o.awake);
    if (input) { input.disabled = !anyAwake; input.placeholder = anyAwake ? "Talk to what's on the bench…" : "Everything on the bench is asleep right now."; if (anyAwake) input.focus(); }
    if (form) form.querySelector('button[type="submit"]').disabled = !anyAwake;
  }
  async function poll() {
    if (!endpoint) { setDark(); return; }
    try {
      const r = await fetch(endpoint + "/status", { signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (!r.ok) throw new Error("bad status");
      const s = await r.json();
      if (s && s.online) setLive(s); else setDark();
    } catch (e) { setDark(); }
  }

  function renderReply(bodyEl, text) {
    const fence = text.match(/```(?:html|xml|svg)?\s*\n([\s\S]*?)```/i);
    let html = null, before = text, after = "";
    if (fence && /<(html|svg|div|canvas|style|body|head)[\s>]/i.test(fence[1])) {
      html = fence[1].trim();
      const idx = text.indexOf(fence[0]);
      before = text.slice(0, idx).trim();
      after = text.slice(idx + fence[0].length).trim();
    } else {
      const raw = text.match(/<!DOCTYPE html[\s\S]*?<\/html>/i) || text.match(/<html[\s\S]*?<\/html>/i);
      if (raw) {
        html = raw[0];
        const idx = text.indexOf(raw[0]);
        before = text.slice(0, idx).trim();
        after = text.slice(idx + raw[0].length).trim();
      }
    }
    bodyEl.textContent = "";
    if (before) bodyEl.appendChild(document.createTextNode(before));
    if (html) {
      const card = document.createElement("div");
      card.className = "bench-card";
      const head = document.createElement("div");
      head.className = "bench-card-head";
      const chip = document.createElement("span");
      chip.className = "bench-chip";
      chip.textContent = "HTML";
      const label = document.createElement("span");
      label.className = "bench-card-label";
      label.textContent = "Live preview — built by the model, rendered in your browser";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bench-code-btn";
      btn.textContent = "View code";
      head.append(chip, label, btn);
      const frame = document.createElement("iframe");
      frame.className = "bench-frame";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.setAttribute("title", "Model-built HTML preview");
      frame.srcdoc = html;
      const pre = document.createElement("pre");
      pre.className = "bench-code";
      pre.hidden = true;
      pre.textContent = html;
      btn.addEventListener("click", () => {
        pre.hidden = !pre.hidden;
        btn.textContent = pre.hidden ? "View code" : "Hide code";
      });
      card.append(head, frame, pre);
      bodyEl.appendChild(card);
    }
    if (after) bodyEl.appendChild(document.createTextNode(after));
    if (!html && !before && !after) bodyEl.textContent = text;
  }
  function addLine(who, text) {
    const div = document.createElement("div");
    div.className = "bench-msg " + who;
    const tag = document.createElement("span");
    tag.className = "bench-who";
    tag.textContent = who === "you" ? "You" : "Bench";
    const body = document.createElement("span");
    body.textContent = text;
    div.append(tag, body);
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
    return body;
  }
  if (form) {
    setDark();
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const text = input.value.trim();
      if (!text || !live || !selected) return;
      addLine("you", text);
      record("you", text);
      input.value = "";
      const pending = addLine("bench", "…");
      const startedAt = Date.now();
      try {
        const r = await fetch(endpoint + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, session, occupant: selected, async: true }),
          signal: AbortSignal.timeout(30000),
        });
        if (!r.ok) throw new Error("bad chat");
        const start = await r.json();
        if (start.session) { session = start.session; saved.session = session; persist(); }
        let reply = null;
        for (;;) {
          await new Promise((res2) => setTimeout(res2, 2000));
          const jr = await fetch(endpoint + "/job?id=" + encodeURIComponent(start.job), { cache: "no-store", signal: AbortSignal.timeout(15000) });
          if (!jr.ok) throw new Error("job lost");
          const j = await jr.json();
          const secs = Math.round((Date.now() - startedAt) / 1000);
          if (j.status === "done") { reply = j.reply || "(no reply)"; break; }
          if (j.status === "error") throw new Error(j.error || "chat error");
          if (Date.now() - startedAt > 1500000) throw new Error("too long");
          pending.textContent = j.partial
            ? j.partial + "\n\n— still writing… " + secs + "s"
            : "Thinking… " + secs + "s — long answers can take a few minutes; the work keeps running even if this page lets go.";
          chatBox.scrollTop = chatBox.scrollHeight;
        }
        renderReply(pending, reply);
        record("reply", reply);
      } catch (e) {
        pending.textContent = "The bench stopped answering — it may have been taken off the hook.";
        poll();
      }
    });
  }

  // Mic input: browser speech recognition fills the box; nothing is recorded or sent until Send.
  const micBtn = document.getElementById("bench-mic");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (micBtn && !SR) { micBtn.style.display = "none"; }
  if (micBtn && SR) {
    let rec = null, listening = false;
    micBtn.addEventListener("click", () => {
      if (listening && rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = false;
      let base = input.value ? input.value.replace(/\s+$/, "") + " " : "";
      rec.onresult = (ev) => {
        let txt = "";
        for (const res of ev.results) txt += res[0].transcript;
        input.value = base + txt;
      };
      rec.onend = () => { listening = false; micBtn.textContent = "Mic"; micBtn.classList.remove("listening"); };
      rec.onerror = () => { listening = false; micBtn.textContent = "Mic"; micBtn.classList.remove("listening"); };
      try { rec.start(); listening = true; micBtn.textContent = "Listening…"; micBtn.classList.add("listening"); } catch (e) {}
    });
  }
  for (const line of saved.lines) {
    if (line.who === "you") addLine("you", line.text);
    else if (line.who === "reply") { const b = addLine("bench", ""); renderReply(b, line.text); }
    else addLine("bench", line.text);
  }
  poll();
  setInterval(poll, 30000);
})();

/* The bench contest slate. Candidates are fixed here; the tally lives on the
   Labs machine (the bench adapter counts votes while a session is live). */
const BENCH_SLATE = [
  {
    id: "flare-27b-turbofcfusion",
    name: "Flare 27B · TurboFCFusion",
    spec: "Qwen3.8-27B (DavidAU Heretic Cold Fusion) carrying the full Flare tensor bake — field, learn region and all. Newest 27B bake: November 19, 2026.",
    story: "The flagship. The Ember line of Flare models grew up around this size, and this is its current bake.",
  },
  {
    id: "flare-05b-december",
    name: "Flare 0.5B · December Bake",
    spec: "Qwen2.5-0.5B with the Flare tensor swap, baked December 9, 2026. Small enough to run almost anywhere.",
    story: "The little one. In the Labs' own blind test, a week of this model's coding work was graded as 27B output before anyone checked which model had produced it.",
  },
  {
    id: "flaretic-27b",
    name: "Flaretic 27B",
    spec: "The original 27B Flare bake (November 4, 2026) — Qwen3.8-27B with the Flare tensors, first of its line.",
    story: "The one the Ember line grew from. Older bake, same field — here to be judged against its descendants.",
  },
];

(function () {
  const box = document.getElementById("slate");
  if (!box) return;
  const params = new URLSearchParams(location.search);
  const endpoint = (params.get("bench") || BENCH_ENDPOINT || "").replace(/\/+$/, "");
  const voted = JSON.parse(localStorage.getItem("bench-voted") || "[]");
  const counts = {};
  let tallyKnown = false;

  function render() {
    box.innerHTML = "";
    for (const c of BENCH_SLATE) {
      const card = document.createElement("div");
      card.className = "slate-card";
      const h = document.createElement("h3");
      h.textContent = c.name;
      const spec = document.createElement("p");
      spec.className = "spec";
      spec.textContent = c.spec;
      const story = document.createElement("p");
      story.textContent = c.story;
      const row = document.createElement("div");
      row.className = "slate-vote";
      const btn = document.createElement("button");
      const hasVoted = voted.includes(c.id);
      btn.textContent = hasVoted ? "Voted" : "Vote to release";
      btn.disabled = hasVoted || !endpoint;
      btn.title = endpoint ? "" : "Voting opens while the bench is live";
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const r = await fetch(endpoint + "/vote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ candidate: c.id }),
            signal: AbortSignal.timeout(8000),
          });
          if (!r.ok) throw new Error("vote failed");
          const data = await r.json();
          Object.assign(counts, data.tally || {});
          voted.push(c.id);
          localStorage.setItem("bench-voted", JSON.stringify(voted));
        } catch (e) { /* bench went dark mid-vote; button state refreshes on poll */ }
        render();
      });
      const count = document.createElement("span");
      count.className = "slate-count";
      const n = counts[c.id] || 0;
      count.textContent = endpoint ? (tallyKnown ? n + (n === 1 ? " vote" : " votes") : "…") : "Voting opens while the bench is live";
      row.append(btn, count);
      card.append(h, spec, story, row);
      box.appendChild(card);
    }
  }
  async function pollTally() {
    if (!endpoint) { render(); return; }
    try {
      const r = await fetch(endpoint + "/status", { signal: AbortSignal.timeout(6000), cache: "no-store" });
      if (r.ok) { const s = await r.json(); if (s && s.tally) { Object.assign(counts, s.tally); tallyKnown = true; } }
    } catch (e) { /* dark bench: counts stay as last known */ }
    render();
  }
  render();
  pollTally();
  setInterval(pollTally, 30000);
})();
