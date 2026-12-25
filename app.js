import { drawBulbs, drawVillage, drawTree, startSnow, burst, toggleMusic } from "./festive.js";

const API = "https://xciorcmjvbtbinziqynv.supabase.co/functions/v1/christmas-cheer";
const KEY = "christmas-cheer-code";
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

let S = null;            // everything from the server
let code = "";
let lap = 1, view = "list", filter = "all";
let busy = 0, edits = 0; // stop background refreshes from undoing fresh changes
let asking = null;       // item the judge is writing a note for
const open = new Set();  // cards with details expanded

/* ---------- Data ---------- */
async function api(action, extra = {}) {
  let r;
  try {
    r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, action, ...extra }) });
  } catch { throw new Error("Can’t reach the North Pole. Check your internet and try again."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Something went wrong. Please try again."), { status: r.status });
  return j;
}
const all = () => [...S.items, ...S.bonus];
const isBonus = (id) => id[0] === "b";
const item = (id) => all().find((x) => x.id === id);
const prog = (id, l = lap) => S.progress.find((p) => p.lap === l && p.item_id === id) || { done: false, note: "", companions: [], review: null, review_note: "" };
function patch(id, change, l = lap) {
  let p = S.progress.find((x) => x.lap === l && x.item_id === id);
  if (!p) S.progress.push(p = { ...prog(id, l), companions: [], lap: l, item_id: id });
  Object.assign(p, change);
}
const peoplePts = (p) => S.people.reduce((n, g) => n + (g.names.some((x) => p.companions.includes(x)) ? g.pts : 0), 0);
// One place decides what counts, so the tree, the cards and the tally always agree.
function status(it, l = lap) {
  const p = prog(it.id, l);
  const counted = p.done && p.review !== "redo";
  const people = peoplePts(p), base = it.pts || 1;
  return { p, counted, base, people, pts: counted ? base + people : 0 };
}
function totals(l = lap) {
  const t = { done: 0, tasks: 0, people: 0, total: 0, checked: 0, reviewed: 0 };
  for (const it of all()) {
    const s = status(it, l);
    if (s.p.done) { t.checked++; if (s.p.review) t.reviewed++; }
    if (!s.counted) continue;
    if (isBonus(it.id)) t.tasks += s.base; else t.done++;
    t.people += s.people;
    t.total += s.pts;
  }
  return t;
}
const lapDone = (l) => S.items.every((it) => it.lapFree || status(it, l).counted);
function laps() {
  let n = Math.max(1, ...S.progress.filter((p) => p.done).map((p) => p.lap));
  while (n < 20 && lapDone(n)) n++;
  return n;
}
// Bonus tasks are one-time, so they live with lap 1.
const shown = () => (lap === 1 ? all() : S.items);

/* ---------- Views ---------- */
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>`;
const owner = () => S.role === "owner";
function statLine(it, s) {
  const { p } = s;
  if (p.review === "redo") return `<p class="stat bad">${esc(S.judge)} needs more${p.review_note ? `: “${esc(p.review_note)}”` : " for this one."}</p>`;
  if (s.counted) return `<p class="stat ok">${p.review === "approved" ? `${esc(S.judge)} counted it` : "Done"} · ${plural(s.pts, "point")}</p>`;
  return it.pts ? `<p class="meta">Worth ${it.pts} points</p>` : "";
}
// The couple at the end of the first bonus group gets a checkbox of their own on every card.
const couple = () => S.people[0].names.at(-1);
const coupleName = () => couple().replace(/^Mr\. & Mrs\. (.+)$/, "the $1s");
function card(it) {
  const s = status(it), p = s.p, me = owner();
  const label = isBonus(it.id) ? "" : `${it.id}. `;
  const head = `<span class="box">${TICK}</span><span><span class="ttl">${label}${esc(it.t)}</span></span>`;
  const names = me ? p.companions.filter((n) => n !== couple()) : p.companions, extra = p.companions.includes(couple());
  const with_ = names.length ? `With ${names.map(esc).join(", ")}` : "";
  return `<article class="card" id="c-${it.id}" data-id="${it.id}">
    ${p.review === "approved" && s.counted ? `<span class="stamp">Counted!</span>` : ""}<div class="cover" aria-hidden="true"><span class="em">${it.i}</span></div>
    <div class="body">
      <div>${me ? `<label class="check ${p.done ? "on" : ""}"><input type="checkbox" data-done="${it.id}" data-f="done-${it.id}" ${p.done ? "checked" : ""}>${head}</label>`
        : `<div class="check ${p.done ? "on" : ""}">${head}</div><span class="sr">${p.done ? "Checked off" : "Not done yet"}</span>`}
        ${it.d ? `<p class="desc">${esc(it.d)}</p>` : ""}</div>
      ${statLine(it, s)}
      ${me ? `<label class="extra ${extra ? "on" : ""}"><input type="checkbox" data-couple="${it.id}" data-f="couple-${it.id}" ${extra ? "checked" : ""}><span class="box">${TICK}</span><span>Did it with ${esc(coupleName())}</span><b>+${S.people[0].pts}</b></label><details ${open.has(it.id) ? "open" : ""} data-det="${it.id}"><summary>${with_ || (p.note ? "Notes" : "Who else was there?")}</summary>
        <fieldset><legend>Bonus points for doing it with:</legend><div class="who">${S.people.map((g) => g.names.filter((n) => n !== couple()).map((n) =>
          `<button class="chip" data-who="${esc(n)}" data-f="who-${it.id}-${esc(n)}" aria-pressed="${p.companions.includes(n)}">${esc(n)} +${g.pts}</button>`).join("")).join("")}</div></fieldset>
        <label class="lab">${esc(it.h || "Notes for " + S.judge)}<textarea data-note="${it.id}" data-f="note-${it.id}" maxlength="600">${esc(p.note)}</textarea></label></details>`
        : `${with_ ? `<p class="meta">${with_}</p>` : ""}${p.note ? `<p class="meta">${esc(p.note)}</p>` : ""}`}
    </div></article>`;
}
const FILTERS = {
  all: ["Everything", () => true],
  todo: ["To do", (s) => !s.counted],
  done: ["Done", (s) => s.counted],
};
const tallyOf = (f) => S.items.filter((it) => FILTERS[f][1](status(it))).length;
function listView() {
  const pass = FILTERS[filter][1];
  const vis = S.items.filter((it) => pass(status(it)));
  return `<div class="head"><h2>${lap > 1 ? `Lap ${lap} challenges` : "The challenges"}</h2><div class="filters" role="group" aria-label="Show">${Object.entries(FILTERS).map(([k, [t]]) =>
      `<button class="chip" data-filter="${k}" data-f="f-${k}" aria-pressed="${filter === k}">${t} ${tallyOf(k)}</button>`).join("")}</div></div>
    ${vis.length ? `<div class="grid">${vis.map(card).join("")}</div>` : `<p class="empty">${{ todo: "Nothing left to do. Pour yourself some cocoa!", done: "Nothing finished yet. Light up that first ornament!" }[filter]}</p>`}
    ${lap === 1 ? `<section class="bonus"><div class="head"><h2>Bonus points</h2></div><div class="grid">${S.bonus.map(card).join("")}</div></section>` : ""}
    <section class="rules"><div><h2>The rules</h2><ul>${S.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
      <div><h2>Extra points for company</h2><ul>${S.people.map((g) => `<li><b>+${plural(g.pts, "point")}</b> for anything done with ${esc(g.names.slice(0, -1).join(", ") + " or " + g.names.at(-1))}</li>`).join("")}</ul></div></section>`;
}
function tallyRow(it) {
  const s = status(it), p = s.p;
  const sub = [`${s.base}`, s.people ? `${s.people} company` : ""].filter(Boolean).join(" + ");
  const notes = [p.companions.length ? `With ${p.companions.join(", ")}` : "", p.note].filter(Boolean);
  const review = owner() ? statLine(it, s) : asking === it.id
    ? `<form class="redo" data-redo="${it.id}"><input name="note" maxlength="300" placeholder="What’s missing?" aria-label="What’s missing?" value="${esc(p.review_note)}" data-f="redo-${it.id}"><button class="btn sm">Send</button></form>`
    : `${p.review === "redo" || (!s.counted && !p.review) ? statLine(it, s) : ""}<div class="rev"><button class="btn sm ${p.review === "approved" ? "green" : "line"}" data-rev="approved" data-f="ap-${it.id}" aria-pressed="${p.review === "approved"}">${p.review === "approved" ? "✓ Counted" : "Count it"}</button><button class="btn sm ${p.review === "redo" ? "" : "line"}" data-rev="redo" data-f="rd-${it.id}" aria-pressed="${p.review === "redo"}">Needs more</button></div>`;
  return `<tr id="t-${it.id}" data-id="${it.id}" class="${s.counted ? "" : "off"}"><td class="n">${isBonus(it.id) ? "★" : it.id}</td>
    <td><span class="ttl">${esc(it.t)}</span>${notes.map((n) => `<p class="desc">${esc(n)}</p>`).join("")}</td>
    <td class="rv">${review}</td><td class="pts">${s.pts}${s.counted && s.people ? `<small>${sub}</small>` : ""}</td></tr>`;
}
function tallyView() {
  const t = totals(), rows = shown().filter((it) => status(it).p.done), left = shown().filter((it) => !status(it).p.done);
  return `<div class="head"><h2>${esc(S.player)}’s tally${lap > 1 ? `, lap ${lap}` : ""}</h2><div class="acts"><button class="btn sm line" data-copy>Copy as text</button><button class="btn sm line" data-print>Print</button></div></div>
    <div class="ledger"><div><b>${t.done}</b>of ${S.items.length} challenges</div><div><b>+${t.people}</b>for company</div><div><b>+${t.tasks}</b>bonus tasks</div><div class="total"><b>${t.total}</b><span>total points</span></div></div>
    <p class="how">1 point per challenge, plus bonuses. Everything checked off is included. ${owner() ? `${esc(S.judge)} can approve each one or ask for more.`
      : `Tap “Count it” to approve or “Needs more” to take it out of the total. You’ve checked ${t.reviewed} of ${t.checked}.`}</p>
    ${rows.length ? `<table><thead><tr><th>#</th><th>Challenge</th><th>${owner() ? "Status" : "Your call"}</th><th class="pts" style="font:600 16px var(--ui)">Points</th></tr></thead><tbody>${rows.map(tallyRow).join("")}</tbody></table>` : `<p class="empty">Nothing checked off yet. Finished challenges will line up here.</p>`}
    ${left.length ? `<section><h2>Still to do (${left.length})</h2><ul class="todo">${left.map((it) => `<li>${isBonus(it.id) ? "★" : it.id + "."} ${esc(it.t)}</li>`).join("")}</ul></section>` : ""}`;
}
function countdown() {
  const now = new Date(), xmas = new Date(2026, 11, 25), ms = xmas - now;
  if (ms <= 0) return "Merry Christmas!";
  const h = Math.floor(ms / 36e5), min = Math.ceil(ms / 6e4);
  return min < 60 ? `${plural(min, "minute")} until Christmas!` : h < 48 ? `${plural(h, "hour")} until Christmas!` : `${Math.ceil(ms / 864e5)} days until Christmas`;
}
function chrome() {
  const t = totals(), n = laps(), full = t.done === S.items.length;
  const grand = Array.from({ length: n }, (_, i) => totals(i + 1).total).reduce((a, b) => a + b, 0);
  $("#hero-status").innerHTML = `
    <p class="lede">${full ? `Every light is on. ${esc(S.player)} finished the whole list!` : `Every finished challenge lights an ornament on ${esc(S.player)}’s tree.`}</p>
    <div class="score"><b>${t.done}</b><span>of ${S.items.length} lights on<strong>${plural(grand, "point")} total${n > 1 && grand !== t.total ? ` over ${n} laps` : ""}</strong></span></div>
    <p class="count" id="count">${countdown()}</p>
    <div class="hero-act">${owner() ? `<button class="btn" data-share>Share with ${esc(S.judge)}</button>` : `<button class="btn" data-tab="tally" data-go>See the tally</button>`}<button class="btn ghost" data-music aria-pressed="${!!chrome.music}">${chrome.music ? "Stop the music" : "Play Jingle Bells"}</button></div>`;
  $("#bar").innerHTML = `<div class="tabs">${[["list", "Checklist"], ["tally", "Tally sheet"]].map(([k, l]) => `<button class="tab" data-tab="${k}" data-f="tab-${k}" aria-pressed="${view === k}">${l}</button>`).join("")}</div>
    ${n > 1 ? `<div class="tabs" role="group" aria-label="Lap">${Array.from({ length: n }, (_, i) => `<button class="tab" data-lap="${i + 1}" data-f="lap-${i + 1}" aria-pressed="${lap === i + 1}">Lap ${i + 1}</button>`).join("")}</div>` : ""}
    <div class="meter" aria-hidden="true"><i style="width:${(t.done / S.items.length) * 100}%"></i></div><span class="num">${t.done} / ${S.items.length}</span>`;
  drawTree($("#tree"), S.items.map((it) => ({ id: it.id, t: it.t, on: status(it).counted })), S.bonus.map((it) => ({ id: it.id, t: it.t, on: status(it, 1).counted })), full);
}
function keepFocus(fn) {
  const f = document.activeElement?.dataset?.f;
  fn();
  if (f) document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
}
function render() {
  keepFocus(() => { chrome(); $("#main").innerHTML = view === "list" ? listView() : tallyView(); });
}
function renderCard(id) {
  const el = $(`#c-${id}`);
  if (view !== "list" || !el) return render();
  keepFocus(() => { chrome(); el.outerHTML = card(item(id)); });
  document.querySelectorAll("[data-filter]").forEach((b) => { b.textContent = `${FILTERS[b.dataset.filter][0]} ${tallyOf(b.dataset.filter)}`; });
}

/* ---------- Actions ---------- */
let toastT;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg; el.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), Math.max(3200, msg.length * 65));
}
// Saves run one after another so quick taps can't land out of order.
let queue = Promise.resolve();
function send(action, body) {
  busy++; edits++;
  const run = queue.then(() => api(action, body));
  queue = run.catch(() => {});
  return run.catch(async (e) => { toast(e.message); queue.then(() => refresh(true)); throw e; }).finally(() => busy--);
}
function celebrate(before) {
  const now = totals().done;
  if (now <= before) return;
  const full = now === S.items.length;
  burst(full ? 260 : 80);
  if (full) toast("All the lights are on! You did it!");
}
function setDone(id, done) {
  const before = totals().done, l = lap;
  patch(id, { done });
  renderCard(id); celebrate(before);
  send("save", { lap: l, item: id, done }).catch(() => {});
}
function toggleWho(id, name) {
  const had = prog(id).companions, on = !had.includes(name), companions = on ? [...had, name] : had.filter((x) => x !== name);
  patch(id, { companions }); renderCard(id);
  if (on && !prog(id).done) toast("Got it! The extra points count once this one is checked off.");
  send("save", { lap, item: id, companions }).catch(() => {});
}
function review(id, verdict, note = "") {
  const before = totals().done;
  asking = null;
  patch(id, { review: verdict, review_note: note });
  render(); if (verdict === "approved") celebrate(before);
  send("review", { lap, item: id, review: verdict, note }).catch(() => {});
}

/* ---------- Sharing ---------- */
const judgeLink = () => `${location.origin}${location.pathname}#${S.judgeCode}`;
function openShare() {
  const d = $("#share");
  d.innerHTML = `<h2 id="share-h">Share with ${esc(S.judge)}</h2><p>This link shows ${esc(S.judge)} everything and lets them count it up. It can’t change your checkmarks.</p>
    <label class="lab">${esc(S.judge)}’s link<input readonly value="${esc(judgeLink())}"></label>
    <div class="acts"><button class="btn" data-cp autofocus>Copy link</button><a class="btn line" href="${esc(judgeLink())}" target="_blank" rel="noopener">See their view</a><button class="btn line" data-x>Close</button></div>`;
  d.onclick = async (e) => {
    if (e.target === d || e.target.closest("[data-x]")) return d.close();
    if (e.target.closest("[data-cp]")) {
      try { await navigator.clipboard.writeText(judgeLink()); e.target.textContent = "Copied!"; } catch { $("input", d).select(); e.target.textContent = "Press copy"; }
    }
  };
  d.showModal();
}
function asText() {
  const t = totals();
  const line = (it) => { const s = status(it), p = s.p; return `${isBonus(it.id) ? "Bonus:" : it.id + "."} ${it.t}: ${s.pts} pt${s.pts === 1 ? "" : "s"}${p.companions.length ? ` (with ${p.companions.join(", ")})` : ""}`; };
  return `${S.player}’s Christmas tally${lap > 1 ? `, lap ${lap}` : ""}\n${t.done} of ${S.items.length} challenges + ${t.people} company + ${t.tasks} bonus tasks = ${t.total} points\n\n${shown().filter((it) => status(it).counted).map(line).join("\n")}`;
}

/* ---------- Events ---------- */
function jump(id) {
  view = "list"; filter = "all"; if (isBonus(id)) lap = 1; render();
  const el = $(`#c-${id}`);
  el.scrollIntoView({ block: "center" }); el.classList.add("flash");
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button,[data-orn]");
  if (!b || !S || b.closest("dialog")) return;
  const d = b.dataset, id = b.closest("[data-id]")?.dataset.id;
  if (d.orn) return jump(d.orn);
  if (d.tab) { view = d.tab; asking = null; render(); if ("go" in d || scrollY > $("#app").offsetTop) $("#app").scrollIntoView(); return; }
  if (d.lap) { lap = +d.lap; asking = null; return render(); }
  if (d.filter) { filter = d.filter; return render(); }
  if ("share" in d) return openShare();
  if ("print" in d) return print();
  if ("copy" in d) { try { await navigator.clipboard.writeText(asText()); toast("Tally copied."); } catch { toast("Your browser blocked copying. Try Print instead."); } return; }
  if ("music" in d) { chrome.music = toggleMusic(); b.textContent = chrome.music ? "Stop the music" : "Play Jingle Bells"; b.setAttribute("aria-pressed", chrome.music); return; }
  if (d.who) return toggleWho(id, d.who);
  if (d.rev === "approved") return review(id, prog(id).review === "approved" ? null : "approved");
  if (d.rev === "redo") {
    if (prog(id).review === "redo") return review(id, null);
    asking = id; render(); return $(`[data-redo="${id}"] input`).focus();
  }
});
document.addEventListener("keydown", (e) => {
  const o = e.target.closest?.("[data-orn]");
  if (o && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); jump(o.dataset.orn); }
});
document.addEventListener("submit", (e) => {
  const id = e.target.dataset.redo;
  if (id) { e.preventDefault(); review(id, "redo", e.target.note.value.trim()); }
});
document.addEventListener("change", (e) => {
  const t = e.target, d = t.dataset;
  if (d.done) setDone(d.done, t.checked);
  if (d.couple) toggleWho(d.couple, couple());
  if (d.note) { patch(d.note, { note: t.value }); send("save", { lap, item: d.note, note: t.value }).then(() => toast("Note saved.")).catch(() => {}); }
});
document.addEventListener("toggle", (e) => {
  const id = e.target.dataset?.det;
  if (id) open[e.target.open ? "add" : "delete"](id);
}, true);
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });

/* ---------- Start ---------- */
const shape = (d) => JSON.stringify(d.progress.map((p) => [p.lap, p.item_id, p.done, p.note, [...p.companions].sort(), p.review, p.review_note].join("|")).sort());
async function refresh(force) {
  if (!S || (!force && (busy || document.hidden))) return;
  const mark = edits;
  try {
    const d = await api("load");
    const typing = document.activeElement?.matches("textarea,input:not([type=checkbox])");
    if (mark !== edits || busy || (typing && !force) || (!force && shape(d) === shape(S))) return;
    S = d; render();
  } catch { /* the next refresh will try again */ }
}
function gate(msg, retry) {
  $("#hero-status").innerHTML = `<p class="lede">${esc(msg)}</p>${retry ? `<div class="hero-act"><button class="btn" id="retry">Try again</button></div>` : ""}`;
  if (retry) $("#retry").onclick = start;
}
async function start() {
  const h = location.hash.slice(1);
  let saved = ""; try { saved = localStorage.getItem(KEY) || ""; } catch { /* private browsing */ }
  code = /^[0-9a-f]{32}$/.test(h) ? h : saved;
  if (!code) return gate("This tree is by invitation only. Open the full link you were sent to see it light up.");
  try { S = await api("load"); } catch (e) {
    if (e.status === 401) return gate("That link doesn’t match this tree. Double-check that you opened the whole thing.");
    return gate(e.message, true);
  }
  if (owner()) {
    // Tuck the owner's code away so a copied address bar never hands out editing rights.
    try { localStorage.setItem(KEY, code); if (localStorage.getItem(KEY) === code) history.replaceState(null, "", location.pathname + location.search); } catch { /* keep it in the address */ }
  } else view = "tally";
  lap = laps(); if (lap > 1 && !S.progress.some((p) => p.lap === lap && p.done)) lap--;
  $("#app").hidden = false;
  render();
}
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => refresh());
setInterval(refresh, 25000);
setInterval(() => { const c = $("#count"); if (c) c.textContent = countdown(); }, 20000);
drawBulbs($("#bulbs")); drawVillage($("#village")); startSnow($("#snow"));
drawTree($("#tree"), Array.from({ length: 34 }, (_, i) => ({ id: "", n: i + 1, t: "", on: false })), [], false);
start();
