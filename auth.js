// ================= Game Arcade-account (Firebase): records en saves in de cloud =================
// Wordt geladen op de startpagina én in elke game. Startpagina: inlogscherm + samenvoegen.
// In games: alleen stil opslaan naar je account.
const firebaseConfig = {
  apiKey: 'AIzaSyAANDdhYuISmIhyN_lbiO_-7R3wCt9bQGA',
  authDomain: 'game-arcade-7f5a8.firebaseapp.com',
  projectId: 'game-arcade-7f5a8',
  storageBucket: 'game-arcade-7f5a8.firebasestorage.app',
  messagingSenderId: '780565589564',
  appId: '1:780565589564:web:1046aab17911e304e5dd39',
};
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const IS_HUB = !!document.getElementById('authGate');
const GUEST_KEY = 'ga_guest';
const ADMIN_UID = '31VKCKOiG2aeKpngX2R75Cv7YkY2';   // de beheerder (account-ID, geen e-mailadres)

// ---------- Laatst gespeeld (alleen in games) ----------
if (!IS_HUB) {
  const id = location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '').split('/').pop();
  if (id) {
    let r; try { r = JSON.parse(localStorage.getItem('arcade_recent')) || []; } catch (e) { r = []; }
    r = r.filter((x) => x.id !== id); r.unshift({ id, t: Date.now() });
    try { localStorage.setItem('arcade_recent', JSON.stringify(r.slice(0, 8))); } catch (e) { /* vol */ }
  }
}

// ---------- Opslag: verzamelen + slim samenvoegen (ook gebruikt door 'Records overzetten') ----------
const J = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const KEEP = /^(arcade_|tt2_)/;
const PURGE = /^arcade_(best_)?overval(_|$)/;          // verwijderde game (Robo Overval): overal opruimen
const SKIP = /^tt2_ghost|^arcade_settings$|^arcade_(best_)?overval(_|$)/;   // spookritten zijn te groot; instellingen horen bij het apparaat
// verwijderde games uit deze browser halen (ook uit 'laatst gespeeld', favorieten en wijzigtijden)
(() => {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && PURGE.test(k)) localStorage.removeItem(k); }
    const fix = (k, f) => { const v = J(localStorage.getItem(k)); if (v) { const n = f(v); if (JSON.stringify(n) !== JSON.stringify(v)) localStorage.setItem(k, JSON.stringify(n)); } };
    fix('arcade_recent', (r) => (Array.isArray(r) ? r.filter((x) => x && x.id !== 'overval') : r));
    fix('arcade_favs', (f) => (Array.isArray(f) ? f.filter((x) => x !== 'overval') : f));
    fix('arcade_mtimes', (m) => { const o = Object.assign({}, m); for (const k in o) if (PURGE.test(k)) delete o[k]; return o; });
  } catch (e) { /* geen opslag */ }
})();
const LOWER = ['arcade_mijnen_bests', 'arcade_sudoku_bests', 'arcade_memory_bests', 'arcade_moto_bests', 'arcade_moto2_bests', 'arcade_escape_bests', 'arcade_dief_bests'];
const HIGHER = ['arcade_td_bests', 'arcade_dief_stars'];
const pickObj = (a, b, better) => { const o = Object.assign({}, a); for (const k in b) if (o[k] == null || better(b[k], o[k])) o[k] = b[k]; return o; };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function collect() {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (KEEP.test(k) && !SKIP.test(k)) o[k] = localStorage.getItem(k);
  }
  return o;
}
// cur = wat er al is, v = wat binnenkomt. Geeft de beste waarde terug.
// cur = wat op dit apparaat staat, v = wat in de cloud staat; lt/rt = hun wijzigtijden
function mergeVal(k, cur, v, ghosts, lt, rt) {
  if (cur == null) return v;
  if (v == null) return cur;
  if (k === 'arcade_mtimes') { const a = J(cur) || {}, b = J(v) || {}; const o = Object.assign({}, a); for (const x in b) if (!(o[x] >= b[x])) o[x] = b[x]; return JSON.stringify(o); }
  const a = J(cur), b = J(v);
  if (k.startsWith('tt2_bests') && a && b) {
    const o = Object.assign({}, a);
    for (const l in b) {
      const bt = b[l] && typeof b[l] === 'object' ? b[l].t : b[l], at = o[l] && typeof o[l] === 'object' ? o[l].t : o[l];
      if (o[l] == null || bt < at) { o[l] = b[l]; if (ghosts) ghosts.push('tt2_ghost2_' + l); }
    }
    return JSON.stringify(o);
  }
  if (LOWER.includes(k) && a && b) return JSON.stringify(pickObj(a, b, (x, y) => x < y));
  if (HIGHER.includes(k) && a && b) return JSON.stringify(pickObj(a, b, (x, y) => x > y));
  if (k === 'arcade_patience_stats' && a && b) return JSON.stringify({ wins: Math.max(a.wins || 0, b.wins || 0), best: a.best == null ? b.best : b.best == null ? a.best : Math.min(a.best, b.best) });
  if (k === 'arcade_vier_stats' && a && b) return JSON.stringify((b.w + b.l + b.d) > (a.w + a.l + a.d) ? b : a);
  if (k === 'arcade_recent' && Array.isArray(a) && Array.isArray(b)) {   // beide lijsten samen, nieuwste eerst
    const m = {}; a.concat(b).forEach((x) => { if (x && x.id && (!m[x.id] || x.t > m[x.id].t)) m[x.id] = x; });
    return JSON.stringify(Object.values(m).sort((x, y) => y.t - x.t).slice(0, 8));
  }
  if (k === 'arcade_tycoon2_save' && a && b) {   // de winkel waar je het verst mee bent
    const pa = (a.stats && a.stats.earned) || 0, pb = (b.stats && b.stats.earned) || 0;
    return pb > pa ? v : cur;
  }
  if (k === 'arcade_schedule2_save' && a && b) return (b.earned || 0) > (a.earned || 0) ? v : cur;   // het spel waar je het verst mee bent
  if (k.startsWith('arcade_best_') && typeof a === 'number' && typeof b === 'number') return JSON.stringify(Math.max(a, b));
  if (/best$/.test(k) && typeof a === 'number' && typeof b === 'number') return JSON.stringify(Math.max(a, b));
  // al het andere (voortgang, toernooien, opgeslagen spellen): de nieuwste stand wint
  if ((rt || 0) > (lt || 0)) return v;
  return cur;   // overige dingen (spel dat nog bezig is, voorkeuren): wat er al staat blijft
}
const mtOf = (o) => J(o && o.arcade_mtimes) || {};
function mergeObjs(base, inc) {
  const o = Object.assign({}, base), lt = mtOf(base), rt = mtOf(inc);
  for (const k in inc) if (KEEP.test(k) && !SKIP.test(k)) o[k] = mergeVal(k, o[k], inc[k], null, lt[k], rt[k]);
  return o;
}
function refreshTexts() {   // tekst-records op de startpagina opnieuw uitrekenen
  const g = (k) => J(localStorage.getItem('arcade_' + k));
  const lv = ['Makkelijk', 'Normaal', 'Moeilijk'];
  const top = (o) => (o ? [2, 1, 0].find((i) => o[i] != null) : undefined);
  let o = g('mijnen_bests'), t = top(o); if (t != null) localStorage.setItem('arcade_best_mijnen', JSON.stringify(`${lv[t]} ${fmt(o[t])}`));
  o = g('sudoku_bests'); t = top(o); if (t != null) localStorage.setItem('arcade_best_sudoku', JSON.stringify(`${lv[t]} ${fmt(o[t])}`));
  o = g('memory_bests'); t = top(o); if (t != null) localStorage.setItem('arcade_best_memory', JSON.stringify(`${['Klein', 'Middel', 'Groot'][t]}: ${o[t]} zetten`));
  o = g('patience_stats'); if (o && o.best != null) localStorage.setItem('arcade_best_patience', JSON.stringify(fmt(o.best)));
  o = g('vier_stats'); if (o) localStorage.setItem('arcade_best_vier', JSON.stringify(`${o.w} gewonnen`));
  o = g('tycoon2_save'); if (o && o.best) { const cur = g('best_tycoon'); if (!cur || o.best > cur) localStorage.setItem('arcade_best_tycoon', JSON.stringify(o.best)); }
}
// Binnenkomende gegevens in deze browser zetten. Geeft het aantal wijzigingen terug.
function applyIn(imp) {
  let changed = 0;
  const T = window.ArcadeTimes, lt = T ? T.all() : mtOf(collect()), rt = mtOf(imp);
  for (const k in imp) {
    if (!KEEP.test(k) || SKIP.test(k) || k === 'arcade_mtimes') continue;
    const cur = localStorage.getItem(k), ghosts = [];
    const out = mergeVal(k, cur, imp[k], ghosts, lt[k], rt[k]);
    if (out !== cur) {
      try { localStorage.setItem(k, out); if (k !== 'arcade_recent') changed++; } catch (e) { /* vol */ }
      if (T && out === imp[k] && rt[k]) T.set(k, rt[k]); // overgenomen uit de cloud: tijd van de cloud houden
      ghosts.forEach((g) => localStorage.removeItem(g));
    }
  }
  if (T) T.merge(rt);
  refreshTexts();
  return changed;
}
window.ArcadeStore = { collect, merge: applyIn };

// ---------- Firebase ----------
let myNotes = [], myGifts = [];
let fb = null, user = null, remote = {}, lastSent = '', ready = false, myName = '', pendingName = '', lastBoard = '';
async function loadFb() {
  const [app, auth, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const a = app.initializeApp(firebaseConfig);
  fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
  fb.auth.languageCode = 'nl';
  return fb;
}
const ref = () => fb.doc(fb.db, 'users', user.uid);
function wipeLocal() {
  Object.keys(collect()).forEach((k) => localStorage.removeItem(k));
  for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('tt2_ghost')) localStorage.removeItem(k); }
}
let killed = false;
async function accountGone() {
  killed = true; ready = false;
  wipeLocal(); myName = ''; remote = {};
  try { await fb.signOut(fb.auth); } catch (e) { /* toch doorgaan */ }
  setTimeout(() => alert('Dit account is verwijderd door de beheerder. Je kunt er niet meer mee spelen.'), 50);
}
async function pull() {
  const snap = await fb.getDoc(ref());
  const d = snap.exists() ? snap.data() : {};
  if (d.deleted) { await accountGone(); throw Object.assign(new Error('Account verwijderd'), { code: 'account-deleted' }); }
  killed = false;
  remote = d.data || {};
  myNotes = Array.isArray(d.notes) ? d.notes : [];   // persoonlijke meldingen van de admin
  myGifts = Array.isArray(d.gifts) ? d.gifts : [];   // geld van de admin (wordt door de game zelf verwerkt)
  myName = d.name || '';
  // foute naam (namenfilter): automatisch weghalen en de speler vragen een nieuwe te kiezen
  if (myName && nameBad(myName)) {
    myName = '';
    try {
      await fb.setDoc(ref(), { name: null }, { merge: true });
      await fb.setDoc(fb.doc(fb.db, 'leaderboard', user.uid), { name: null }, { merge: true });
    } catch (e) { console.warn('Naam weghalen mislukt:', e); }
    lastBoard = '';
    setTimeout(badNameNotice, 600);
  }
  // heeft de admin de records van dit account gewist? Dan ook hier wissen (één keer)
  const ra = d.resetAt && d.resetAt.toMillis ? d.resetAt.toMillis() : 0;
  if (ra && ra > (+localStorage.getItem('ga_reset_seen') || 0)) { wipeLocal(); localStorage.setItem('ga_reset_seen', ra); lastSent = ''; }
  // losse games die de admin heeft gereset
  let seen; try { seen = JSON.parse(localStorage.getItem('ga_resets_seen')) || {}; } catch (e) { seen = {}; }
  let changedSeen = false;
  for (const [id, ts] of Object.entries(d.resets || {})) {
    const t = ts && ts.toMillis ? ts.toMillis() : 0;
    if (t && t > (seen[id] || 0)) {
      const local = collect();
      Object.keys(local).filter((k) => id === 'race' ? (k.startsWith('tt2_bests') || k === 'tt2_unlockall') : new RegExp(`^arcade_(best_)?${id}(_|2_|$)`).test(k)).forEach((k) => localStorage.removeItem(k));
      if (id === 'race') for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('tt2_ghost')) localStorage.removeItem(k); }
      seen[id] = t; changedSeen = true; lastSent = ''; lastBoard = '';
    }
  }
  if (changedSeen) localStorage.setItem('ga_resets_seen', JSON.stringify(seen));
  return remote;
}
async function push(force) {
  if (!user || !ready || killed) return;
  let data = mergeObjs(collect(), remote);
  let s = JSON.stringify(data);
  if (!force && s === lastSent) return;
  try {
    // eerst de nieuwste versie ophalen: zo verwerken we resets van de admin voordat we iets terugzetten
    await pull();
    RN.personal(myNotes);
    data = mergeObjs(collect(), remote); s = JSON.stringify(data);
    // gegevens van verwijderde games ook uit je account halen
    const out = Object.assign({}, data);
    for (const k in (remote || {})) if (PURGE.test(k)) out[k] = fb.deleteField();   // remote = net opgehaalde stand uit de cloud
    await fb.setDoc(ref(), { data: out, email: user.email, updated: fb.serverTimestamp() }, { merge: true });
    lastSent = s; remote = data; setStatus('saved');
    await pushBoard(data);
  } catch (e) { if (!killed) setStatus('error', e); }
}

// ---------- Geld van de admin: games halen dit zelf op en verwerken het in hun eigen stand ----------
const GDONE = 'arcade_gifts_done';
function giftsDone() {
  const s = new Set();
  for (const src of [localStorage.getItem(GDONE), remote && remote[GDONE]]) { try { for (const x of JSON.parse(src || '[]')) s.add(x); } catch (e) { /* */ } }
  return s;
}
window.ArcadeGifts = {
  pending: (game) => { if (!user || killed) return []; const d = giftsDone(); return myGifts.filter((g) => g && g.id && g.game === game && typeof g.amount === 'number' && !d.has(g.id)); },
  refresh: async () => { if (user && ready && !killed) { try { await pull(); } catch (e) { /* later */ } } },
  done: (id) => { try { localStorage.setItem(GDONE, JSON.stringify([...giftsDone(), id].slice(-80))); } catch (e) { /* */ } },
};

// ---------- Geld sturen tussen spelers (via je telefoon in Schedule 2). Alleen voor ingelogde spelers met een naam. ----------
const PAY_MAX = 50000, PAY_MIN = 10;
window.ArcadePay = {
  ready: () => !!(user && myName && fb && !killed),
  myName: () => myName,
  // zoek een speler op naam (de naam van de ranglijst)
  async find(name) {
    const want = String(name || '').trim().toLowerCase(); if (!want) return null;
    const snap = await fb.getDocs(fb.collection(fb.db, 'leaderboard')); let hit = null;
    snap.forEach((d) => { const n = d.data().name; if (n && String(n).toLowerCase() === want) hit = { uid: d.id, name: n }; });
    return hit;
  },
  // alle andere spelers met een naam (om uit te kiezen)
  async list() {
    if (!window.ArcadePay.ready()) return [];
    const snap = await fb.getDocs(fb.collection(fb.db, 'leaderboard')); const out = [];
    snap.forEach((d) => { const n = d.data().name; if (n && d.id !== user.uid) out.push({ uid: d.id, name: String(n) }); });
    return out.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
  },
  async send(to, amount) {
    if (!window.ArcadePay.ready()) throw new Error('niet-ingelogd');
    amount = Math.round(amount);
    if (!(amount >= PAY_MIN && amount <= PAY_MAX)) throw new Error('bedrag');
    if (to.uid === user.uid) throw new Error('zelf');
    const id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    await fb.setDoc(fb.doc(fb.db, 'transfers', id), { from: user.uid, fromName: myName, to: to.uid, toName: to.name, amount, claimed: false, created: fb.serverTimestamp() });
    return id;
  },
  async incoming() {
    if (!window.ArcadePay.ready()) return [];
    const snap = await fb.getDocs(fb.query(fb.collection(fb.db, 'transfers'), fb.where('to', '==', user.uid), fb.where('claimed', '==', false)));
    return snap.docs.map((d) => ({ id: d.id, amount: d.data().amount, from: d.data().fromName || 'Iemand' }));
  },
  async claim(id) { await fb.updateDoc(fb.doc(fb.db, 'transfers', id), { claimed: true }); },
};

// ---------- Openbare ranglijst (ook gelezen door de Discord-bot) ----------
const BOARD = ['td', 'meteoren', 'runner', 'snake', '2048', 'stack', 'tycoon', 'basket', 'penalty', 'pool', 'klimmer', 'schedule2', 'motorstunt'];
function scoresOf(d) {
  const o = {};
  for (const g of BOARD) { const v = J(d['arcade_best_' + g]); if (typeof v === 'number' && v > 0) o[g] = Math.round(v); }
  const race = J(d.tt2_bests2); if (race && Object.keys(race).length) o.race = Object.keys(race).length;
  const vier = J(d.arcade_vier_stats); if (vier && vier.w > 0) o.vier = vier.w;
  return o;
}
// racegames: beste tijd per level (seconden)
const TIMED = { race: 20, escape: 10, dief: 12 };
function timesOf(d) {
  const o = {};
  const r = J(d.tt2_bests2);
  if (r && typeof r === 'object') { o.race = {}; for (const k in r) { const t = r[k] && typeof r[k] === 'object' ? r[k].t : r[k]; if (typeof t === 'number' && t > 0) o.race[k] = Math.round(t * 100) / 100; } }
  for (const g of ['escape', 'dief']) {
    const m = J(d['arcade_' + g + '_bests']);
    if (m && typeof m === 'object') { o[g] = {}; for (const k in m) if (typeof m[k] === 'number' && m[k] > 0) o[g][k] = Math.round(m[k] * 100) / 100; }
  }
  return o;
}
const fmtT = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return s >= 600 ? `${m}:${String(Math.floor(r)).padStart(2, '0')}` : `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`; };
// records die geen score zijn (tijden/zetten), alleen om te laten zien op je profiel
function extraOf(d) {
  const o = {};
  for (const g of ['sudoku', 'mijnen', 'memory', 'patience']) { const v = J(d['arcade_best_' + g]); if (typeof v === 'string' && v) o[g] = v; }
  return o;
}
// dagscores (dagranglijst): alleen de score van vandaag telt, met de datum erbij
const todayNum = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const DAILY = ['klimmer'];
function daysOf(d) {
  const o = {};
  for (const g of DAILY) { const v = J(d['arcade_' + g + '_day']); if (v && typeof v.v === 'number' && v.v > 0 && typeof v.d === 'number') o[g] = { d: v.d, v: Math.round(v.v) }; }
  return o;
}
async function pushBoard(data, force) {
  if (!user || !myName || killed) return;
  const d = data || mergeObjs(collect(), remote);
  const scores = scoresOf(d), extra = extraOf(d), times = timesOf(d), days = daysOf(d);
  const since = (user.metadata && user.metadata.creationTime) || '';
  const s = JSON.stringify([myName, scores, extra, times, days]);
  if (!force && s === lastBoard) return;
  try {
    await fb.setDoc(fb.doc(fb.db, 'leaderboard', user.uid), { name: myName, scores, extra, times, days, since, updated: fb.serverTimestamp() });
    lastBoard = s;
  } catch (e) { console.warn('Ranglijst bijwerken mislukt:', e); }
}
const NAME_OK = /^[\p{L}\p{N} _.-]{2,16}$/u;
// ---------- Namenfilter: scheldwoorden (ook ziektes) en 'jonker' zijn niet toegestaan, ook niet verstopt ----------
const BAD_WORDS = /kanker|kanke|kankr|kenker|kanka|kkr|tyfus|tyfes|tiefus|tyfu|t[iy]?ering|pest|klere|kolere|cholera|pokke|aids|tbc|kut|lul|hoer|fuck|fuk|kech|jonker|jonkr|jonke|neger|negr|nigger|niger|nigga|niga|nigr|niggr|negro|nikker|nikkr|roetmop|hitler|nazi(?!r)/;
function nameBad(n) {
  const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e' };
  const low = String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const mapped = low.replace(/[0134578@$!|€]/g, (c) => leet[c]);
  const letters = mapped.replace(/[^a-z]/g, '');                 // spaties, puntjes, streepjes weg
  const single = letters.replace(/(.)\1+/g, '$1');               // dubbele letters samen
  const iy = (t) => t.replace(/ij/g, 'y').replace(/ie/g, 'y');   // tijfus, tiefus -> tyfus
  return [letters, single, iy(letters), iy(single)].some((t) => BAD_WORDS.test(t));
}
const cleanName = (n) => (n && nameBad(n) ? 'Speler' : n);
let badNameShown = false;
function badNameNotice() {
  if (badNameShown) return; badNameShown = true;
  const txt = 'Je spelersnaam is niet toegestaan en is weggehaald. Kies een nieuwe naam om weer op de ranglijst te komen. Je records blijven gewoon bewaard.';
  if (IS_HUB) {
    acctUI();
    const m = $('acctMenu'); if (m) m.classList.add('open');
    const msg = $('nameMsg'); if (msg) { msg.textContent = '⚠️ ' + txt; msg.className = 'err'; }
    setTimeout(() => { const i = $('nameIn'); if (i) i.focus(); }, 100);
  }
  RN.notice('⚠️ Kies een nieuwe spelersnaam', txt, IS_HUB ? null : new URL('./', import.meta.url).href, 'Naam kiezen');
}
window.ArcadeNameBad = nameBad;
async function setName(n) {
  n = (n || '').trim().replace(/\s+/g, ' ');
  if (!NAME_OK.test(n)) throw new Error('Gebruik 2 tot 16 letters of cijfers.');
  if (nameBad(n)) throw new Error('Deze naam is niet toegestaan. Kies een andere naam.');
  await fb.setDoc(ref(), { name: n }, { merge: true });
  myName = n; acctUI();
  await pushBoard(null, true);
  if (IS_HUB) loadBoard();
}

// ---------- UI (alleen startpagina) ----------
const $ = (id) => document.getElementById(id);
function setStatus(st, e) {
  const el = $('acctState'); if (!el) return;
  el.textContent = st === 'saved' ? '☁️ Opgeslagen' : st === 'busy' ? '⏳ Laden…' : st === 'error' ? '⚠️ Niet opgeslagen' : '';
  if (e) console.warn('Game Arcade opslaan:', e);
}
const MSG = {
  'auth/invalid-credential': 'E-mail of wachtwoord klopt niet.',
  'auth/wrong-password': 'E-mail of wachtwoord klopt niet.',
  'auth/user-not-found': 'Er is geen account met dit e-mailadres.',
  'auth/invalid-email': 'Dit is geen geldig e-mailadres.',
  'auth/missing-password': 'Vul je wachtwoord in.',
  'auth/email-already-in-use': 'Er bestaat al een account met dit e-mailadres. Log in.',
  'auth/weak-password': 'Kies een wachtwoord van minstens 6 tekens.',
  'auth/too-many-requests': 'Te vaak geprobeerd. Wacht even en probeer het opnieuw.',
  'auth/network-request-failed': 'Geen verbinding. Controleer je internet.',
  'auth/operation-not-allowed': 'Inloggen met e-mail staat nog niet aan in Firebase.',
  'permission-denied': 'Opslaan geweigerd: de Firestore-regels staan nog niet goed.',
};
const errText = (e) => MSG[e && e.code] || 'Er ging iets mis' + (e && e.code ? ` (${e.code})` : '') + '.';
let mode = 'login';
function gate(show) { const g = $('authGate'); if (g) g.classList.toggle('open', !!show); if (show) setTimeout(() => $('aEmail').focus(), 50); }
function say(t, ok) { const m = $('aMsg'); m.textContent = t || ''; m.className = ok ? 'ok' : 'err'; }
function setMode(m) {
  mode = m;
  document.querySelectorAll('#authGate .tab').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
  $('aPass2Row').style.display = m === 'signup' ? '' : 'none';
  $('aNameRow').style.display = m === 'signup' ? '' : 'none';
  $('aGo').textContent = m === 'signup' ? 'Account maken' : 'Inloggen';
  $('aPass').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  say('');
}
function acctUI() {
  const b = $('acctBtn'); if (!b) return;
  const p = $('acctMenu').querySelector('p');
  $('acctAdmin').style.display = user && user.uid === ADMIN_UID ? '' : 'none';
  $('nameBox').style.display = user ? '' : 'none';
  $('acctProfile').style.display = user && myName ? '' : 'none';
  if (user && document.activeElement !== $('nameIn')) $('nameIn').value = myName;
  $('nameMsg').textContent = user && !myName ? (badNameShown ? '⚠️ Je vorige naam was niet toegestaan. Kies een nieuwe naam om weer op de ranglijst te komen.' : 'Kies een naam om op de ranglijst te komen.') : ''; $('nameMsg').className = user && !myName && badNameShown ? 'err' : '';
  if (user) { b.textContent = '👤 ' + (myName || user.email || 'Account'); $('acctOut').textContent = 'Uitloggen'; p.textContent = 'Je records en je PC Tycoon-winkel worden automatisch in je account opgeslagen.'; }
  else { b.textContent = '🔑 Inloggen'; setStatus(''); $('acctOut').textContent = 'Inloggen'; p.textContent = 'Je speelt als gast: je records staan alleen in deze browser. Log in om ze overal te bewaren.'; }
}
function hubUI() {
  document.querySelectorAll('#authGate .tab').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.m)));
  $('authForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = $('aEmail').value.trim(), pw = $('aPass').value;
    if (!fb) return say('Kan geen verbinding maken met de server. Probeer het later opnieuw.');
    if (mode === 'signup' && pw !== $('aPass2').value) return say('De wachtwoorden zijn niet hetzelfde.');
    if (mode === 'signup') {
      const n = $('aName').value.trim();
      if (!NAME_OK.test(n)) return say('Kies een spelersnaam van 2 tot 16 letters of cijfers.');
      if (nameBad(n)) return say('Deze naam is niet toegestaan. Kies een andere naam.');
      pendingName = n;
    }
    $('aGo').disabled = true; say('Even geduld…', true);
    try {
      if (mode === 'signup') await fb.createUserWithEmailAndPassword(fb.auth, email, pw);
      else await fb.signInWithEmailAndPassword(fb.auth, email, pw);
    } catch (e) { say(errText(e)); }
    $('aGo').disabled = false;
  });
  $('aForgot').addEventListener('click', async () => {
    const email = $('aEmail').value.trim();
    if (!email) return say('Vul eerst je e-mailadres in, dan sturen we een link.');
    if (!fb) return say('Kan geen verbinding maken met de server.');
    try { await fb.sendPasswordResetEmail(fb.auth, email); say('Check je mail (ook je spam) voor een link om een nieuw wachtwoord te kiezen.', true); }
    catch (e) { say(errText(e)); }
  });
  $('nameSave').addEventListener('click', async () => {
    const m = $('nameMsg');
    try { await setName($('nameIn').value); m.textContent = 'Opgeslagen! Je staat nu op de ranglijst.'; m.className = 'ok'; }
    catch (e) { m.textContent = e.message && !e.code ? e.message : errText(e); m.className = 'err'; }
  });
  $('nameIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('nameSave').click(); });
  $('aGuest').addEventListener('click', () => { localStorage.setItem(GUEST_KEY, '1'); gate(false); });
  $('acctBtn').addEventListener('click', () => {
    $('acctMenu').classList.toggle('open');
  });
  $('acctOut').addEventListener('click', async () => {
    $('acctMenu').classList.remove('open');
    if (!user) { setMode('login'); gate(true); return; }
    await push(true);
    // records staan veilig in je account; haal ze van deze browser zodat iemand anders hier opnieuw kan beginnen
    wipeLocal();
    localStorage.removeItem(GUEST_KEY);
    await fb.signOut(fb.auth);
    location.reload();
  });
  document.addEventListener('click', (e) => { const m = $('acctMenu'); if (m && (!m.contains(e.target) || e.target.id === 'syncOpen') && e.target !== $('acctBtn') && document.contains(e.target)) m.classList.remove('open'); });
  setMode('login');
}

// ---------- Ranglijst op de startpagina ----------
const SHOW = { race: (v) => v + '/20', tycoon: (v) => 'Lvl ' + v, vier: (v) => v + ' wins', basket: (v) => v + ' punten', penalty: (v) => v + ' op rij', pool: (v) => v + '/8 rondes', schedule2: (v) => '€' + Number(v).toLocaleString('nl-NL') };
let boardPlayers = null;
const boardLvl = {};
// ---------- Ranglijst ook in de games: wie heeft de snelste tijd? ----------
let fbReadyRes; const fbReady = new Promise((r) => { fbReadyRes = r; });
window.ArcadeBoard = {
  players: null, at: 0,
  async load(force) {
    if (!(await fbReady)) return null;
    if (!force && this.players && Date.now() - this.at < 30000) return this.players;
    try {
      const snap = await fb.getDocs(fb.collection(fb.db, 'leaderboard'));
      this.players = snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.name).map((p) => ({ ...p, name: cleanName(p.name) }));
      this.at = Date.now();
    } catch (e) { console.warn('Ranglijst laden mislukt:', e); }
    return this.players;
  },
  // snelste tijd van een ANDER (jezelf telt niet mee) op een level
  fastest(game, level) {
    const me = user && user.uid;
    return (this.players || []).filter((p) => p.uid !== me && p.times && p.times[game] && typeof p.times[game][level] === 'number')
      .map((p) => ({ name: p.name, t: p.times[game][level] })).sort((a, b) => a.t - b.t)[0] || null;
  },
  loggedIn: () => !!user,
  hasName: () => !!myName,
  // dagranglijst: scores van vandaag (hoogste eerst), met of zonder jezelf
  dayList(game, withMe = true) {
    const me = user && user.uid, td = todayNum();
    return (this.players || []).filter((p) => (withMe || p.uid !== me) && p.days && p.days[game] && p.days[game].d === td && p.days[game].v > 0)
      .map((p) => ({ name: p.name, v: p.days[game].v, me: p.uid === me })).sort((a, b) => b.v - a.v);
  },
  push() { return pushBoard(null, true); },
  // hoogste score van een ANDER
  topScore(game) {
    const me = user && user.uid;
    return (this.players || []).filter((p) => p.uid !== me && p.scores && typeof p.scores[game] === 'number' && p.scores[game] > 0)
      .map((p) => ({ name: p.name, v: p.scores[game] })).sort((a, b) => b.v - a.v)[0] || null;
  },
  // ---------- Recordkaart: na een potje zien of jij het record van iedereen hebt ----------
  // value = wat je net haalde, opts.best = jouw beste ooit, opts.level = level/kamer (bij tijden), opts.time = lager is beter
  card(game, value, opts = {}) {
    const token = (this._tok = (this._tok || 0) + 1);
    const box = cardEl();
    const f = opts.fmt || (opts.time ? fmtT : (v) => Math.round(v).toLocaleString('nl-NL'));
    box.innerHTML = `<button class="abx" aria-label="Sluiten">✕</button><b>🌍 Record van iedereen laden…</b>`;
    box.className = 'show'; this._shown = performance.now();
    clearTimeout(this._hideT); this._hideT = setTimeout(() => this.hideCard(), 15000);
    this.load(true).then((pl) => {
      if (token !== this._tok) return;
      if (!pl) { this.hideCard(); return; }
      const mine = opts.best != null ? opts.best : value;
      let t1, t2, t3 = '', top;
      if (opts.time) {
        const o = this.fastest(game, opts.level);
        top = !o || mine < o.t - 0.005;
        if (!o) { t1 = '👑 Jij bent de eerste die dit haalt!'; t2 = `Snelste tijd: ${f(mine)}`; }
        else if (top) { t1 = value <= mine + 0.005 ? '👑 Jij hebt de snelste tijd van iedereen!' : '👑 Jij hebt nog steeds de snelste tijd!'; t2 = `${f(mine)} · ${(o.t - mine).toFixed(2)} sneller dan ${esc(o.name)} (${f(o.t)})`; }
        else { t1 = `🌍 Snelste tijd: ${esc(o.name)} · ${f(o.t)}`; t2 = `Jouw tijd: ${f(value)} · +${(value - o.t).toFixed(2)} langzamer`; }
      } else if (opts.day) {
        const o = this.dayList(game, false)[0];
        top = !o || mine > o.v;
        if (!o) { t1 = '👑 Jij bent vandaag de eerste klimmer!'; t2 = `📅 Jouw beste vandaag: ${f(mine)}`; }
        else if (top) { t1 = '👑 Jij bent vandaag de beste!'; t2 = `${f(mine)} · ${f(mine - o.v)} meer dan ${esc(o.name)} (${f(o.v)})`; }
        else { t1 = `📅 Vandaag: ${esc(o.name)} · ${f(o.v)}`; t2 = `Jouw beste vandaag: ${f(mine)} · nog ${f(o.v - mine)} te gaan`; }
      } else {
        const o = this.topScore(game);
        top = !o || mine > o.v;
        if (!o) { t1 = '👑 Jij bent de eerste op de ranglijst!'; t2 = `${opts.label || 'Jouw record'}: ${f(mine)}`; }
        else if (top) { t1 = value >= mine ? '👑 Jij hebt het record van iedereen!' : '👑 Jij hebt nog steeds het record!'; t2 = `${f(mine)} · ${f(mine - o.v)} meer dan ${esc(o.name)} (${f(o.v)})`; }
        else { t1 = `🌍 Record: ${esc(o.name)} · ${f(o.v)}`; t2 = `${opts.label || 'Jouw score'}: ${f(value)} · nog ${f(o.v - value)} te gaan`; }
      }
      if (top && !user) t3 = 'Log in om op de ranglijst te komen!';
      else if (top && !myName) t3 = 'Kies op de startpagina een spelersnaam voor de ranglijst!';
      box.className = 'show' + (top ? ' top' : '');
      box.innerHTML = `<button class="abx" aria-label="Sluiten">✕</button><b>${t1}</b><span>${t2}</span>${t3 ? `<em>${t3}</em>` : ''}`;
      if (top && value === mine) { try { if (typeof Arcade !== 'undefined' && Arcade.beep) { Arcade.beep(880, 0.12, 'triangle', 0.05); Arcade.beep(1175, 0.25, 'triangle', 0.05, 0, 0.12); } } catch (e) { /* geen geluid */ } }
    }).catch(() => { if (token === this._tok) this.hideCard(); });
  },
  hideCard() { const b = document.getElementById('abCard'); if (b) b.className = ''; this._tok = (this._tok || 0) + 1; },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function cardEl() {
  let b = document.getElementById('abCard');
  if (b) return b;
  const st = document.createElement('style');
  st.textContent = `#abCard{position:fixed;left:50%;top:64px;z-index:9000;transform:translate(-50%,-16px);opacity:0;pointer-events:none;width:min(440px,calc(100% - 24px));padding:12px 40px 12px 16px;border-radius:14px;background:rgba(16,17,21,.94);border:1px solid rgba(255,255,255,.2);box-shadow:0 14px 40px rgba(0,0,0,.5);color:#fff;font:600 13px system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;transition:opacity .25s,transform .25s;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
#abCard.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#abCard.top{border:2px solid rgba(255,210,63,.85);background:linear-gradient(rgba(255,210,63,.14),rgba(255,210,63,.06)),rgba(16,17,21,.95)}
#abCard b{display:block;font-size:16px;font-weight:900;line-height:1.3}#abCard.top b{color:#ffd23f}
#abCard span{display:block;margin-top:4px;color:#c9ced6;font-size:13px}#abCard em{display:block;margin-top:4px;color:#6dff9a;font-style:normal;font-weight:800;font-size:12.5px}
#abCard .abx{position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:none;color:#fff;font-size:11px;cursor:pointer}`;
  document.head.appendChild(st);
  b = document.createElement('div'); b.id = 'abCard'; document.body.appendChild(b);
  b.addEventListener('click', (e) => { if (e.target.closest('.abx')) window.ArcadeBoard.hideCard(); });
  // opnieuw spelen = kaart weg (na even, zodat de toets/tik van het potje zelf hem niet meteen weghaalt)
  const away = (e) => { if (!b.className || performance.now() - (window.ArcadeBoard._shown || 0) < 1200 || b.contains(e.target)) return; window.ArcadeBoard.hideCard(); };
  addEventListener('keydown', (e) => { if (['Space', 'Enter', 'KeyR', 'Escape'].includes(e.code)) away(e); });
  addEventListener('pointerdown', away);
  return b;
}
async function loadBoard() {
  if (!fb) return;
  try {
    const snap = await fb.getDocs(fb.collection(fb.db, 'leaderboard'));
    boardPlayers = snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.name).map((p) => ({ ...p, name: cleanName(p.name) }));
  } catch (e) { console.warn('Ranglijst laden mislukt:', e); if (!boardPlayers) boardPlayers = []; }
  renderBoard();
}
function renderBoard() {
  const list = $('bList'); if (!list || !boardPlayers) return;
  const g = $('bGame').value;
  let rows;
  const lvBox = $('bLvl');
  if (TIMED[g]) {   // racegame: kies een level, snelste tijd bovenaan
    const cur = boardLvl[g] || 0;
    lvBox.innerHTML = Array.from({ length: TIMED[g] }, (_, i) => `<button data-l="${i}" class="${i === cur ? 'on' : ''}">${i + 1}</button>`).join('');
    lvBox.hidden = false;
    rows = levelRanking(g, cur).map((r) => ({ p: r.p, v: r.v, s: fmtT(r.v) }));
  } else lvBox.hidden = true;
  if (TIMED[g]) { /* al gedaan */ }
  else if (g.endsWith(':dag')) {   // dagranglijst: alleen scores van vandaag
    const id = g.slice(0, -4), td = todayNum();
    rows = boardPlayers.filter((p) => p.days && p.days[id] && p.days[id].d === td && p.days[id].v > 0).map((p) => ({ p, v: p.days[id].v, s: p.days[id].v.toLocaleString('nl-NL') })).sort((a, b) => b.v - a.v);
  }
  else if (!g) {   // klassement: 🥇 3, 🥈 2, 🥉 1 punt per game
    rows = klassement().map(([uid, v]) => ({ p: boardPlayers.find((x) => x.uid === uid), v, s: v + ' pt' }));
  } else {
    rows = boardPlayers.filter((p) => p.scores && p.scores[g] > 0).map((p) => ({ p, v: p.scores[g], s: (SHOW[g] || ((v) => v.toLocaleString('nl-NL')))(p.scores[g]) })).sort((a, b) => b.v - a.v);
  }
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  list.innerHTML = rows.slice(0, 10).map(({ p, s }, i) => `<li data-uid="${esc(p.uid)}" title="Bekijk profiel" class="${user && p.uid === user.uid ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="nm">${esc(p.name)}</span><span class="sc">${esc(s)}</span></li>`).join('')
    || '<li class="empty">Nog niemand op deze ranglijst. Wees de eerste!</li>';
  $('bCount').textContent = boardPlayers.length ? boardPlayers.length + (boardPlayers.length === 1 ? ' speler' : ' spelers') : '';
  if ($('nPlayers')) $('nPlayers').textContent = boardPlayers.length || '–';
  const note = $('bNote');
  if (!user) note.innerHTML = '<a id="bLogin">Log in</a> en kies een spelersnaam om mee te doen.';
  else if (!myName) note.textContent = 'Kies rechtsboven een spelersnaam om op de ranglijst te komen.';
  else { const pos = rows.findIndex((r) => r.p.uid === user.uid); note.textContent = pos >= 10 ? `Jij staat op plek ${pos + 1}.` : ''; }
  const l = $('bLogin'); if (l) l.onclick = () => { setMode('login'); gate(true); };
}

// ---------- Profiel ----------
const PGAMES = [['race', '🏎️', 'Turbo Tijdrit'], ['escape', '🔐', 'Escape Room'], ['dief', '🕵️', 'Nachtdief'], ['schedule2', '🌃', 'Schedule 2'], ['tycoon', '💻', 'PC Tycoon'], ['td', '🛡️', 'Robo Defense'], ['meteoren', '☄️', 'Meteorenregen'], ['runner', '🏃', 'Neon Runner'], ['snake', '🐍', 'Snake 2.0'], ['2048', '🔢', '2048'], ['stack', '🏗️', 'Stack Tower'], ['basket', '🏀', 'Basket Koning'], ['penalty', '⚽', 'Penalty Koning'], ['pool', '🎱', 'Pool'], ['klimmer', '🧗', 'Toren Klimmer'], ['motorstunt', '🏍️', 'Motor Stunt']];
// snelste tijden op één level
function levelRanking(id, l) {
  return boardPlayers.filter((p) => p.times && p.times[id] && p.times[id][l] != null).map((p) => ({ p, v: p.times[id][l] })).sort((a, b) => a.v - b.v);
}
// ranglijst van een game; bij racegames: wie de meeste level-podiumplekken heeft (🥇 3, 🥈 2, 🥉 1 per level)
function gameRanking(id) {
  if (TIMED[id]) {
    const pts = new Map();
    for (let l = 0; l < TIMED[id]; l++) levelRanking(id, l).slice(0, 3).forEach((r, i) => pts.set(r.p.uid, (pts.get(r.p.uid) || 0) + 3 - i));
    return boardPlayers.filter((p) => pts.has(p.uid)).map((p) => ({ p, v: pts.get(p.uid) })).sort((a, b) => b.v - a.v);
  }
  return boardPlayers.filter((p) => p.scores && p.scores[id] > 0).map((p) => ({ p, v: p.scores[id] })).sort((a, b) => b.v - a.v);
}
const KL_GAMES = ['race', 'escape', 'dief', 'schedule2', 'tycoon', 'td', 'meteoren', 'runner', 'snake', '2048', 'stack', 'basket', 'penalty', 'pool', 'klimmer', 'motorstunt'];
function klassement() {
  const pts = new Map();
  for (const id of KL_GAMES) gameRanking(id).slice(0, 3).forEach((r, i) => pts.set(r.p.uid, (pts.get(r.p.uid) || 0) + 3 - i));
  return [...pts.entries()].sort((a, b) => b[1] - a[1]);
}
async function openProfile(uid) {
  if (!boardPlayers) await loadBoard();
  const p = (boardPlayers || []).find((x) => x.uid === uid); if (!p) return;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const kl = klassement(), kpos = kl.findIndex(([u]) => u === uid);
  const sc = p.scores || {}, ex = p.extra || {};
  let n = 0;
  const tm = p.times || {};
  const rows = PGAMES.map(([id, ic, naam]) => {
    let val = null, rank = '', sub = '';
    if (TIMED[id]) {
      const mine = tm[id] || {}, ls = Object.keys(mine).map(Number).sort((a, b) => a - b);
      if (ls.length) {
        n++;
        let wins = 0;
        sub = '<div class="psub">' + ls.map((l) => { const r = levelRanking(id, l).findIndex((x) => x.p.uid === uid) + 1; if (r === 1) wins++; return `<span class="${r === 1 ? 'gold' : ''}">L${l + 1} ${fmtT(mine[l])}${r ? ' <i>#' + r + '</i>' : ''}</span>`; }).join('') + '</div>';
        return `<div class="pg"><span class="pic">${ic}</span><span class="pn">${naam}</span><b>${ls.length}/${TIMED[id]} levels</b><span class="prk ${wins ? 'm1' : ''}">${wins ? '🥇 ' + wins : ''}</span></div>${sub}`;
      }
      return `<div class="pg none"><span class="pic">${ic}</span><span class="pn">${naam}</span><b>–</b></div>`;
    }
    if (sc[id] > 0) {
      val = (SHOW[id] || ((v) => v.toLocaleString('nl-NL')))(sc[id]);
      const all = boardPlayers.filter((x) => x.scores && x.scores[id] > 0).sort((a, b) => b.scores[id] - a.scores[id]);
      const r = all.findIndex((x) => x.uid === uid) + 1;
      rank = `<span class="prk ${r <= 3 ? 'm' + r : ''}">#${r}<small> van ${all.length}</small></span>`;
    } else if (ex[id]) val = ex[id];
    if (val != null) n++;
    void sub;
    return `<div class="pg ${val == null ? 'none' : ''}"><span class="pic">${ic}</span><span class="pn">${naam}</span><b>${val == null ? '–' : esc(val)}</b>${rank}</div>`;
  }).join('');
  const since = p.since ? new Date(p.since) : null;
  $('profBody').innerHTML = `
    <div class="phead"><div class="pav">${esc(p.name.slice(0, 1).toUpperCase())}</div>
      <div><h2>${esc(p.name)}${user && uid === user.uid ? ' <span class="pme">JIJ</span>' : ''}</h2>
      <p>${since && !isNaN(since) ? 'Speler sinds ' + since.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }) : 'Game Arcade-speler'}</p></div></div>
    <div class="pstats">
      <div><b>${kpos >= 0 ? '#' + (kpos + 1) : '–'}</b><small>Klassement</small></div>
      <div><b>${kpos >= 0 ? kl[kpos][1] : 0}</b><small>Punten</small></div>
      <div><b>${n}/${PGAMES.length}</b><small>Records</small></div>
    </div>
    <div class="pgrid">${rows}</div>`;
  $('profModal').classList.add('open');
}

// ---------- Mededeling bovenaan de startpagina (instellen via de admin-pagina) ----------
async function loadAnnouncement() {
  const bar = $('annBar'); if (!bar || !fb) return;
  try {
    const snap = await fb.getDoc(fb.doc(fb.db, 'site', 'announcement'));
    const a = snap.exists() ? snap.data() : null;
    const key = a ? (a.updated && a.updated.toMillis ? a.updated.toMillis() : 0) + '|' + a.text : '';
    if (!a || !a.on || !a.text || localStorage.getItem('ga_ann_closed') === key) { bar.hidden = true; return; }
    bar.className = 'ann ' + (a.color || 'red');
    $('annText').textContent = a.text;
    const l = $('annLink');
    if (a.link) { l.href = a.link; l.target = /^https?:/i.test(a.link) ? '_blank' : '_self'; l.hidden = false; } else l.hidden = true;
    $('annClose').onclick = () => { bar.hidden = true; localStorage.setItem('ga_ann_closed', key); };
    bar.hidden = false;
  } catch (e) { console.warn('Mededeling laden mislukt:', e); }
}

// ---------- Admin-voordelen in games (alleen voor het admin-account) ----------
// Cash van alle spelers op de bank laten zetten (Schedule 2). Werkt alleen voor het admin-account (Firestore-regels).
window.ArcadeAdminTools = {
  launderAll: async () => {
    if (!user || user.uid !== ADMIN_UID) throw new Error('Alleen de admin');
    const snap = await fb.getDocs(fb.collection(fb.db, 'users')), now = Date.now(); let n = 0;
    for (const d of snap.docs) {
      const raw = d.data(); if (raw.deleted) continue;
      const list = (Array.isArray(raw.gifts) ? raw.gifts : []).filter((x) => x && now - x.t < 30 * 864e5).slice(-19);
      list.push({ id: 'w' + now.toString(36) + Math.random().toString(36).slice(2, 6), game: 'schedule2', op: 'launder', amount: 0, t: now });
      await fb.setDoc(fb.doc(fb.db, 'users', d.id), { gifts: list, updated: fb.serverTimestamp() }, { merge: true }); n++;
    }
    return n;
  },
  listUsers: async () => {
    if (!user || user.uid !== ADMIN_UID) throw new Error('Alleen de admin');
    const snap = await fb.getDocs(fb.collection(fb.db, 'users'));
    return snap.docs.filter((d) => !d.data().deleted).map((d) => { const r = d.data(); return { uid: d.id, name: r.name || '', email: r.email || '' }; }).sort((x, y) => (x.name || x.email).localeCompare(y.name || y.email));
  },
  // Items als cadeau naar alle spelers (of 1 speler: onlyUid) van een game sturen ({ 'ing:xxx': 5, ... })
  giftAll: async (game, items, onlyUid) => {
    if (!user || user.uid !== ADMIN_UID) throw new Error('Alleen de admin');
    const clean = {}; for (const k of Object.keys(items || {})) { const n = Math.floor(+items[k]); if (n > 0 && n <= 9999 && k.length < 80) clean[k] = n; }
    if (!Object.keys(clean).length) throw new Error('Geen items gekozen');
    const snap = await fb.getDocs(fb.collection(fb.db, 'users')), now = Date.now(); let n = 0;
    for (const d of snap.docs) {
      const raw = d.data(); if (raw.deleted || (onlyUid && d.id !== onlyUid)) continue;
      const list = (Array.isArray(raw.gifts) ? raw.gifts : []).filter((x) => x && now - x.t < 30 * 864e5).slice(-19);
      list.push({ id: 'i' + now.toString(36) + Math.random().toString(36).slice(2, 6), game, op: 'items', items: clean, amount: 0, t: now });
      await fb.setDoc(fb.doc(fb.db, 'users', d.id), { gifts: list, updated: fb.serverTimestamp() }, { merge: true }); n++;
    }
    return n;
  },
};
function adminTools() {
  if (IS_HUB || document.getElementById('cheatBtn')) return;
  window.__arcadeAdmin = true;
  const list = (typeof ArcadeCore !== 'undefined' && ArcadeCore.cheats) || [];
  if (!list.length) return;
  const css = document.createElement('style');
  css.textContent = `#cheatBtn{position:fixed;right:66px;top:12px;z-index:9998;border:1px solid rgba(255,255,255,.22);background:rgba(20,22,27,.85);color:#fff;font:800 13px system-ui,sans-serif;padding:8px 12px;border-radius:10px;cursor:pointer;backdrop-filter:blur(6px)}
#cheatBtn:hover{background:#e8282f;border-color:#e8282f}@media (max-width:600px){#cheatBtn .lbl{display:none}#cheatBtn{padding:8px 10px}}
#cheatBox{position:fixed;right:12px;top:58px;z-index:9999;width:min(290px,calc(100vw - 24px));max-height:70vh;overflow-y:auto;background:#15171d;border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:12px;box-shadow:0 20px 50px rgba(0,0,0,.55);display:none;font-family:system-ui,sans-serif;color:#fff}
#cheatBox.open{display:block}#cheatBox h3{margin:2px 4px 10px;font-size:14px;font-style:italic;font-weight:900}#cheatBox h3 span{color:#e8282f}
#cheatBox button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;text-align:left;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#fff;font:700 13px system-ui,sans-serif;padding:9px 10px;border-radius:9px;margin-bottom:6px;cursor:pointer}
#cheatBox button:hover{background:rgba(255,255,255,.12)}#cheatBox .sw{flex:none;font-size:11px;font-weight:900;padding:2px 7px;border-radius:99px;background:rgba(255,255,255,.12);color:#aab}
#cheatBox .sw.on{background:#e8282f;color:#fff}#cheatBox .ok{background:#2f8f55!important;border-color:#2f8f55!important}`;
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'cheatBtn'; btn.innerHTML = '🛠️<span class="lbl"> Admin</span>'; btn.title = 'Admin-voordelen';
  const box = document.createElement('div'); box.id = 'cheatBox';
  const render = () => {
    box.innerHTML = '<h3>ADMIN <span>VOORDELEN</span></h3>';
    list.forEach((ch, i) => {
      const b = document.createElement('button');
      const on = ch.get ? !!ch.get() : null;
      b.innerHTML = `<span>${ch.label}</span>${on === null ? '' : `<span class="sw ${on ? 'on' : ''}">${on ? 'AAN' : 'UIT'}</span>`}`;
      b.onclick = (e) => {
        e.stopPropagation();
        try {
          if (ch.get) { ch.set(!ch.get()); render(); }
          else { ch.fn(); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 600); }
        } catch (err) { console.warn('Admin-voordeel mislukt:', err); }
        b.blur();
      };
      box.appendChild(b);
    });
  };
  render();
  btn.onclick = (e) => { e.stopPropagation(); render(); box.classList.toggle('open'); btn.blur(); };
  for (const el of [btn, box]) ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
  document.body.append(btn, box);
}


// ---------- Games op slot (door de admin ingesteld: site/locks) ----------
let LOCKS = null, authKnown = false, lockShown = false, lockFirst = true, lockWarnEnd = 0, lockTimer = 0;
const gameIdNow = () => location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '').split('/').pop();
// Games die er al waren staan open. Elke NIEUWE game staat standaard op slot, tot de admin hem opent (zet nieuwe games dus NIET in deze lijst).
const OPEN_FROM_START = ['race', 'basket', 'penalty', 'dief', 'pool', 'voetbal', 'escape', 'tycoon', 'td', 'meteoren', 'runner', 'snake', '2048', 'stack', 'klimmer', 'schedule2'];
const NOT_A_GAME = ['admin', 'lib', ''];
function lockedFor(id) {
  if (!LOCKS || NOT_A_GAME.includes(id)) return false;
  const g = LOCKS.games && LOCKS.games[id];
  if (!g ? OPEN_FROM_START.includes(id) : !g.locked) return false;
  if (user && ((g && g.allow) || []).some((a) => a.uid === user.uid)) return false;   // ook de admin moet zichzelf toelaten
  return true;
}
function lockCss() {
  if (document.getElementById('glCss')) return;
  const s = document.createElement('style'); s.id = 'glCss';
  s.textContent = `.glock{pointer-events:none!important;cursor:not-allowed;user-select:none}.glock:not(.slide){position:relative}.glock *{filter:blur(9px)}
.glock .glbadge{filter:none;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9;background:rgba(0,0,0,.78);border:1px solid rgba(255,255,255,.3);padding:8px 14px;border-radius:999px;font:800 13px system-ui,sans-serif;color:#fff;white-space:nowrap}
#glOv{position:fixed;inset:0;z-index:2147483000;background:rgba(6,7,10,.96);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;text-align:center;padding:24px;color:#fff;font-family:system-ui,sans-serif}
#glOv h2{margin:0;font-size:30px}#glOv p{margin:0;color:#aab0bd;max-width:420px;line-height:1.5}#glOv a{background:#fff;color:#111;text-decoration:none;font-weight:800;padding:12px 20px;border-radius:12px}
#glBar{position:fixed;top:0;left:0;right:0;z-index:2147482000;background:#e8282f;color:#fff;font:800 15px system-ui,sans-serif;text-align:center;padding:12px 16px;box-shadow:0 4px 20px rgba(0,0,0,.5)}`;
  document.head.appendChild(s);
}
const PH_IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const lockOrig = new WeakMap();
const scramble = (s) => s.replace(/[A-Za-z0-9À-ÿ]/g, () => String.fromCharCode(97 + Math.floor(Math.random() * 26)));
function lockEl(a) {
  if (a.dataset.glock) return;
  a.dataset.glock = '1'; a.classList.add('glock'); a.setAttribute('tabindex', '-1'); a.setAttribute('aria-disabled', 'true');
  if (a.dataset.name != null) { a.dataset.glname = a.dataset.name; a.dataset.name = ''; }
  const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim()) { lockOrig.set(n, n.nodeValue); n.nodeValue = scramble(n.nodeValue); }
  a.querySelectorAll('img').forEach((im) => { im.dataset.glsrc = im.getAttribute('src') || ''; im.src = PH_IMG; im.removeAttribute('srcset'); im.alt = ''; });
  const b = document.createElement('span'); b.className = 'glbadge'; b.textContent = '🔒 Tijdelijk op slot'; a.appendChild(b);
}
function unlockEl(a) {
  if (!a.dataset.glock) return;
  const w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (lockOrig.has(n)) { n.nodeValue = lockOrig.get(n); lockOrig.delete(n); }
  a.querySelectorAll('img').forEach((im) => { if (im.dataset.glsrc != null) { im.src = im.dataset.glsrc; delete im.dataset.glsrc; } });
  const b = a.querySelector('.glbadge'); if (b) b.remove();
  if (a.dataset.glname != null) { a.dataset.name = a.dataset.glname; delete a.dataset.glname; }
  a.classList.remove('glock'); a.removeAttribute('tabindex'); a.removeAttribute('aria-disabled'); delete a.dataset.glock;
}
let hubBusy = false;
function hubLocks() {
  if (!IS_HUB || !LOCKS || hubBusy) return;
  hubBusy = true; lockCss();
  try {
    document.querySelectorAll('a.card[href], a.slide[href], #recent a[href], #favs a[href]').forEach((a) => {
      const m = /^([\w-]+)\/$/.exec(a.getAttribute('href') || ''); if (!m) return;
      lockedFor(m[1]) ? lockEl(a) : unlockEl(a);
    });
    document.querySelectorAll('#bGame option').forEach((o) => { const id = (o.value || '').split(':')[0]; const l = !!id && lockedFor(id); o.hidden = l; o.disabled = l; });
    const sel = $('bGame'); if (sel && sel.selectedOptions[0] && sel.selectedOptions[0].disabled) { sel.value = ''; renderBoard(); }
  } finally { setTimeout(() => { hubBusy = false; }, 0); }
}
function lockOverlay(title, text) {
  lockCss();
  try { document.exitPointerLock && document.exitPointerLock(); } catch (e) { /* */ }
  const bar = document.getElementById('glBar'); if (bar) bar.remove();
  let o = document.getElementById('glOv'); if (!o) { o = document.createElement('div'); o.id = 'glOv'; document.body.appendChild(o); }
  o.innerHTML = `<div style="font-size:64px">🔒</div><h2>${title}</h2><p>${text}</p><a href="${new URL('./', import.meta.url).href}">← Terug naar de games</a>`;
  ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart'].forEach((ev) => o.addEventListener(ev, (e) => e.stopPropagation()));
}
function lockClear() {
  clearInterval(lockTimer); lockTimer = 0; lockShown = false;
  const o = document.getElementById('glOv'); if (o) o.remove();
  const b = document.getElementById('glBar'); if (b) b.remove();
}
function gameLock() {
  if (IS_HUB || !authKnown || LOCKS === null) return;
  const locked = lockedFor(gameIdNow());
  if (!locked) { if (lockShown) lockClear(); lockFirst = false; return; }
  if (lockShown) return;
  lockShown = true;
  if (lockFirst) { lockFirst = false; lockOverlay('Deze game is tijdelijk op slot', 'Er wordt aan gewerkt. Probeer het later nog eens!'); return; }
  lockFirst = false; lockCss();
  lockWarnEnd = Date.now() + 60000;
  const bar = document.createElement('div'); bar.id = 'glBar'; document.body.appendChild(bar);
  const tick = () => {
    const left = Math.ceil((lockWarnEnd - Date.now()) / 1000);
    if (left <= 0) { clearInterval(lockTimer); lockTimer = 0; try { push(true); } catch (e) { /* */ } lockOverlay('Je bent uit de game gezet', 'Deze game is op slot gezet. Je voortgang is opgeslagen.'); setTimeout(() => { if (document.getElementById('glOv')) location.href = new URL('./', import.meta.url).href; }, 2500); return; }
    bar.textContent = `⚠️ Deze game gaat op slot! Rond af: je moet er over ${left} seconde${left === 1 ? '' : 'n'} uit zijn, anders word je eruit gezet.`;
  };
  tick(); lockTimer = setInterval(tick, 500);
}
function lockEval() { if (IS_HUB) hubLocks(); else gameLock(); }
function watchLocks() {
  try {
    fb.onSnapshot(fb.doc(fb.db, 'site', 'locks'), (s) => { LOCKS = { games: (s.exists() && s.data().games) || {} }; lockEval(); }, () => { LOCKS = { games: {} }; lockEval(); });
  } catch (e) { LOCKS = { games: {} }; }
  if (IS_HUB) {
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.glock')) { e.preventDefault(); e.stopPropagation(); } }, true);
    ['recent', 'favs'].forEach((id) => { const el = document.getElementById(id); if (el) new MutationObserver(() => requestAnimationFrame(hubLocks)).observe(el, { childList: true }); });
  }
}

// ---------- Start ----------
(async () => {
  if (IS_HUB) {
    hubUI(); $('bGame').addEventListener('change', renderBoard);
    $('bList').addEventListener('click', (e) => { const li = e.target.closest('[data-uid]'); if (li) openProfile(li.dataset.uid); });
    $('bLvl').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) { boardLvl[$('bGame').value] = +b.dataset.l; renderBoard(); } });
    $('profModal').addEventListener('click', (e) => { if (e.target.id === 'profModal' || e.target.closest('#profClose')) $('profModal').classList.remove('open'); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') $('profModal').classList.remove('open'); });
    $('acctProfile').addEventListener('click', () => { $('acctMenu').classList.remove('open'); if (user) openProfile(user.uid); });
  }
  try { await loadFb(); fbReadyRes(true); watchLocks(); } catch (e) { fbReadyRes(false); console.warn('Firebase niet geladen (offline?)', e); return; }
  fb.onAuthStateChanged(fb.auth, async (u) => {
    user = u; authKnown = true; ready = false; acctUI(); lockEval();
    if (IS_HUB) renderSug();
    if (!u) { if (IS_HUB) renderBoard(); if (IS_HUB && localStorage.getItem(GUEST_KEY) !== '1') gate(true); return; }
    localStorage.removeItem(GUEST_KEY);
    if (u.uid === ADMIN_UID) adminTools();
    if (IS_HUB) { gate(false); setStatus('busy'); }
    try {
      await pull();
      const n = applyIn(remote);        // nieuwste/beste van account + deze browser samenvoegen
      if (IS_HUB) { if (window.renderRecords) window.renderRecords(); }
      else if (n > 0) {
        // in een game: de game had de oude stand al geladen -> één keer opnieuw laden met de nieuwe stand
        let lastR = 0; try { lastR = +sessionStorage.getItem('ga_sync_reload') || 0; } catch (e) { /* ok */ }
        if (Date.now() - lastR > 60000) { try { sessionStorage.setItem('ga_sync_reload', Date.now()); } catch (e) { /* ok */ } location.reload(); return; }
      }
      ready = true;
      RN.personal(myNotes);              // persoonlijke melding van de admin (na het eventueel herladen)
      if (pendingName && !myName) { try { await setName(pendingName); } catch (e) { /* later in het menu */ } }
      pendingName = '';
      if (IS_HUB) acctUI();
      await push(true);
      if (IS_HUB) { loadBoard(); loadSug(); }
    } catch (e) {
      if (killed) return;
      setStatus('error', e);
      if (IS_HUB) { const m = $('acctMenu'); if (m) $('acctErr').textContent = errText(e); }
    }
  });
  if (IS_HUB) { loadBoard(); setInterval(loadBoard, 60000); loadAnnouncement(); initSug(); loadSug(); }
  // regelmatig en bij weggaan opslaan
  setInterval(() => push(false), 15000);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(false); });
  addEventListener('pagehide', () => push(false));
})();


// ---------- Suggesties (startpagina): iedereen leest, ingelogden sturen in, alleen de admin beheert ----------
const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); if (s < 60) return 'zojuist'; if (s < 3600) return Math.floor(s / 60) + ' min geleden'; if (s < 86400) return Math.floor(s / 3600) + ' uur geleden'; const d = Math.floor(s / 86400); return d === 1 ? 'gisteren' : d + ' dagen geleden'; };
const SUG_ST = { open: '💡 Nieuw', gepland: '🛠️ Gepland', toegevoegd: '✅ Toegevoegd', gesloten: 'Gesloten' };
let sugAll = [], sugTab = 'open', sugMail = {};
const escS = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const isAdmin = () => !!user && user.uid === ADMIN_UID;
async function loadSug() {
  if (!fb || !document.getElementById('sugList')) return;
  try {
    const snap = await fb.getDocs(fb.collection(fb.db, 'suggestions'));
    sugAll = snap.docs.map((d) => ({ id: d.id, ...d.data() })).map((x) => ({ ...x, name: cleanName(x.name), t: x.created && x.created.toMillis ? x.created.toMillis() : (+x.created || 0) }));
    sugAll.sort((p, q) => q.t - p.t);
  } catch (e) { sugAll = null; }
  if (user && ready && sugAll) sugNotify();
  // alleen voor de admin: e-mailadressen opzoeken in de accountlijst (die mag alleen de admin lezen)
  if (isAdmin() && sugAll && !Object.keys(sugMail).length) { try { const us = await fb.getDocs(fb.collection(fb.db, 'users')); us.docs.forEach((d) => { sugMail[d.id] = d.data().email || ''; }); } catch (e) { /* geen toegang */ } }
  renderSug();
}
let sugShow = 6, sugSort = 'new';
const sugVotes = (x) => (Array.isArray(x.votes) ? x.votes : []);
const canVote = (x) => x.status === 'open' || x.status === 'gepland';
const sugColor = (n) => { let h = 0; for (const ch of String(n)) h = (h * 31 + ch.charCodeAt(0)) % 360; return `hsl(${h} 80% 68%)`; };
function voteBtn(x) {
  const v = sugVotes(x), mine = !!user && v.includes(user.uid), own = !!user && x.uid === user.uid, open = canVote(x);
  const tip = !open ? 'Stemmen is gesloten' : own ? 'Dit is je eigen idee' : mine ? 'Stem weghalen' : 'Stem op dit idee';
  return `<button type="button" class="vote${mine ? ' on' : ''}" data-vote="${escS(x.id)}" title="${tip}" aria-label="${tip} (${v.length} stemmen)" aria-pressed="${mine}"${!open || own ? ' disabled' : ''}><span class="th">👍</span><b>${v.length}</b></button>`;
}
let toastT = 0;
function sugToast(t) { const el = document.getElementById('sugToast'); if (!el) return; el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200); }
function renderSug() {
  const ul = document.getElementById('sugList'); if (!ul) return;
  // ingelogd: tekstvak, anders een knop om in te loggen
  const form = document.getElementById('sugForm'), lg = document.getElementById('sugLogin');
  if (form && lg) { form.hidden = !user; lg.hidden = !!user; }
  const more = document.getElementById('sugMore');
  if (sugAll === null) { ul.innerHTML = '<li class="sempty"><div class="big">📡</div>Suggesties konden niet geladen worden.</li>'; if (more) more.hidden = true; return; }
  const isOpen = (x) => x.status === 'open' || x.status === 'gepland';
  const want = (x) => sugTab === 'open' ? isOpen(x) : x.status === sugTab;
  const list = sugAll.filter(want);
  if (sugSort === 'top') list.sort((p, q) => sugVotes(q).length - sugVotes(p).length || q.t - p.t);
  // 🔥 bij de 3 open suggesties met de meeste stemmen (minstens 3)
  const hot = new Set(sugAll.filter((x) => canVote(x) && sugVotes(x).length >= 3).sort((p, q) => sugVotes(q).length - sugVotes(p).length).slice(0, 3).map((x) => x.id));
  const nOpen = sugAll.filter(isOpen).length;
  document.getElementById('sugCount').textContent = nOpen + ' open';
  const cnt = { open: nOpen, toegevoegd: sugAll.filter((x) => x.status === 'toegevoegd').length, gesloten: sugAll.filter((x) => x.status === 'gesloten').length };
  for (const k in cnt) { const el = document.getElementById('sugN_' + k); if (el) el.textContent = cnt[k]; }
  if (!list.length) { ul.innerHTML = `<li class="sempty"><div class="big">${sugTab === 'open' ? '💡' : sugTab === 'toegevoegd' ? '✅' : '📭'}</div>${sugTab === 'open' ? 'Nog geen open suggesties. Wees de eerste!' : 'Nog niets hier.'}</li>`; if (more) more.hidden = true; return; }
  const adm = isAdmin();
  ul.innerHTML = list.slice(0, sugShow).map((x, i) => { const nm = x.name || 'Speler'; return `<li class="s-${escS(x.status)}" data-sid="${escS(x.id)}" style="animation-delay:${Math.min(i, 12) * 0.03}s">
    <div class="sugtop"><span class="sav" style="background:${sugColor(nm)}">${escS(nm.trim().charAt(0).toUpperCase() || '?')}</span><div class="sugwho"><b>${escS(nm)}</b><span>${x.t ? ago(x.t) : ''}</span></div><span class="sbadge ${escS(x.status)}">${SUG_ST[x.status] || escS(x.status)}</span></div>
    <div class="sugtxt">${escS(x.text || '')}</div>
    <div class="sugfoot">${hot.has(x.id) ? '<span class="sughot">🔥 Populair</span>' : ''}${voteBtn(x)}</div>
    ${adm ? `<div class="sugadm" data-id="${x.id}">${x.status !== 'gepland' ? '<button data-st="gepland">🛠️ Gepland</button>' : ''}${x.status !== 'toegevoegd' ? '<button data-st="toegevoegd">✅ Toegevoegd</button>' : ''}${x.status !== 'gesloten' ? '<button data-st="gesloten">✕ Sluiten</button>' : ''}${x.status !== 'open' ? '<button data-st="open">↺ Weer open</button>' : ''}<button class="del" data-del="1">🗑️ Verwijderen</button><small style="color:#8c8c8c;align-self:center">${escS(sugMail[x.uid] || '')}</small></div>` : ''}
  </li>`; }).join('');
  if (more) { const rest = list.length - sugShow; more.hidden = rest <= 0; more.textContent = `Meer laten zien (${rest})`; }
}
// ---------- Meldingen: jouw idee (of een idee waar jij op stemde) staat gepland of is toegevoegd ----------
const NOTE_KEY = 'arcade_sugnotes';
function sugNotify() {
  let seen; try { seen = JSON.parse(localStorage.getItem(NOTE_KEY)) || []; } catch (e) { seen = []; }
  if (!Array.isArray(seen)) seen = [];
  const fresh = [];
  for (const x of sugAll) {
    if (x.status !== 'gepland' && x.status !== 'toegevoegd') continue;
    const own = x.uid === user.uid, voted = sugVotes(x).includes(user.uid);
    if (!own && !voted) continue;
    const key = x.id + ':' + x.status;
    if (seen.includes(key)) continue;
    fresh.push({ x, own }); seen.push(key);
  }
  if (!fresh.length) return;
  fresh.sort((p, q) => q.own - p.own);   // je eigen idee eerst
  try { localStorage.setItem(NOTE_KEY, JSON.stringify(seen.slice(-300))); } catch (e) { /* vol */ }   // gaat mee naar je account: maar één keer
  showNotes(fresh);
}
function showNotes(list) {
  let box = document.getElementById('sugNotes');
  if (!box) { box = document.createElement('div'); box.id = 'sugNotes'; document.body.appendChild(box); }
  const cut = (t) => (t.length > 90 ? t.slice(0, 88).trimEnd() + '…' : t);
  const card = ({ x, own }, i) => {
    const pl = x.status === 'gepland';
    const title = own ? (pl ? '🛠️ Je idee staat gepland!' : '✅ Je idee is toegevoegd!') : (pl ? '🛠️ Een idee waar jij op stemde staat gepland!' : '✅ Een idee waar jij op stemde is toegevoegd!');
    const sub = pl ? 'Bas gaat ermee aan de slag.' : 'Probeer het meteen uit!';
    return `<div class="snote ${pl ? 'pl' : 'ok'}" data-sid="${escS(x.id)}" style="animation-delay:${i * 0.12}s"><button class="snx" aria-label="Sluiten">✕</button><b>${title}</b><q>${escS(cut(x.text || ''))}</q><small>${sub}</small><button class="snb">Bekijk</button></div>`;
  };
  const max = innerWidth < 620 ? 2 : 3, shown = list.slice(0, max);
  box.innerHTML += shown.map(card).join('') + (list.length > max ? `<div class="snmore">+${list.length - max} meer: kijk bij Suggesties</div>` : '');
  if (!box.dataset.on) {
    box.dataset.on = '1';
    box.addEventListener('click', (e) => {
      const n = e.target.closest('.snote'); if (!n) return;
      if (e.target.closest('.snb')) {
        const x = sugAll && sugAll.find((s) => s.id === n.dataset.sid);
        if (x) {
          sugTab = x.status === 'toegevoegd' ? 'toegevoegd' : 'open'; sugSort = 'new';
          document.querySelectorAll('.sugtabs button').forEach((b) => b.classList.toggle('on', b.dataset.s === sugTab));
          document.querySelectorAll('.sugsort button').forEach((b) => b.classList.toggle('on', b.dataset.o === 'new'));
          const idx = sugAll.filter((s) => (sugTab === 'open' ? s.status === 'open' || s.status === 'gepland' : s.status === sugTab)).findIndex((s) => s.id === x.id);
          sugShow = Math.max(6, idx + 1); renderSug();
          const li = document.querySelector(`#sugList li[data-sid="${CSS.escape(x.id)}"]`);
          if (li) { li.scrollIntoView({ behavior: 'smooth', block: 'center' }); li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash'); }
        }
      }
      n.classList.add('out'); setTimeout(() => { n.remove(); const more = box.querySelector('.snmore'); if (more && !box.querySelector('.snote')) more.remove(); }, 250);
    });
  }
}
function sugMsg(t, cls) { const m = document.getElementById('sugMsg'); if (m) { m.textContent = t; m.className = cls || ''; } }
function initSug() {
  const form = document.getElementById('sugForm'); if (!form) return;
  const ta = document.getElementById('sugText');
  const upd = () => { const n = ta.value.length, l = document.getElementById('sugLeft'); l.textContent = `${n}/300`; l.className = n >= 300 ? 'full' : n >= 260 ? 'warn' : ''; document.getElementById('sugBtn').classList.toggle('ready', ta.value.trim().length >= 5); };
  ta.addEventListener('input', upd);
  const lg = document.getElementById('sugLogin'); if (lg) lg.addEventListener('click', () => gate(true));
  const more = document.getElementById('sugMore'); if (more) more.addEventListener('click', () => { sugShow += 6; renderSug(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = ta.value.trim();
    if (!user) { sugMsg('Log eerst in om een suggestie in te sturen.', 'err'); return; }
    if (text.length < 5) { sugMsg('Schrijf iets meer (minimaal 5 tekens).', 'err'); return; }
    const last = +localStorage.getItem('ga_sug_last') || 0;
    if (Date.now() - last < 60000) { sugMsg('Even wachten: één suggestie per minuut.', 'err'); return; }
    const btn = document.getElementById('sugBtn'); btn.disabled = true;
    try {
      const id = user.uid + '_' + Date.now();
      await fb.setDoc(fb.doc(fb.db, 'suggestions', id), { text, name: myName || 'Speler', uid: user.uid, status: 'open', created: fb.serverTimestamp() });
      localStorage.setItem('ga_sug_last', Date.now());
      ta.value = ''; upd();
      sugMsg('Bedankt! Je suggestie staat erbij.', 'ok'); sugTab = 'open';
      document.querySelectorAll('.sugtabs button').forEach((b) => b.classList.toggle('on', b.dataset.s === 'open'));
      await loadSug();
    } catch (err) { sugMsg('Insturen lukte niet: ' + (err.code || err.message), 'err'); }
    btn.disabled = false;
  });
  document.querySelectorAll('.sugtabs button').forEach((b) => b.addEventListener('click', () => {
    sugTab = b.dataset.s; sugShow = 6; document.querySelectorAll('.sugtabs button').forEach((x) => x.classList.toggle('on', x === b)); renderSug();
  }));
  document.querySelectorAll('.sugsort button').forEach((b) => b.addEventListener('click', () => {
    sugSort = b.dataset.o; sugShow = 6; document.querySelectorAll('.sugsort button').forEach((x) => x.classList.toggle('on', x === b)); renderSug();
  }));
  document.getElementById('sugList').addEventListener('click', async (e) => {
    const vb = e.target.closest('[data-vote]');
    if (vb) {   // 👍 stemmen: meteen tonen, daarna opslaan (bij een fout terugdraaien)
      if (!user) { gate(true); return; }
      const x = sugAll && sugAll.find((s) => s.id === vb.dataset.vote); if (!x || !canVote(x) || x.uid === user.uid) return;
      const had = sugVotes(x).includes(user.uid), before = sugVotes(x);
      x.votes = had ? before.filter((u) => u !== user.uid) : before.concat(user.uid);
      renderSug();
      if (!had) { const nb = document.querySelector(`[data-vote="${CSS.escape(x.id)}"]`); if (nb) nb.classList.add('pop'); }
      try { await fb.updateDoc(fb.doc(fb.db, 'suggestions', x.id), { votes: had ? fb.arrayRemove(user.uid) : fb.arrayUnion(user.uid) }); }
      catch (err) { x.votes = before; renderSug(); sugToast(err && err.code === 'permission-denied' ? 'Stemmen lukt nog niet: de Firebase-regels moeten nog worden bijgewerkt.' : 'Stemmen lukte niet. Probeer het zo nog eens.'); }
      return;
    }
    const b = e.target.closest('button'); if (!b || !isAdmin()) return;
    const id = b.closest('.sugadm').dataset.id;
    try {
      if (b.dataset.del) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Zeker?'; return; } await fb.deleteDoc(fb.doc(fb.db, 'suggestions', id)); }
      else await fb.setDoc(fb.doc(fb.db, 'suggestions', id), { status: b.dataset.st }, { merge: true });
      await loadSug();
    } catch (err) { b.textContent = 'Lukt niet: ' + (err.code || err.message); }
  });
}

// ---------- Automatisch bijwerken na een nieuwe versie van de site ----------
(() => {
  const mine = (document.querySelector('meta[name="site-build"]') || {}).content;
  if (!mine) return;
  const vurl = new URL('version.json', import.meta.url);
  let pending = null, bar = null, deadline = 0, note = '';
  const esc2 = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const GRACE = 60 * 1000; // in een game: uiterlijk na 1 minuut
  async function go(build) {
    // eerst nog even opslaan, dan de nieuwe versie laden (met ?u= zodat de cache wordt overgeslagen)
    try { await Promise.race([push(true), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* toch door */ }
    try { sessionStorage.setItem('ga_upd_try', build + '|' + Date.now()); } catch (e) { /* privé-modus */ }
    const u = new URL(location.href); u.searchParams.set('u', build);
    location.replace(u.toString());
  }
  function showBar(build) {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'updBar';
    bar.innerHTML = '<span>🔄 Er is een nieuwe versie van de site!</span><small id="updLeft"></small><button id="updGo">Nu bijwerken</button>' + (note ? `<small style="flex-basis:100%;text-align:center;color:#bdbdbd;font-weight:600;font-size:12px">Nieuw: ${esc2(note)}</small>` : '');
    bar.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 24px);padding:10px 12px 10px 16px;border-radius:14px;background:#15181f;color:#fff;border:1px solid rgba(255,210,63,.5);box-shadow:0 10px 30px rgba(0,0,0,.5);font:700 14px system-ui,sans-serif';
    document.body.appendChild(bar);
    const b = bar.querySelector('#updGo');
    b.style.cssText = 'background:#ffd23f;color:#111;border:0;border-radius:10px;padding:8px 14px;font:800 14px system-ui,sans-serif;cursor:pointer';
    b.onclick = () => go(build);
    bar.querySelector('#updLeft').style.cssText = 'color:#9aa1ab;font-weight:600';
  }
  // startscherm: groot verplicht scherm dat je niet kunt wegklikken
  function bigModal(build) {
    const m = document.createElement('div');
    m.id = 'updModal';
    m.innerHTML = `<div class="ub"><div class="ui"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg></div><h2>Nieuwe update!</h2><p>Er staat een nieuwe versie van Game Arcade klaar. Werk de site bij om verder te spelen.</p><button id="updNow">Nu bijwerken</button><small id="updAuto"></small>${note ? `<div class="un"><b>Nieuw</b>${esc2(note)}</div>` : ''}</div>`;
    m.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,5,5,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;animation:updIn .35s ease both';
    const st = document.createElement('style');
    st.textContent = '@keyframes updIn{from{opacity:0}to{opacity:1}}@keyframes updSpin{to{transform:rotate(360deg)}}#updModal .ub{width:min(560px,100%);text-align:center;background:#121212;border:1px solid rgba(255,255,255,.18);border-radius:26px;padding:44px 32px 34px;box-shadow:0 40px 120px rgba(0,0,0,.7)}#updModal .ui{width:96px;height:96px;margin:0 auto 18px;border-radius:50%;background:#fff;color:#0a0a0a;display:grid;place-items:center;font-size:48px;animation:updSpin 3s linear infinite}#updModal h2{margin:0 0 12px;font-size:clamp(34px,7vw,54px);font-weight:900;letter-spacing:-1.5px;text-transform:uppercase;line-height:1}#updModal p{margin:0 auto 26px;max-width:420px;color:#bdbdbd;font-size:18px;line-height:1.5}#updModal button{width:100%;height:64px;border:0;border-radius:16px;background:#fff;color:#0a0a0a;font:900 22px system-ui,sans-serif;cursor:pointer}#updModal button:hover{background:#d9d9d9}#updModal small{display:block;margin-top:14px;color:#8c8c8c;font-size:14px}#updModal .un{margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,.1);color:#bdbdbd;font-size:13px;line-height:1.5}#updModal .un b{display:block;margin-bottom:4px;color:#fff;font-size:11px;letter-spacing:2px;text-transform:uppercase}';
    document.head.appendChild(st); document.body.appendChild(m);
    document.body.style.overflow = 'hidden';
    const btn = m.querySelector('#updNow');
    btn.onclick = () => { btn.textContent = 'Bijwerken…'; btn.disabled = true; go(build); };
    let left = 15;
    const t = () => { m.querySelector('#updAuto').textContent = `Automatisch over ${left} seconden`; if (left-- <= 0) btn.click(); };
    t(); setInterval(t, 1000);
  }
  function tick() {
    if (!pending) return;
    const left = Math.max(0, deadline - Date.now());
    const el = document.getElementById('updLeft');
    if (el) el.textContent = `Automatisch over ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
    if (!left) go(pending);
  }
  async function check() {
    let build;
    try { const r = await fetch(vurl + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); build = j.build; note = j.note || ''; } catch (e) { return; }
    if (!build || build === mine) return;
    // net geprobeerd en nog steeds oud (GitHub is nog bezig)? Even wachten
    try { const [b, t] = (sessionStorage.getItem('ga_upd_try') || '').split('|'); if (b === build && Date.now() - +t < 120000) return; } catch (e) { /* ok */ }
    if (pending) return;
    pending = build;
    // op de startpagina of als niemand kijkt: meteen. In een game: melding, zodat je je potje kunt afmaken
    if (document.hidden) return go(build);
    if (IS_HUB) return bigModal(build);
    deadline = Date.now() + GRACE;
    showBar(build); tick(); setInterval(tick, 1000);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && pending) go(pending); else if (!document.hidden) check(); });
  setTimeout(check, 1500);
  setInterval(check, 15000);
})();

// ---------- Melding als de admin records van een game voor iedereen wist ----------
// Elke minuut (en als je terugkomt naar het tabblad) kijken of er een nieuwe reset is.
// Speel je die game nu: groot scherm en de game laadt opnieuw (zodat oude records nooit terugkomen).
// Anders: een kaartje met 'Spelen'. Ook zonder inloggen; maar één keer per melding.
// Ook persoonlijke meldingen (de admin wiste alleen jouw records): die staan in je account.
const RN = (() => {
  const SEEN = 'ga_resetnotes_seen';
  const here = IS_HUB ? '' : location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '').split('/').pop();
  const escN = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const keysOf = (game) => {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k) continue;
      if (game === '*') { if (/^(arcade_|tt2_)/.test(k) && !/^arcade_(settings|mtimes|recent|favs|news_seen|sugnotes)$/.test(k)) out.push(k); }
      else if (game === 'race') { if (k.startsWith('tt2_bests') || k === 'tt2_unlockall' || k.startsWith('tt2_ghost')) out.push(k); }
      else if (new RegExp(`^arcade_(best_)?${game}(_|2_|$)`).test(k)) out.push(k);
    }
    return out;
  };
  // alleen gegevens van vóór de reset wissen (wat je daarna hebt gehaald, blijft staan)
  function wipeBefore(game, t) {
    let mt = {}; try { mt = JSON.parse(localStorage.getItem('arcade_mtimes')) || {}; } catch (e) { mt = {}; }
    let n = 0;
    for (const k of keysOf(game)) if (!(mt[k] > t)) { localStorage.removeItem(k); n++; }
    return n;
  }
  function css() {
    if (document.getElementById('rnCss')) return;
    const st = document.createElement('style'); st.id = 'rnCss';
    st.textContent = `#rnBox{position:fixed;right:16px;bottom:16px;z-index:9500;display:flex;flex-direction:column;gap:10px;width:min(360px,calc(100% - 32px));font:600 13px system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff}
.rnCard{position:relative;padding:14px 16px 14px 18px;border-radius:16px;background:#141414;border:1px solid rgba(255,90,90,.55);box-shadow:0 18px 50px rgba(0,0,0,.6);overflow:hidden;animation:rnIn .45s cubic-bezier(.2,.9,.3,1.2) both}
.rnCard::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:#ff5a5a}
.rnCard b{display:block;font-size:15px;font-weight:900;padding-right:26px;line-height:1.3}.rnCard q{display:block;margin-top:5px;color:#e6e6e6;font-size:13.5px;line-height:1.45;font-style:italic}
.rnCard a{display:inline-block;margin-top:9px;padding:7px 14px;border-radius:10px;background:#fff;color:#111;font-weight:800;text-decoration:none}
.rnCard .rnx{position:absolute;top:10px;right:10px;width:26px;height:26px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:none;color:#fff;font-size:11px;cursor:pointer}
@keyframes rnIn{from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}}
#rnModal{position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,5,5,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff}
#rnModal .ub{width:min(520px,100%);text-align:center;background:#121212;border:1px solid rgba(255,90,90,.45);border-radius:26px;padding:40px 30px 30px;box-shadow:0 40px 120px rgba(0,0,0,.7)}
#rnModal .ic{font-size:56px;margin-bottom:8px}#rnModal h2{margin:0 0 10px;font-size:clamp(26px,6vw,40px);font-weight:900;letter-spacing:-1px;line-height:1.1}
#rnModal p{margin:0 auto 22px;max-width:420px;color:#bdbdbd;font-size:16px;line-height:1.5}#rnModal p i{display:block;margin-top:10px;color:#fff}
#rnModal button{width:100%;height:58px;border:0;border-radius:16px;background:#fff;color:#0a0a0a;font:900 20px system-ui,sans-serif;cursor:pointer}#rnModal small{display:block;margin-top:12px;color:#8c8c8c;font-size:14px}`;
    document.head.appendChild(st);
  }
  function card(n, mine) {
    css();
    let box = document.getElementById('rnBox');
    if (!box) { box = document.createElement('div'); box.id = 'rnBox'; document.body.appendChild(box); box.addEventListener('click', (e) => { const x = e.target.closest('.rnx'); if (x) x.closest('.rnCard').remove(); }); }
    const all = n.game === '*';
    const link = all ? '' : `<a href="${new URL(n.game + '/', import.meta.url).href}">Spelen</a>`;
    box.insertAdjacentHTML('beforeend', `<div class="rnCard"><button class="rnx" aria-label="Sluiten">✕</button><b>🗑️ ${mine ? (all ? 'Al je records zijn gewist' : 'Je records zijn gewist: ' + escN(n.naam)) : 'Records gewist: ' + escN(n.naam)}</b>${n.reason ? `<q>${escN(n.reason)}</q>` : `<q>${mine ? 'De beheerder heeft je records gewist.' : all ? 'Alle records zijn gewist. Iedereen begint opnieuw!' : 'Iedereen begint opnieuw. Wie haalt als eerste het nieuwe record?'}</q>`}${link}</div>`);
  }
  let modalOn = false;
  function modal(n, mine) {
    if (modalOn) return; modalOn = true; css();
    const m = document.createElement('div'); m.id = 'rnModal';
    m.innerHTML = `<div class="ub"><div class="ic">🗑️</div><h2>${mine ? 'Je records zijn gewist' : 'Records gewist!'}</h2><p>${mine ? (n.game === '*' ? 'Al je records zijn net gewist door de beheerder.' : `Je records van <b>${escN(n.naam)}</b> zijn net gewist door de beheerder.`) : `De records van <b>${escN(n.naam)}</b> zijn net gewist. Iedereen begint opnieuw.`}${n.reason ? `<i>"${escN(n.reason)}"</i>` : ''}</p><button id="rnGo">Opnieuw beginnen</button><small id="rnAuto"></small></div>`;
    document.body.appendChild(m); document.body.style.overflow = 'hidden';
    const go = () => { const u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36)); location.replace(u.toString()); };
    m.querySelector('#rnGo').onclick = go;
    let left = 10; const tick = () => { m.querySelector('#rnAuto').textContent = `De game start opnieuw over ${left} seconden`; if (left-- <= 0) go(); };
    tick(); setInterval(tick, 1000);
  }
  async function check() {
    if (!(await fbReady)) return;
    let list = [];
    try { const s = await fb.getDoc(fb.doc(fb.db, 'site', 'resets')); list = (s.exists() && s.data().list) || []; } catch (e) { return; }
    let seen; try { seen = JSON.parse(localStorage.getItem(SEEN)) || []; } catch (e) { seen = []; }
    const now = Date.now(); let changed = false, wiped = false;
    for (const n of list) {
      if (!n || !n.id || seen.includes(n.id) || now - n.t > 14 * 864e5) continue;
      seen.push(n.id); changed = true;
      if (wipeBefore(n.game, n.t)) wiped = true;
      if (!IS_HUB && (n.game === '*' || n.game === here)) modal(n);   // je speelt deze game nu: opnieuw laden
      else card(n);
    }
    if (changed) try { localStorage.setItem(SEEN, JSON.stringify(seen.slice(-60))); } catch (e) { /* vol */ }
    if (wiped && IS_HUB && window.renderRecords) window.renderRecords();
    // ingelogd: ook je eigen account nakijken op persoonlijke meldingen
    if (user && ready && !killed) { try { await pull(); personal(myNotes); } catch (e) { /* later opnieuw */ } }
  }
  // persoonlijk: maar één keer per speler, ook op andere apparaten (onthouden in je account)
  function personal(notes) {
    if (!notes || !notes.length) return;
    const PK = 'arcade_pnotes_seen';
    let seen; try { seen = JSON.parse(localStorage.getItem(PK)) || []; } catch (e) { seen = []; }
    try { const r = JSON.parse(remote[PK] || '[]'); if (Array.isArray(r)) for (const x of r) if (!seen.includes(x)) seen.push(x); } catch (e) { /* */ }
    const now = Date.now(); let changed = false;
    for (const n of notes) {
      if (!n || !n.id || seen.includes(n.id) || now - n.t > 14 * 864e5) continue;
      seen.push(n.id); changed = true;
      if (!IS_HUB && (n.game === '*' || n.game === here)) modal(n, true); else card(n, true);
    }
    if (changed) try { localStorage.setItem(PK, JSON.stringify(seen.slice(-40))); } catch (e) { /* vol */ }
    if (changed && IS_HUB && window.renderRecords) window.renderRecords();
  }
  setTimeout(check, 2500);
  setInterval(check, 60000);
  addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  // losse melding (bijv. 'kies een nieuwe naam')
  function notice(title, text, href, label) {
    css();
    let box = document.getElementById('rnBox');
    if (!box) { box = document.createElement('div'); box.id = 'rnBox'; document.body.appendChild(box); box.addEventListener('click', (e) => { const x = e.target.closest('.rnx'); if (x) x.closest('.rnCard').remove(); }); }
    box.insertAdjacentHTML('beforeend', `<div class="rnCard"><button class="rnx" aria-label="Sluiten">✕</button><b>${escN(title)}</b><q>${escN(text)}</q>${href ? `<a href="${escN(href)}">${escN(label || 'Openen')}</a>` : ''}</div>`);
  }
  return { personal, notice };
})();
