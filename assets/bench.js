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
const BENCH_ENDPOINT = "";

(function () {
  const params = new URLSearchParams(location.search);
  const endpoint = (params.get("bench") || BENCH_ENDPOINT || "").replace(/\/+$/, "");
  const pill = document.getElementById("bench-pill");
  const detail = document.getElementById("bench-detail");
  const chatBox = document.getElementById("bench-log");
  const form = document.getElementById("bench-form");
  const input = document.getElementById("bench-input");
  let session = null;
  let live = false;

  function setDark(msg) {
    live = false;
    if (pill) { pill.textContent = "Bench dark"; pill.className = "bench-pill dark"; }
    if (detail) detail.textContent = msg || "Nothing is hooked up right now. The bench lights up when The Warlock puts a system on it — check back, or watch Demon Bite for session announcements.";
    if (input) input.disabled = true;
    if (form) form.querySelector("button").disabled = true;
  }
  function setLive(status) {
    live = true;
    if (pill) { pill.textContent = "On the bench now"; pill.className = "bench-pill live"; }
    if (detail) detail.textContent = (status.name || "A system") + (status.kind ? " · " + status.kind : "") + (status.note ? " — " + status.note : "");
    if (input) { input.disabled = false; input.focus(); }
    if (form) form.querySelector("button").disabled = false;
  }
  async function poll() {
    if (!endpoint) { setDark(); return; }
    try {
      const r = await fetch(endpoint + "/status", { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error("bad status");
      const s = await r.json();
      if (s && s.online) setLive(s); else setDark();
    } catch (e) { setDark(); }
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
      if (!text || !live) return;
      addLine("you", text);
      input.value = "";
      const pending = addLine("bench", "…");
      try {
        const r = await fetch(endpoint + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, session }),
          signal: AbortSignal.timeout(30000),
        });
        if (!r.ok) throw new Error("bad chat");
        const data = await r.json();
        if (data.session) session = data.session;
        pending.textContent = data.reply || "(no reply)";
      } catch (e) {
        pending.textContent = "The bench stopped answering — it may have been taken off the hook. ";
        poll();
      }
    });
  }
  poll();
  setInterval(poll, 30000);
})();
