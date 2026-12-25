import { drawBulbs, drawVillage, drawTree, startSnow, burst, toggleMusic } from "./festive.js";

const API = "https://xciorcmjvbtbinziqynv.supabase.co/functions/v1/christmas-cheer";
const KEY = "christmas-cheer-code";
const MAX_VIDEO = 50 * 1024 * 1024;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

let S = null;            // everything from the server
let code = "";
let lap = 1, view = "list", filter = "all";
let busy = 0, edits = 0; // stop background refreshes from undoing fresh changes
let picking = 0;         // when a file picker was opened; redrawing would lose the chosen photos
let asking = null;       // item the judge is writing a note for
const open = new Set();  // cards with details expanded
const uploads = {};      // `${lap}:${item}` -> {text, pct}
const urlCache = new Map();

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
// Keep a photo's link steady between refreshes so pictures don't reload; renew before it expires.
function steadyUrls(d) {
  for (const m of d.media) {
    const c = urlCache.get(m.id);
    if (c && Date.now() - c.at < 12 * 3600e3) m.url = c.url;
    else urlCache.set(m.id, { url: m.url, at: Date.now() });
  }
  return d;
}
const all = () => [...S.items, ...S.bonus];
const isBonus = (id) => id[0] === "b";
const item = (id) => all().find((x) => x.id === id);
const prog = (id, l = lap) => S.progress.find((p) => p.lap === l && p.item_id === id) || { done: false, note: "", companions: [], review: null, review_note: "" };
const mediaOf = (id, l = lap) => S.media.filter((m) => m.lap === l && m.item_id === id);
function patch(id, change, l = lap) {
  let p = S.progress.find((x) => x.lap === l && x.item_id === id);
  if (!p) S.progress.push(p = { ...prog(id, l), companions: [], lap: l, item_id: id });
  Object.assign(p, change);
}
function missing(it, l = lap) {
  const m = mediaOf(it.id, l), out = [];
  const vids = m.filter((x) => x.kind === "video").length, pics = m.length - vids;
  if (!it.need) return m.length ? [] : ["a photo or video"];
  const v = (it.need.video || 0) - vids, p = (it.need.image || 0) - pics;
  if (v > 0) out.push(plural(v, "video"));
  if (p > 0) out.push(plural(p, "photo"));
  return out;
}
const peoplePts = (p) => S.people.reduce((n, g) => n + (g.names.some((x) => p.companions.includes(x)) ? g.pts : 0), 0);
// One place decides what counts, so the tree, the cards and the tally always agree.
function status(it, l = lap) {
  const p = prog(it.id, l), miss = missing(it, l);
  const counted = p.done && (p.review === "approved" || (!miss.length && p.review !== "redo"));
  const people = peoplePts(p), base = it.pts || 1;
  return { p, miss, counted, base, people, pts: counted ? base + people : 0 };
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
  let n = Math.max(1, ...S.progress.filter((p) => p.done).map((p) => p.lap), ...S.media.map((m) => m.lap));
  while (n < 20 && lapDone(n)) n++;
  return n;
}
// Bonus tasks are one-time, so they live with lap 1.
const shown = () => (lap === 1 ? all() : S.items);

/* ---------- Views ---------- */
const TICK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 6"/></svg>`;
const owner = () => S.role === "owner";
const pic = (m) => m.kind === "video"
  ? `<video src="${esc(m.url)}#t=0.1" preload="metadata" muted playsinline tabindex="-1"></video>`
  : `<img src="${esc(m.url)}" alt="" loading="lazy" decoding="async">`;
const thumb = (m, n, it) => `<button class="th ${m.kind === "video" ? "play" : ""}" data-view="${m.id}" aria-label="Open ${m.kind === "video" ? "video" : "photo"} ${n + 1} for ${esc(it.t)}">${pic(m)}</button>`;
const picker = (it) => `<input class="sr" type="file" multiple accept="image/*,video/*" data-files="${it.id}" data-f="file-${it.id}" aria-label="Add photos or video for ${esc(it.t)}">`;

function statLine(it, s) {
  const { p, miss } = s;
  if (p.review === "redo") return `<p class="stat bad">${esc(S.judge)} needs more${p.review_note ? `: “${esc(p.review_note)}”` : " proof for this one."}</p>`;
  if (s.counted) return `<p class="stat ok">${p.review === "approved" ? `${esc(S.judge)} counted it` : "Done, with proof"} · ${plural(s.pts, "point")}</p>`;
  if (p.done) return `<p class="stat warn">Checked off. Still needs ${miss.join(" and ")}.</p>`;
  if (it.pts) return `<p class="meta">Worth ${it.pts} points</p>`;
  if (it.need) return `<p class="meta">${miss.length ? `${mediaOf(it.id).length ? "Still needs" : "Proof needed:"} ${miss.join(" and ")}` : "Proof is all set. Just check it off!"}</p>`;
  return mediaOf(it.id).length ? `<p class="stat warn">Proof added. Check it off when you’re done.</p>` : "";
}
function card(it) {
  const s = status(it), p = s.p, m = mediaOf(it.id), u = uploads[`${lap}:${it.id}`], me = owner();
  const label = isBonus(it.id) ? "" : `${it.id}. `;
  const noun = it.need?.video && !it.need.image ? "Add video" : "Add photos or video";
  const cover = m.length
    ? `<button class="cover ${m[0].kind === "video" ? "play" : ""}" data-view="${m[0].id}" aria-label="Open proof for ${esc(it.t)}">${pic(m[0])}</button>`
    : me ? `<label class="cover"><span class="em" aria-hidden="true">${it.i}</span><span>${noun}</span>${picker(it)}</label>`
      : `<div class="cover none"><span class="em" aria-hidden="true">${it.i}</span></div>`;
  const head = `<span class="box">${TICK}</span><span><span class="ttl">${label}${esc(it.t)}</span></span>`;
  const with_ = p.companions.length ? `With ${p.companions.map(esc).join(", ")}` : "";
  return `<article class="card" id="c-${it.id}" data-id="${it.id}">
    ${p.review === "approved" && s.counted ? `<span class="stamp">Counted!</span>` : ""}${cover}
    <div class="body">
      <div>${me ? `<label class="check ${p.done ? "on" : ""}"><input type="checkbox" data-done="${it.id}" data-f="done-${it.id}" ${p.done ? "checked" : ""}>${head}</label>`
        : `<div class="check ${p.done ? "on" : ""}">${head}</div><span class="sr">${p.done ? "Checked off" : "Not done yet"}</span>`}
        ${it.d ? `<p class="desc">${esc(it.d)}</p>` : ""}</div>
      ${statLine(it, s)}
      ${m.length > 1 || (me && m.length) ? `<div class="strip">${m.slice(1).map((x, n) => thumb(x, n + 1, it)).join("")}${me ? `<label class="add" title="${noun}"><span aria-hidden="true">+</span>${picker(it)}</label>` : ""}</div>` : ""}
      ${u ? `<div class="up"><span data-uptext>${esc(u.text)}</span><div class="meter"><i style="width:${u.pct}%"></i></div></div>` : ""}
      ${me ? `<details ${open.has(it.id) ? "open" : ""} data-det="${it.id}"><summary>${with_ || (p.note ? "Notes" : "Who was there?")}${s.people ? ` (+${s.people})` : ""}</summary>
        <fieldset><legend>Bonus points for doing it with:</legend><div class="who">${S.people.map((g) => g.names.map((n) =>
          `<button class="chip" data-who="${esc(n)}" data-f="who-${it.id}-${esc(n)}" aria-pressed="${p.companions.includes(n)}">${esc(n)} +${g.pts}</button>`).join("")).join("")}</div></fieldset>
        <label class="lab">${esc(it.h || "Notes for " + S.judge)}<textarea data-note="${it.id}" data-f="note-${it.id}" maxlength="600">${esc(p.note)}</textarea></label></details>`
        : `${with_ ? `<p class="meta">${with_}</p>` : ""}${p.note ? `<p class="meta">${esc(p.note)}</p>` : ""}`}
    </div></article>`;
}
const FILTERS = {
  all: ["Everything", () => true],
  todo: ["To do", (s) => !s.p.done],
  done: ["Done", (s) => s.counted],
  proof: ["Needs proof", (s) => s.p.done && !s.counted],
};
function listView() {
  const pass = FILTERS[filter][1];
  const vis = S.items.filter((it) => pass(status(it)));
  const n = (f) => S.items.filter((it) => FILTERS[f][1](status(it))).length;
  return `<div class="head"><h2>${lap > 1 ? `Lap ${lap} challenges` : "The challenges"}</h2><div class="filters" role="group" aria-label="Show">${Object.entries(FILTERS).map(([k, [t]]) =>
      `<button class="chip" data-filter="${k}" data-f="f-${k}" aria-pressed="${filter === k}">${t} ${n(k)}</button>`).join("")}</div></div>
    ${vis.length ? `<div class="grid">${vis.map(card).join("")}</div>` : `<p class="empty">${{ todo: "Nothing left to do. Pour yourself some cocoa!", done: "Nothing finished yet. Light up that first ornament!", proof: "Every checked challenge has its proof." }[filter]}</p>`}
    ${lap === 1 ? `<section class="bonus"><div class="head"><h2>Bonus points</h2></div><div class="grid">${S.bonus.map(card).join("")}</div></section>` : ""}
    <section class="rules"><div><h2>The rules</h2><ul>${S.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
      <div><h2>Extra points for company</h2><ul>${S.people.map((g) => `<li><b>+${plural(g.pts, "point")}</b> for anything done with ${esc(g.names.slice(0, -1).join(", ") + " or " + g.names.at(-1))}</li>`).join("")}</ul></div></section>`;
}
function tallyRow(it) {
  const s = status(it), p = s.p, m = mediaOf(it.id);
  const sub = [`${s.base}`, s.people ? `${s.people} company` : ""].filter(Boolean).join(" + ");
  const notes = [p.companions.length ? `With ${p.companions.join(", ")}` : "", p.note].filter(Boolean);
  const review = owner() ? statLine(it, s) : asking === it.id
    ? `<form class="redo" data-redo="${it.id}"><input name="note" maxlength="300" placeholder="What’s missing?" aria-label="What’s missing?" value="${esc(p.review_note)}" data-f="redo-${it.id}"><button class="btn sm">Send</button></form>`
    : `${p.review === "redo" || (!s.counted && !p.review) ? statLine(it, s) : ""}<div class="rev"><button class="btn sm ${p.review === "approved" ? "green" : "line"}" data-rev="approved" data-f="ap-${it.id}" aria-pressed="${p.review === "approved"}">${p.review === "approved" ? "✓ Counted" : "Count it"}</button><button class="btn sm ${p.review === "redo" ? "" : "line"}" data-rev="redo" data-f="rd-${it.id}" aria-pressed="${p.review === "redo"}">Needs more</button></div>`;
  return `<tr id="t-${it.id}" data-id="${it.id}" class="${s.counted ? "" : "off"}"><td class="n">${isBonus(it.id) ? "★" : it.id}</td>
    <td><span class="ttl">${esc(it.t)}</span>${notes.map((n) => `<p class="desc">${esc(n)}</p>`).join("")}</td>
    <td class="pf"><div class="strip">${m.map((x, n) => thumb(x, n, it)).join("") || `<span class="meta">No photos</span>`}</div></td>
    <td class="rv">${review}</td><td class="pts">${s.pts}${s.counted && s.people ? `<small>${sub}</small>` : ""}</td></tr>`;
}
function tallyView() {
  const t = totals(), rows = shown().filter((it) => status(it).p.done), left = shown().filter((it) => !status(it).p.done);
  return `<div class="head"><h2>${esc(S.player)}’s tally${lap > 1 ? `, lap ${lap}` : ""}</h2><div class="acts"><button class="btn sm line" data-copy>Copy as text</button><button class="btn sm line" data-print>Print</button></div></div>
    <div class="ledger"><div><b>${t.done}</b>of ${S.items.length} challenges</div><div><b>+${t.people}</b>for company</div><div><b>+${t.tasks}</b>bonus tasks</div><div class="total"><b>${t.total}</b><span>total points</span></div></div>
    <p class="how">1 point per challenge, plus bonuses. Only things with the required proof are included. ${owner() ? `${esc(S.judge)} can approve each one or ask for more.`
      : `Tap a photo to see it big, then “Count it” to approve or “Needs more” to take it out of the total. You’ve checked ${t.reviewed} of ${t.checked}.`}</p>
    ${rows.length ? `<table><thead><tr><th>#</th><th>Challenge</th><th>Proof</th><th>${owner() ? "Status" : "Your call"}</th><th class="pts" style="font:600 16px var(--ui)">Points</th></tr></thead><tbody>${rows.map(tallyRow).join("")}</tbody></table>` : `<p class="empty">Nothing checked off yet. Finished challenges will line up here with their photos.</p>`}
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
  const s = status(item(id));
  if (done && !s.counted && s.miss.length) toast(`Checked off! Add ${s.miss.join(" and ")} so it counts.`);
  send("save", { lap: l, item: id, done }).catch(() => {});
}
function review(id, verdict, note = "") {
  const before = totals().done;
  asking = null;
  patch(id, { review: verdict, review_note: note });
  render(); if (verdict === "approved") celebrate(before);
  send("review", { lap, item: id, review: verdict, note }).catch(() => {});
}

const loadImg = (blob) => new Promise((ok, no) => {
  const url = URL.createObjectURL(blob), im = new Image();
  im.onload = () => ok({ im, url }); im.onerror = () => { URL.revokeObjectURL(url); no(new Error("unreadable")); };
  im.src = url;
});
// Shrinks photos, turns iPhone HEIC into JPEG, and drops hidden location data.
async function toJpeg(file) {
  let got;
  try { got = await loadImg(file); } catch {
    try {
      const { heicTo } = await import("./vendor/heic-to.min.js");
      got = await loadImg(await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 }));
    } catch { throw new Error(`“${file.name}” couldn’t be opened as a photo.`); }
  }
  const { im, url } = got, k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error(`“${file.name}” couldn’t be converted.`);
  return blob;
}
const VIDEO_EXT = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v" };
const videoType = (f) => Object.values(VIDEO_EXT).includes(f.type) ? f.type : VIDEO_EXT[f.name.split(".").pop().toLowerCase()];
const put = (url, blob, type, onPct) => new Promise((ok, no) => {
  const x = new XMLHttpRequest();
  x.open("PUT", url); x.setRequestHeader("Content-Type", type);
  x.upload.onprogress = (e) => e.lengthComputable && onPct(e.loaded / e.total);
  x.onload = () => x.status < 300 ? ok() : no(new Error("The upload didn’t go through. Please try again."));
  x.onerror = () => no(new Error("The upload was interrupted. Check your internet and try again."));
  x.send(blob);
});
async function addFiles(id, files) {
  files = [...files];
  const l = lap, key = `${l}:${id}`;
  if (!files.length) return;
  if (uploads[key]) return toast("Hang on, that challenge is still uploading.");
  const u = uploads[key] = { text: "", pct: 0 }, errs = [];
  let ok = 0;
  const show = (n, frac) => {
    u.text = files.length > 1 ? `Uploading ${n + 1} of ${files.length}…` : "Uploading…";
    u.pct = Math.round(((n + frac) / files.length) * 100);
    const el = lap === l && $(`#c-${id} .up`);
    if (el) { $("[data-uptext]", el).textContent = u.text; $("i", el).style.width = u.pct + "%"; }
  };
  show(0, 0.03); if (lap === l) renderCard(id);
  busy++; edits++;
  for (let n = 0; n < files.length; n++) {
    const f = files[n];
    try {
      show(n, 0.03);
      const vt = videoType(f);
      if (!vt && f.type.startsWith("video/")) throw new Error(`“${f.name}” is a video type that won’t work here. Try MP4 or MOV.`);
      if (vt && f.size > MAX_VIDEO) throw new Error(`“${f.name}” is ${Math.round(f.size / 1048576)} MB. Videos need to be under 50 MB, so trim it a bit and try again.`);
      const blob = vt ? f : await toJpeg(f), mime = vt || "image/jpeg";
      const t = await api("upload", { lap: l, item: id, mime });
      await put(t.url, blob, mime, (p) => show(n, 0.05 + p * 0.9));
      const m = await api("finish", { id: t.id });
      urlCache.set(m.id, { url: m.url, at: Date.now() });
      S.media.push(m); ok++;
    } catch (e) { errs.push(e.message); }
  }
  delete uploads[key]; busy--; edits++;
  if (ok && prog(id, l).review === "redo") patch(id, { review: null, review_note: "" }, l); // new proof gets a fresh look
  const before = totals().done, s = status(item(id), l);
  const auto = ok && !s.p.done && !s.miss.length;
  if (auto) { patch(id, { done: true }, l); send("save", { lap: l, item: id, done: true }).catch(() => {}); }
  if (lap === l) { renderCard(id); if (auto) celebrate(before); else if (s.p.done && s.counted) burst(80); }
  if (errs.length) toast(errs[0] + (errs.length > 1 ? ` (and ${errs.length - 1} more)` : ""));
  else if (auto) toast("Proof added and checked off!");
  else toast(`${plural(ok, "file")} added.`);
}

/* ---------- Photo viewer ---------- */
const V = $("#viewer");
let cur = null;
const order = () => shown().flatMap((it) => mediaOf(it.id));
function showMedia(id) {
  const list = order(), n = list.findIndex((m) => m.id === id);
  if (n < 0) return V.close();
  cur = id;
  const m = list[n], it = item(m.item_id), s = status(it);
  V.innerHTML = `<div class="v-top"><p class="ttl">${isBonus(it.id) ? "★" : it.id + "."} ${esc(it.t)}</p><button class="btn ghost sm" data-close>Close</button></div>
    <div class="v-mid">${m.kind === "video" ? `<video src="${esc(m.url)}" controls autoplay playsinline></video>` : `<img src="${esc(m.url)}" alt="Proof for ${esc(it.t)}">`}
      ${list.length > 1 ? `<button class="nav prev" data-step="-1" aria-label="Previous">‹</button><button class="nav next" data-step="1" aria-label="Next">›</button>` : ""}</div>
    <div class="v-bot"><span>${n + 1} of ${list.length}${s.p.companions.length ? ` · With ${s.p.companions.map(esc).join(", ")}` : ""}</span>${owner()
      ? `<button class="btn ghost sm" data-del="${m.id}">Delete</button>`
      : s.p.done ? `<button class="btn sm ${s.p.review === "approved" ? "green" : ""}" data-vcount="${it.id}">${s.p.review === "approved" ? "✓ Counted" : "Count it"}</button>` : ""}</div>`;
  const el = $(".v-mid>img,.v-mid>video", V);
  el.onerror = () => { el.outerHTML = `<p class="v-err">This ${m.kind === "video" ? "video" : "photo"} won’t play in this browser. <a href="${esc(m.url)}" target="_blank" rel="noopener">Open it on its own</a>, or refresh the page.</p>`; };
  if (!V.open) V.showModal();
}
const step = (d) => { const l = order(), n = l.findIndex((m) => m.id === cur); if (n >= 0) showMedia(l[(n + d + l.length) % l.length].id); };
V.addEventListener("close", () => { V.innerHTML = ""; });
V.addEventListener("keydown", (e) => {
  if (e.target.tagName === "VIDEO") return;
  if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1);
});
V.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return e.target.classList.contains("v-mid") && V.close();
  if ("close" in b.dataset) V.close();
  if (b.dataset.step) { step(+b.dataset.step); $(`[data-step="${b.dataset.step}"]`, V)?.focus(); }
  if (b.dataset.vcount) { const on = prog(b.dataset.vcount).review === "approved"; review(b.dataset.vcount, on ? null : "approved"); showMedia(cur); }
  if (b.dataset.del) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to delete"; return; }
    const m = S.media.find((x) => x.id === b.dataset.del);
    b.disabled = true;
    try { await send("remove", { id: m.id }); S.media = S.media.filter((x) => x !== m); V.close(); renderCard(m.item_id); toast("Deleted."); } catch { b.disabled = false; }
  }
});

/* ---------- Sharing ---------- */
const judgeLink = () => `${location.origin}${location.pathname}#${S.judgeCode}`;
function openShare() {
  const d = $("#share");
  d.innerHTML = `<h2 id="share-h">Share with ${esc(S.judge)}</h2><p>This link shows ${esc(S.judge)} everything and lets them count it up. It can’t change your checkmarks or photos. Anyone who has it can see your photos.</p>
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
document.addEventListener("click", (e) => { picking = e.target.matches?.("input[type=file]") ? Date.now() : 0; }, true);
document.addEventListener("cancel", (e) => { if (e.target.matches?.("input[type=file]")) picking = 0; }, true);
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button,[data-orn]");
  if (!b || !S || b.closest("dialog")) return;
  const d = b.dataset, id = b.closest("[data-id]")?.dataset.id;
  if (d.orn) return jump(d.orn);
  if (d.view) return showMedia(d.view);
  if (d.tab) { view = d.tab; asking = null; render(); if ("go" in d || scrollY > $("#app").offsetTop) $("#app").scrollIntoView(); return; }
  if (d.lap) { lap = +d.lap; asking = null; return render(); }
  if (d.filter) { filter = d.filter; return render(); }
  if ("share" in d) return openShare();
  if ("print" in d) return print();
  if ("copy" in d) { try { await navigator.clipboard.writeText(asText()); toast("Tally copied."); } catch { toast("Your browser blocked copying. Try Print instead."); } return; }
  if ("music" in d) { chrome.music = toggleMusic(); b.textContent = chrome.music ? "Stop the music" : "Play Jingle Bells"; b.setAttribute("aria-pressed", chrome.music); return; }
  if (d.who) {
    const had = prog(id).companions, companions = had.includes(d.who) ? had.filter((x) => x !== d.who) : [...had, d.who];
    patch(id, { companions }); renderCard(id);
    return void send("save", { lap, item: id, companions }).catch(() => {});
  }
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
  if (d.files) { picking = 0; addFiles(d.files, t.files); }
  if (d.note) { patch(d.note, { note: t.value }); send("save", { lap, item: d.note, note: t.value }).then(() => toast("Note saved.")).catch(() => {}); }
});
document.addEventListener("toggle", (e) => {
  const id = e.target.dataset?.det;
  if (id) open[e.target.open ? "add" : "delete"](id);
}, true);
const dropCard = (e) => S && owner() && [...(e.dataTransfer?.types || [])].includes("Files") ? e.target.closest?.(".card") : null;
const clearDrop = () => document.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop"));
document.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); clearDrop(); dropCard(e)?.classList.add("drop"); });
document.addEventListener("drop", (e) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); const c = dropCard(e); clearDrop(); if (c) addFiles(c.dataset.id, e.dataTransfer.files); });
addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });

/* ---------- Start ---------- */
const shape = (d) => JSON.stringify([d.progress.map((p) => [p.lap, p.item_id, p.done, p.note, [...p.companions].sort(), p.review, p.review_note].join("|")).sort(), d.media.map((m) => [m.id, m.url])]);
async function refresh(force) {
  if (!S || Date.now() - picking < 6e5 || (!force && (busy || document.hidden))) return;
  const mark = edits;
  try {
    const d = steadyUrls(await api("load"));
    const typing = document.activeElement?.matches("textarea,input:not([type=checkbox]):not([type=file])");
    if (mark !== edits || busy || picking || (typing && !force) || (!force && shape(d) === shape(S))) return;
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
  try { S = steadyUrls(await api("load")); } catch (e) {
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
