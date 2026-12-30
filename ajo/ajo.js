/* A live Ajo group in the browser, for members without the app. The same rules as live_ajo.py in the app:
   https://github.com/ovielinton-cpu/fmn-housing-calc
   The key stands behind the # of the link. A browser never sends that part to a server, so what this page fetches
   stays locked everywhere but here. */
"use strict";
const PLACE = "https://linton-live-default-rtdb.europe-west1.firebasedatabase.app/";
const PLAY = "https://play.google.com/store/apps/details?id=com.linton.naira_finance_hub";
const PRIVACY = "https://ovielinton-cpu.github.io/fmn-housing-calc/privacy.html";
const RECEIPT = 105000, TITLES = new Set(["mr", "mrs", "ms", "miss", "dr", "chief", "alhaji", "alhaja", "hajia", "engr", "pastor", "prof", "sir", "madam", "mama", "papa", "uncle", "aunty", "auntie", "bro", "sis", "oga", "elder", "deacon"]);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, android = /Android/i.test(navigator.userAgent), iphone = /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform);
const text = new TextEncoder(), $ = id => document.getElementById(id), pause = s => new Promise(r => setTimeout(r, s * 1000));

/* ---- the lock */
const short = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const long = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const stamper = async secret => { const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return async data => new Uint8Array(await crypto.subtle.sign("HMAC", key, data)); };
const mac = async (secret, data) => (await stamper(secret))(data);
const part = (key, what) => mac(text.encode(key), text.encode("linton live ajo: " + what));

async function mixed(secret, nonce, data) {
  const stamp = await stamper(secret), out = new Uint8Array(data.length), jobs = [];
  for (let n = 0; n * 32 < data.length; n++) jobs.push(stamp(join(nonce, new Uint8Array([n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]))));
  (await Promise.all(jobs)).forEach((s, n) => { for (let i = 0, at = n * 32; i < 32 && at < data.length; i++, at++) out[at] = data[at] ^ s[i]; });
  return out;
}
async function close(lock, seal, kind, data) {
  const nonce = crypto.getRandomValues(new Uint8Array(12)), body = await mixed(lock, nonce, data);
  return join(nonce, body, (await mac(seal, join(text.encode(kind + "|"), nonce, body))).subarray(0, 16));
}
async function open(lock, seal, kind, raw) {
  const nonce = raw.subarray(0, 12), body = raw.subarray(12, -16), mark = raw.subarray(-16), right = (await mac(seal, join(text.encode(kind + "|"), nonce, body))).subarray(0, 16);
  let off = raw.length < 29 ? 1 : 0;
  for (let i = 0; i < 16; i++) off |= mark[i] ^ right[i];
  if (off) throw new Error("the seal is broken");
  return mixed(lock, nonce, body);
}
async function unlock(key, kind, words) {
  const raw = long(words);
  if (raw[0] !== 1) throw new Error("another kind");
  return JSON.parse(new TextDecoder().decode(await inflate(await open(await part(key, "lock"), await part(key, "seal"), kind, raw.subarray(1)))));
}
async function lock(key, kind, value) {
  return short(join(new Uint8Array([1]), await close(await part(key, "lock"), await part(key, "seal"), kind, stored(text.encode(JSON.stringify(value))))));
}
/* zlib, without making it smaller: what a page has to say is short */
function stored(data) {
  let a = 1, b = 0; const out = [new Uint8Array([0x78, 0x01])];
  for (const c of data) { a = (a + c) % 65521; b = (b + a) % 65521; }
  for (let at = 0; at < data.length || at === 0; at += 65535) { const n = Math.min(65535, data.length - at); out.push(new Uint8Array([at + n >= data.length ? 1 : 0, n & 255, n >> 8, ~n & 255, ~n >> 8 & 255]), data.subarray(at, at + n)); }
  return join(...out, new Uint8Array([b >> 8, b & 255, a >> 8, a & 255]));
}
async function inflate(data) {
  if (window.DecompressionStream) {
    try { return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()); } catch (e) { /* then by hand */ }
  }
  return unzip(data);
}
/* RFC 1950 and 1951, for older browsers */
function unzip(data) {
  let at = 2, bit = 0, hold = 0; const out = [];
  const bits = n => { while (bit < n) { hold |= data[at++] << bit; bit += 8; } const v = hold & (1 << n) - 1; hold >>>= n; bit -= n; return v; };
  const tree = lengths => { const count = new Array(16).fill(0), start = new Array(16).fill(0), signs = []; for (const l of lengths) count[l]++; count[0] = 0; for (let i = 1; i < 16; i++) start[i] = start[i - 1] + count[i - 1]; lengths.forEach((l, s) => { if (l) signs[start[l]++] = s; }); return { count, signs }; };
  const next = t => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = t.count[l]; if (code - n < first) return t.signs[index + code - first]; index += n; first = first + n << 1; code <<= 1; } throw new Error("damaged"); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  for (let last = 0; !last;) {
    last = bits(1); const kind = bits(2);
    if (kind === 0) { hold = bit = 0; const n = data[at] | data[at + 1] << 8; at += 4; for (let i = 0; i < n; i++) out.push(data[at++]); continue; }
    let words, far;
    if (kind === 1) { words = tree([...Array(288)].map((_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); far = tree(new Array(30).fill(5)); }
    else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0), order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], all = [];
      for (let i = 0; i < nc; i++) cl[order[i]] = bits(3);
      const ct = tree(cl);
      while (all.length < nl + nd) { const s = next(ct); if (s < 16) all.push(s); else { const v = s === 16 ? all[all.length - 1] : 0, n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); for (let i = 0; i < n; i++) all.push(v); } }
      words = tree(all.slice(0, nl)); far = tree(all.slice(nl));
    }
    for (;;) { const s = next(words); if (s < 256) out.push(s); else if (s === 256) break; else { const n = LB[s - 257] + bits(LX[s - 257]), d = next(far), back = DB[d] + bits(DX[d]); for (let i = 0; i < n; i++) out.push(out[out.length - back]); } if (out.length > 4e6) throw new Error("too much"); }
  }
  return new Uint8Array(out);
}
/* a receipt is locked for the admin alone: X25519, RFC 7748 */
const P = (1n << 255n) - 19n, mod = x => ((x % P) + P) % P, NINE = Uint8Array.from([9, ...new Array(31).fill(0)]);
const number = b => b.reduceRight((n, c) => n << 8n | BigInt(c), 0n), bytes = n => Uint8Array.from({ length: 32 }, (_, i) => Number(n >> BigInt(8 * i) & 255n));
function meet(secret, point) {
  const k = Uint8Array.from(secret); k[0] &= 248; k[31] = k[31] & 127 | 64;
  const K = number(k), x1 = number(point) & (1n << 255n) - 1n; let x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, swap = 0n;
  for (let t = 254n; t >= 0n; t--) {
    const b = K >> t & 1n; if (swap !== b) { [x2, x3, z2, z3] = [x3, x2, z3, z2]; } swap = b;
    const A = x2 + z2, B = x2 - z2, AA = mod(A * A), BB = mod(B * B), E = AA - BB, DA = mod((x3 - z3) * A), CB = mod((x3 + z3) * B);
    x3 = mod((DA + CB) ** 2n); z3 = mod(x1 * mod((DA - CB) ** 2n)); x2 = mod(AA * BB); z2 = mod(E * (AA + 121665n * E));
  }
  if (swap) { x2 = x3; z2 = z3; }
  let r = 1n, b = mod(z2), e = P - 2n; while (e) { if (e & 1n) r = mod(r * b); b = mod(b * b); e >>= 1n; }
  return bytes(mod(x2 * r));
}
async function lockReceipt(door, picture) {
  const once = crypto.getRandomValues(new Uint8Array(32)), mine = meet(once, NINE), theirs = long(door), key = await mac(meet(once, theirs), join(text.encode("linton live ajo: receipt"), mine, theirs));
  return short(join(new Uint8Array([2]), mine, await close(await mac(key, text.encode("lock")), await mac(key, text.encode("seal")), "r", picture)));
}

/* ---- the group, taken in with care: only what this page knows, in the right form */
const say = (x, most = 60) => typeof x === "string" || typeof x === "number" ? String(x).split(/\s+/).filter(Boolean).join(" ").slice(0, most) : "";
const amount = x => Number.isFinite(+x) && +x >= 0 && +x < 1e12 ? +x : 0, names = x => Array.isArray(x) ? x.slice(0, 200).map(n => say(n)).filter(Boolean) : [];
function clean(got) {
  const g = got.group || {}, order = names(g.order), out = { name: say(g.name), members: names(g.members), order, each: amount(g.contribution_amount), rules: typeof g.rules === "string" ? g.rules.slice(0, 2000) : "", every: g.every, currency: say(g.currency, 3), front: say(got.front, 8) || say(g.currency, 3) + " ", spaced: /\s$/.test(got.front || " "), circle: say(got.circle, 20) || "Ajo", door: say(got.door), must: got.must === true };
  out.round = Math.max(1, Math.min(Math.trunc(amount(g.current_round)) || 1, order.length + 1));
  const paid = (g.payments || {})[out.round] || {}; out.paid = new Set(order.filter(m => paid[m] === true));
  out.planets = {}; order.concat(out.members).forEach((m, i) => { const k = (g.planets || {})[m]; out.planets[m] = Number.isInteger(k) && k >= 0 && k < 12 ? k : i % 12; });
  out.history = (Array.isArray(g.history) ? g.history.slice(0, 200) : []).map(h => ({ round: Math.trunc(amount(h.round)), collector: say(h.collector), amount: amount(h.amount), skipped: h.skipped === true, date: day(h.date) }));
  out.dates = order.map((_, i) => { const d = Array.isArray(g.round_dates) && day(g.round_dates[i]); if (d) return d; const m = Array.isArray(g.round_months) && /^(\d{4})-(\d\d)$/.exec(g.round_months[i] || ""); return m && g.due_day ? new Date(+m[1], +m[2] - 1, Math.min(+g.due_day, new Date(+m[1], +m[2], 0).getDate())) : null; });
  out.months = order.map((_, i) => { const m = Array.isArray(g.round_months) && /^(\d{4})-(\d\d)$/.exec(g.round_months[i] || ""); return m ? new Date(+m[1], +m[2] - 1, 1) : null; });
  out.accounts = {}; for (const m of order) { const a = (g.accounts || {})[m] || (g.accounts || {})[m.replace(/ \(\d+\)$/, "")]; if (a && say(a.number, 40)) out.accounts[m] = { number: say(a.number, 40), bank: say(a.bank, 40), name: say(a.name) }; }
  out.first = day(g.pending_due_date); out.updated = say(g.updated_at, 25); out.draw = drawing(got.draw);
  return out;
}
const day = x => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(x || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
function drawing(d) {
  if (!d || !Array.isArray(d.names) || !Number.isFinite(d.at)) return null;
  const list = names(d.names), out = { id: say(d.id, 12), at: d.at, names: list };
  if (!Array.isArray(d.given)) return out;
  const n = list.length, given = d.given.map(Number), times = Array.isArray(d.times) ? d.times.map(t => [+t[0], +t[1]]) : [];
  if (given.length !== n || new Set(given).size !== n || given.some(k => !(k >= 0 && k < n)) || times.length !== n || !Array.isArray(d.labels) || !Array.isArray(d.kinds)) return null;
  return { ...out, given, times, labels: d.labels.map(l => say(l, 40)), kinds: d.kinds.map(k => Math.max(0, Math.min(11, k | 0))), amount: say(d.amount, 40), when: say(d.when, 40) };
}

/* ---- words */
const money = (g, v) => { const whole = Math.abs(v - Math.round(v)) < .005; return g.front + (g.spaced ? " " : "") + v.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }); };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const label = (g, i) => g.every !== "week" && g.every !== "2weeks" && g.months[i] ? MONTHS[g.months[i].getMonth()] + " " + g.months[i].getFullYear() : g.dates[i] ? g.dates[i].getDate() + " " + MONTHS[g.dates[i].getMonth()].slice(0, 3) + " " + g.dates[i].getFullYear() : "";
const inWords = list => list.length > 3 ? `${list.slice(0, 2).join(", ")} and ${list.length - 2} more` : list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0] || "";
const hour = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const when = d => d.toDateString() === new Date().toDateString() ? hour(d) : `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}, ${hour(d)}`;
const first = name => { const w = name.replace(/\./g, " ").split(" ").filter(Boolean), f = w.find(x => !TITLES.has(x.toLowerCase())) || w[0] || "?"; return f.length > 9 ? f.slice(0, 8) + "." : f; };
const local = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };

/* ---- the screen */
function h(tag, more = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(more)) if (v === null || v === undefined || v === false) continue; else if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "style") Object.assign(e.style, v); else e.setAttribute(k, v === true ? "" : v);
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}
const planet = (k, size) => h("img", { src: `img/p${k}.webp`, width: size, height: size, alt: "" });
let toastEnds; function toast(words, seconds = 5) { const t = $("toast"); t.textContent = words; t.classList.add("on"); clearTimeout(toastEnds); toastEnds = setTimeout(() => t.classList.remove("on"), seconds * 1000); }
function ask(title, ...kids) { const w = $("window"); w.replaceChildren(h("div", { class: "stack" }, h("h1", { tabindex: "-1", autofocus: true }, title), ...kids)); if (!w.open) w.showModal(); w.querySelector("h1").focus(); return w; }
const shut = () => $("window").close();

const state = { key: null, at: null, v: null, group: null, me: { dev: "", me: null, paid: {}, slip: {}, told: "" }, off: false, over: false, seen: 0, moved: Date.now(), clock: 0, ring: null, show: null, watched: "" };
const remember = () => { try { localStorage.setItem("ajo:" + state.at, JSON.stringify(state.me)); } catch (e) { /* a private window: for this time only */ } };

async function get(path) { const a = await fetch(`${PLACE}${path}.json`, { cache: "no-store", credentials: "omit" }); if (!a.ok) throw new Error(a.status); return a.json(); }
async function put(path, value) { const a = await fetch(`${PLACE}${path}.json?print=silent`, { method: value === null ? "DELETE" : "PUT", body: value === null ? undefined : JSON.stringify(value), credentials: "omit" }); if (!a.ok) throw new Error(a.status); }

/* the ring: the members as planets, the one who collects under the crown */
class Ring {
  constructor(list, kinds) {
    this.box = h("div", { class: "ring" }, h("div", { class: "galaxy" }, h("img", { src: "img/galaxy.webp", alt: "" })), this.core = h("div", { class: "core" }), this.crown = h("img", { class: "crown", src: "img/crown.webp", alt: "" }));
    this.turn = 0; this.set(list, kinds); addEventListener("resize", () => this.lay());
  }
  set(list, kinds) {
    (this.all || []).forEach(p => p.box.remove());
    this.all = list.slice(0, 24).map((name, i) => { const tick = h("em", {}, "✓"), box = h("div", { class: "planet" }, h("img", { src: `img/p${kinds[i]}.webp`, alt: "" }), h("span", {}, first(name)), tick); this.box.append(box); return { name, box, tick, place: i }; });
    this.shown = this.all.slice(); this.lay();
  }
  lay() {
    const wide = this.box.clientWidth || 360, high = this.box.clientHeight || wide * 1.1, n = Math.max(1, this.shown.length), R = Math.min(wide * .39, high * .355), size = Math.max(30, Math.min(66, 2.1 * R * Math.sin(Math.PI / Math.max(3, n)) * .72));
    this.shown.forEach((p, i) => {
      const a = 2 * Math.PI * (i / n) + this.turn, x = wide / 2 + R * Math.sin(a), y = high * .515 - R * Math.cos(a), s = size * (p.large || 1), img = p.box.firstChild;
      img.width = img.height = Math.round(s); p.box.style.width = "88px"; p.box.style.transform = `translate(${(x - 44).toFixed(1)}px, ${(y - s / 2).toFixed(1)}px)`; p.box.lastChild.previousSibling.style.fontSize = n > 14 ? "10px" : "12px";
    });
    const c = Math.max(34, size * .72); this.crown.style.width = c + "px"; this.crown.style.top = Math.max(0, high * .515 - R - size / 2 - c * .78) + "px";
  }
  paint(g) { this.all.forEach(p => { const paid = g.paid.has(p.name), first = p.name === g.order[g.round - 1]; p.tick.hidden = !paid || first; p.box.classList.toggle("owes", !!g.order.length && !paid && !first); }); }
  /* turns until this one is under the crown */
  async spin(name, seconds, rounds = 1) {
    const i = this.shown.findIndex(p => p.name === name); if (i < 0) return;
    const from = this.turn, full = 2 * Math.PI; let to = -full * i / this.shown.length; while (to > from - full * (rounds - .5)) to -= full;
    if (calm || seconds <= 0) { this.turn = to % full; this.lay(); return; }
    const began = performance.now();
    await new Promise(done => { const step = now => { const t = Math.min(1, (now - began) / seconds / 1000); this.turn = from + (to - from) * (1 - (1 - t) ** 3); this.lay(); if (t < 1) requestAnimationFrame(step); else { this.turn = to % full; done(); } }; requestAnimationFrame(step); });
  }
  drop(name) { const i = this.shown.findIndex(p => p.name === name); if (i < 0) return; this.shown[i].box.remove(); this.shown.splice(i, 1); this.turn = -2 * Math.PI * (i % Math.max(1, this.shown.length)) / Math.max(1, this.shown.length); this.lay(); }
}

function header(g) {
  return h("header", {}, h("img", { src: "img/logo.jpg", alt: "" }), h("div", { class: "grow" }, h("div", { class: "app" }, "Linton Finance Hub"), h("h1", {}, g ? g.name : `Live Ajo`)),
    g && h("span", { class: "live" + (state.off || state.over ? " off" : "") }, h("i"), state.over ? "ENDED" : state.off ? "OFFLINE" : "LIVE"));
}

function mine(g) {
  const { me, paid, slip } = state.me, everybody = g.order.length ? g.order : g.members;
  if (state.over || !everybody.length) return null;
  if (me === null || me && !everybody.includes(me)) return h("section", { class: "pane" }, h("div", { class: "big" }, "Which one are you?"), h("p", { class: "soft" }, "Then this page shows your own turn, and you can tell the admin when you have paid."), h("button", { class: "gold", onclick: () => who(g) }, "Choose my name"));
  if (!me || !g.order.length || g.round > g.order.length) return null;
  const collector = g.order[g.round - 1], at = g.order.indexOf(me) + 1, face = planet(g.planets[me], 48), pot = money(g, g.each * g.order.length), row = (title, sub, colour, ...more) => h("section", { class: "pane" }, h("div", { class: "row" }, face, h("div", { class: "grow" }, h("div", { class: "big " + colour }, title), h("div", { class: "soft" }, sub))), ...more);
  if (me === collector) return row(`${me}, it is your turn!`, `You collect ${pot} now. ${g.paid.size} of ${g.order.length - 1} have paid so far.`, "gold");
  if (g.paid.has(me)) return row("You have paid for this round", at > g.round ? `You collect ${pot} in round ${at}${label(g, at - 1) ? ", " + label(g, at - 1) : ""}.` : "Thank you!", "green");
  if (paid[g.round]) return row("Waiting for the admin", state.me.told ? `You told the admin, ${when(new Date(paid[g.round]))}${slip[g.round] ? ", with your receipt" : ""}. The tick comes when the admin has seen the money.` : state.off ? "The admin gets it as soon as there is internet." : "Telling the admin...", "orange",
    h("button", { class: "quiet", onclick: () => { delete paid[g.round]; delete slip[g.round]; tell(); } }, "I have not paid yet"));
  const due = g.dates[g.round - 1];
  return row(`You pay ${money(g, g.each)} this round`, `${collector} collects.${due ? ` Due ${DAYS[due.getDay()]}, ${due.getDate()} ${MONTHS[due.getMonth()]}.` : ""}`, "", account(g, collector), g.accounts[collector] && h("p", { class: "soft" }, "Check the name in your bank app before you send."), h("button", { onclick: () => havePaid(g) }, "I have paid"));
}

/* where the money goes */
function account(g, name) {
  const a = g.accounts[name]; if (!a) return null;
  return h("div", { class: "row account" }, h("div", { class: "grow" }, h("div", { class: "nr" }, a.number), h("div", { class: "soft" }, [a.bank, a.name].filter(Boolean).join(", "))),
    h("button", { class: "gold copy", onclick: async () => { try { await navigator.clipboard.writeText(a.number); toast(`${a.number} is copied. Paste it in your bank app.`); } catch (e) { toast(`Could not copy it. The number is ${a.number}`, 9); } } }, "Copy"));
}

function countdown(g) {
  const d = g.draw; if (!d || d.given || g.order.length) return null;
  const at = new Date(d.at - state.clock), left = h("div", { class: "count", id: "left" }, "");
  return h("section", { class: "pane" }, h("div", { class: "big gold" }, `The draw is ${at.toDateString() === new Date().toDateString() ? "at " + hour(at) : "on " + when(at)}`), left, h("p", { class: "soft", id: "leftwords", style: { textAlign: "center" } }, "Stay on this page: it begins by itself, on all phones at the same moment."));
}

/* a draw that everybody saw, before the admin's phone has sent the group with its order */
const drawn = g => !g.order.length && g.draw && g.draw.given && now() > g.draw.at + g.draw.times[g.draw.times.length - 1][1] * 1000;

/* is there a card with "You pay" on the page? then the account stands there */
const asks = g => { const me = state.me.me; return !state.over && me && g.order.includes(me) && me !== g.order[g.round - 1] && !g.paid.has(me) && !state.me.paid[g.round]; };

function people(g) {
  const collector = g.order[g.round - 1], late = g.order.filter(m => m !== collector && !g.paid.has(m)), done = g.order.filter(m => g.paid.has(m) && m !== collector);
  const line = (m, on) => h("li", {}, h("span", { class: "tick" + (on ? " on" : "") }, on ? "✓" : ""), planet(g.planets[m], 30), h("span", { class: "grow" }, m, h("small", {}, (i => i >= g.round ? "Collects " + (label(g, i) || "in round " + (i + 1)) : "Collected in round " + (i + 1))(g.order.indexOf(m)))));
  return h("section", { class: "pane" }, h("h2", { class: late.length ? "bad" : "green" }, late.length ? `Yet to pay (${late.length})` : "Everyone has paid!"), late.length && h("ul", {}, late.map(m => line(m, false))), done.length && h("h2", { class: "green" }, `Paid (${done.length})`), done.length && h("ul", {}, done.map(m => line(m, true))));
}

function paint() {
  const g = state.group, page = $("page");
  if (!g || state.show) return;
  document.title = g.name + " - Linton Finance Hub";
  const parts = [header(g)], running = g.order.length && g.round <= g.order.length, collector = g.order[g.round - 1];
  if (state.over) parts.push(h("section", { class: "pane" }, h("p", {}, "This link does not work any more. Ask your admin for the new one.")));
  parts.push(countdown(g), mine(g));
  const list = g.order.length ? g.order : g.members;
  if (list.length > 1) {
    const sign = list.join("|");
    if (!state.ring || state.ring.sign !== sign) { state.ring = new Ring(list, list.map(m => g.planets[m])); state.ring.sign = sign; state.ring.under = null; }
    const ring = state.ring, due = running && g.dates[g.round - 1], days = due ? Math.round((due - new Date(new Date().toDateString())) / 864e5) : null;
    ring.core.replaceChildren(...(running ? [h("span", { class: "soft" }, `Round ${g.round} of ${g.order.length}`), h("b", {}, money(g, g.each * g.order.length)), h("span", { class: "gold" }, `${first(collector)} collects`)] : g.order.length ? [h("b", {}, "🎉"), h("span", {}, "All rounds are over")] : [h("span", { class: "soft" }, `${g.members.length} members`), h("b", {}, money(g, g.each * g.members.length)), h("span", { class: "gold" }, "each round")]));
    ring.crown.hidden = !running; parts.push(ring.box); ring.paint(g);
    if (running) {
      parts.push(h("section", { class: "pane" }, h("div", { class: "row" }, h("span", { class: "grow" }, h("b", {}, `${g.paid.size} of ${g.order.length - 1} have paid`)), h("span", { class: "soft" }, `${money(g, g.each * (g.paid.size + 1))} in so far`)), h("div", { class: "bar" }, h("i", { style: { width: `${100 * g.paid.size / Math.max(1, g.order.length - 1)}%` } })), !asks(g) && account(g, collector),
        due && h("div", { class: days <= 0 ? "bad" : days <= 7 ? "orange" : "green" }, `${days < 0 ? `${-days} day${days === -1 ? "" : "s"} late` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `${days} days left`}: ${DAYS[due.getDay()]}, ${due.getDate()} ${MONTHS[due.getMonth()]}`)), people(g));
    } else if (drawn(g)) parts.push(h("section", { class: "pane" }, h("h2", { class: "gold" }, "The order is set"), h("ul", {}, g.draw.given.map((k, i) => h("li", {}, h("b", { class: "gold" }, String(i + 1)), planet(g.draw.kinds[k], 30), h("span", { class: "grow" }, g.draw.names[k], h("small", {}, g.draw.labels[i]))))), h("p", { class: "soft" }, "The rest comes as soon as the admin's phone is online again.")));
    else if (!g.order.length) parts.push(h("section", { class: "pane" }, h("h2", {}, "The order is not set yet"), h("p", { class: "soft" }, `Each member pays ${money(g, g.each)}.${g.first ? ` The first payment is due on ${g.first.getDate()} ${MONTHS[g.first.getMonth()]}.` : ""}`), h("ul", {}, g.members.map(m => h("li", {}, planet(g.planets[m], 30), h("span", { class: "grow" }, m))))));
  }
  const over = g.history.filter(x => !x.skipped);
  if (over.length) parts.push(h("section", { class: "pane" }, h("h2", {}, `Already collected (${over.length})`), h("ul", {}, over.map(x => h("li", {}, planet(g.planets[x.collector] ?? 0, 30), h("span", { class: "grow" }, x.collector, h("small", {}, `Round ${x.round}`)), h("span", { class: "gold" }, money(g, x.amount)))))));
  if (g.rules) parts.push(h("section", { class: "pane" }, h("h2", {}, "Rules"), h("p", { class: "soft", style: { whiteSpace: "pre-wrap" } }, g.rules)));
  parts.push(app(g)); page.replaceChildren(...parts.filter(Boolean)); if (state.ring) { state.ring.lay(); if (running && state.ring.under !== collector) { state.ring.spin(collector, state.ring.under ? 2.6 : 0, 2); state.ring.under = collector; } }
  tick();
}

function app(g) {
  const { me } = state.me, change = !state.over && me !== null && h("button", { class: "quiet", onclick: () => who(g) }, me ? `You are ${me}. Change` : "You only look on. Change");
  const deep = `intent://ajo/${state.key}#Intent;scheme=lintonhub;S.browser_fallback_url=${encodeURIComponent(PLAY)};end`;
  return h("footer", {}, android && h("a", { class: "button gold", href: deep }, "Open in the app"), android && h("a", { class: "button", href: PLAY, style: { background: "#5b2a9a" } }, "Get the app on Google Play"),
    iphone && h("a", { class: "button", href: "../hub/", style: { background: "#5b2a9a" } }, "Start a group of your own"),
    h("div", {}, android ? "In the app you also see it without internet, and it reminds you when a payment is due." : iphone ? navigator.standalone ? "This page keeps itself up to date." : "On an iPhone this page is all you need. To keep it like an app: tap the Share sign (or ⋯ and Share), then “Add to Home Screen”." : "On an Android phone you can open this group in the app too."), change,
    h("div", {}, "This group is locked: only people with the link can read it. ", h("a", { href: PRIVACY }, "Privacy"), ". ", h("a", { href: `mailto:ovielinton@gmail.com?subject=${encodeURIComponent("Report a live group")}&body=${encodeURIComponent(`I want to report the live group with the number ${state.at}.\n\nWhat is wrong with it:\n`)}` }, "Report this group")));
}

/* ---- telling the admin */
function who(g) {
  const pick = name => () => { if (state.me.me !== name) { state.me.me = name; state.me.paid = {}; state.me.slip = {}; } shut(); tell(); toast(name ? `Welcome, ${name}!` : "You look on."); };
  ask("Which one are you?", h("p", { class: "soft" }, `Tap your name in ${g.name}. The admin sees that you are in.`), ...(g.order.length ? g.order : g.members).map(m => h("button", { class: "pick", onclick: pick(m) }, planet(g.planets[m], 34), m)), h("button", { class: "quiet", onclick: pick("") }, "I only look on"));
}
function havePaid(g) {
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => { const picture = file.files[0] && await small(file.files[0]).catch(() => null); if (!file.files[0]) return; if (!picture) { toast("This file can't be used. Take a screenshot of your receipt, and choose that."); return; } send(g, picture); } });
  ask(`You have paid ${money(g, g.each)}`, h("p", { class: "soft" }, g.must ? "Your admin wants to see a receipt." : "A receipt helps the admin to find your money."), file, g.door && h("button", { onclick: () => file.click(), style: { background: "#1e88e5" } }, "Add the receipt"), g.door && h("p", { class: "soft" }, "A screenshot or a photo of the transfer. Only the admin can open it."),
    (!g.must || !g.door) && h("button", { onclick: () => { state.me.paid[g.round] = local(); delete state.me.slip[g.round]; shut(); tell(); } }, "Without a receipt"), h("button", { class: "quiet", onclick: shut }, "Cancel"));
}
function send(g, picture) {
  const url = URL.createObjectURL(new Blob([picture], { type: "image/jpeg" })), go = h("button", { onclick: async () => {
    go.disabled = true; go.textContent = "Sending...";
    try { await put(`r/${state.at}/${state.me.dev}`, { t: { ".sv": "timestamp" }, d: await lockReceipt(g.door, picture) }); } catch (e) { go.disabled = false; go.textContent = "Send"; toast("No internet just now. Please try again."); return; }
    state.me.paid[g.round] = local(); state.me.slip[g.round] = local(); shut(); tell();
  } }, "Send");
  ask("Send this receipt?", h("img", { class: "shot", src: url, alt: "Your receipt" }), h("p", { class: "soft" }, "Only the admin can open it. When your payment is confirmed, it is deleted from the internet."), go, h("button", { class: "quiet", onclick: () => havePaid(g) }, "Another one"));
}
async function small(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode();
  for (const [longest, quality] of [[1600, .62], [1600, .46], [1400, .4], [1200, .36], [1000, .32], [800, .28]]) {
    const zoom = Math.min(1, longest * .75 / img.naturalWidth, longest / img.naturalHeight), c = h("canvas", { width: Math.round(img.naturalWidth * zoom), height: Math.round(img.naturalHeight * zoom) }), pen = c.getContext("2d");
    pen.fillStyle = "#fff"; pen.fillRect(0, 0, c.width, c.height); pen.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", quality)); if (blob && blob.size <= RECEIPT) { URL.revokeObjectURL(url); return new Uint8Array(await blob.arrayBuffer()); }
  }
  return null;
}
async function tell() {
  const { me, paid, slip, dev } = state.me, last = o => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] - b[0]).slice(-3));
  state.me.told = ""; remember(); state.moved = Date.now(); paint();
  if (me === null) return;
  const note = { me, paid: last(paid), app: "web", ...(Object.keys(slip).length ? { slip: last(slip) } : {}) };
  try { await put(`m/${state.at}/${dev}`, { t: { ".sv": "timestamp" }, d: await lock(state.key, "m", note) }); state.me.told = "yes"; remember(); paint(); } catch (e) { state.off = true; paint(); }
}

/* ---- the draw, at the same moment on all phones */
const now = () => Date.now() + state.clock;
async function setClock() {
  try { const began = Date.now(), a = await fetch(`img/logo.jpg?now=${began}`, { method: "HEAD", cache: "no-store" }), d = Date.parse(a.headers.get("date")), off = d + 500 - (began + Date.now()) / 2; if (Number.isFinite(off) && !a.headers.get("age")) state.clock = Math.abs(off) > 1500 ? off : 0; } catch (e) { /* the phone's own clock */ }
}
function tick() {
  const g = state.group, box = $("left"); if (!g || !g.draw || !box) return;
  const s = Math.max(0, Math.ceil((g.draw.at - now()) / 1000)), z = n => String(n).padStart(2, "0");
  box.textContent = s >= 86400 ? `${Math.floor(s / 86400)} day${s >= 172800 ? "s" : ""}` : s >= 3600 ? `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}` : s ? `${z(Math.floor(s / 60))}:${z(s % 60)}` : "Now";
  if (!s) $("leftwords").textContent = "Waiting for the admin to begin...";
}
async function play(g, live) {
  const d = g.draw, page = $("page"), ring = new Ring(d.names, d.kinds), title = h("div", { class: "big", style: { textAlign: "center" } }, "Get ready!"), list = h("ul"), began = live ? d.at : now() + 1500, clock = () => (now() - began) / 1000;
  state.show = d.id; state.watched = d.id; ring.crown.hidden = false; ring.all.forEach(p => { p.tick.hidden = true; }); page.replaceChildren(header(g), h("section", { class: "pane" }, title), ring.box, h("section", { class: "pane" }, h("h2", { class: "gold" }, "The order"), list)); ring.lay(); scrollTo(0, 0);
  ring.core.replaceChildren(h("span", { class: "soft" }, "Everybody sees the same draw"));
  for (let k = 0; k < d.given.length; k++) {
    const [start, told] = d.times[k], name = d.names[d.given[k]], last = k === d.given.length - 1;
    while (clock() < start) await pause(Math.min(.1, start - clock()));
    if (clock() < told + 1) {
      title.textContent = last ? "And the last one" : `Who collects ${k + 1}${["st", "nd", "rd"][k] || "th"}?`; ring.core.replaceChildren(h("span", { class: "gold" }, d.labels[k]), h("b", {}, "?"));
      await ring.spin(name, Math.max(0, told - clock()), 3); ring.core.replaceChildren(h("span", { class: "soft" }, title.textContent), h("b", {}, name), h("span", { class: "gold" }, d.labels[k]));
    }
    list.append(h("li", {}, h("b", { class: "gold" }, String(k + 1)), planet(d.kinds[d.given[k]], 30), h("span", { class: "grow" }, name, h("small", {}, d.labels[k])))); list.lastChild.scrollIntoView({ block: "nearest" });
    const next = last ? told + 2 : d.times[k + 1][0] - .4; while (clock() < next) await pause(Math.min(.1, Math.max(.02, next - clock())));
    if (!last) ring.drop(name);
  }
  title.textContent = "The order is set"; scrollTo({ top: 0, behavior: "smooth" }); await pause(4); state.show = null; state.v = null; look();
}

/* ---- looking, as long as somebody looks at the page */
let busy = false, timer;
async function look() {
  clearTimeout(timer);
  if (busy || document.visibilityState !== "visible") return;
  busy = true;
  try {
    const v = await get(`a/${state.at}/v`);
    if (v === null) { if (!state.group) return nothing("This group is not live any more", "Ask your admin for a new link."); if (!state.over) { state.over = true; paint(); } }
    else if (v !== state.v || state.over || state.off) {
      if (v !== state.v) {
        const raw = await get(`a/${state.at}`); let got; try { got = await unlock(state.key, "a", raw.d); } catch (e) { return nothing("This link is damaged", "Ask your admin to send it again."); }
        const g = clean(got), old = state.group; state.group = g; state.v = v; state.moved = Date.now(); news(old, g);
        if (g.paid.has(state.me.me) && state.me.paid[g.round]) { delete state.me.paid[g.round]; delete state.me.slip[g.round]; remember(); setTimeout(tell, 50); }
      }
      state.off = state.over = false; paint();
      if (state.me.me !== null && !state.me.told) setTimeout(tell, 50);
    }
    const d = state.group && state.group.draw;
    if (d && d.given && !state.show && state.watched !== d.id && now() < d.at + d.times[d.times.length - 1][1] * 1000) play(state.group, true);
  } catch (e) { if (!state.off) { state.off = true; if (state.group) paint(); else nothing("No internet just now", "The group opens as soon as you are online.", true); } }
  finally {
    busy = false; const d = state.group && state.group.draw, near = d && !d.given && Math.abs(d.at - now()) < 30000;
    timer = setTimeout(look, near ? 1600 : Date.now() - state.moved < 180000 ? 5000 : 15000);
  }
}
function news(old, g) {
  if (!old || state.show) return; const me = state.me.me, whom = g.order[g.round - 1], had = old.accounts[whom], has = g.accounts[whom];
  if (had && has && (had.number !== has.number || had.bank !== has.bank)) { toast(`${whom}'s bank account was changed. Check the name before you send money.`, 9); return; }
  const came = g.order.filter(m => g.paid.has(m) && !old.paid.has(m));
  if (!old.order.length && g.order.length) toast(g.order.includes(me) ? `The order is set. You collect in round ${g.order.indexOf(me) + 1}.` : "The order is set.");
  else if (g.round > old.round && g.order.length) toast(g.round > g.order.length ? "All rounds are over." : g.order[g.round - 1] === me ? `Round ${g.round} begins: it is your turn to collect!` : `Round ${g.round} begins. ${g.order[g.round - 1]} collects.`);
  else if (g.round === old.round && came.length) toast(came.includes(me) ? "Your payment is confirmed." : `${inWords(came)} ${came.length === 1 ? "has" : "have"} paid.`);
}
function nothing(title, words, again) {
  $("page").replaceChildren(header(null), h("section", { class: "pane" }, h("div", { class: "big" }, title), h("p", { class: "soft" }, words), again && h("button", { onclick: () => look() }, "Try again")),
    h("section", { class: "pane" }, h("div", { class: "big gold" }, "Linton Finance Hub"), h("p", { class: "soft" }, "Run your own Ajo, susu, chama or tontine: the app draws the order, keeps count of who has paid, and shows it live to all members."), h("a", { class: "button gold", href: PLAY }, "Get the app on Google Play")));
}
async function begin() {
  clearTimeout(timer); const found = /^#([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(location.hash);
  if (!found) return nothing("This is where live groups open", "Ask the admin of your group for the link, and tap it in WhatsApp.");
  if (!window.crypto || !crypto.subtle || typeof BigInt === "undefined") return nothing("Your browser is too old for this page", "Please open the link in Chrome or in Safari.");
  Object.assign(state, { key: found[1], v: null, group: null, ring: null, show: null, over: false, off: false }); state.at = short((await part(state.key, "place")).subarray(0, 16));
  let kept = null; try { kept = JSON.parse(localStorage.getItem("ajo:" + state.at)); } catch (e) { /* nothing kept */ }
  const dev = () => { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; let s = ""; while (s.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && s.length < 12) s += A[b % 62]; return s; };
  state.me = kept && /^[A-Za-z0-9]{12}$/.test(kept.dev) ? { paid: {}, slip: {}, told: "", ...kept } : { dev: dev(), me: null, paid: {}, slip: {}, told: "" };
  setClock(); look();
}
addEventListener("hashchange", begin); document.addEventListener("visibilitychange", () => { state.moved = Date.now(); look(); }); addEventListener("online", look); setInterval(tick, 500);
begin();
