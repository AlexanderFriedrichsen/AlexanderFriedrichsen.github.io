import { CARDS, Match, secret, words } from './game.js';
import { connect } from './net.js';
const $ = i => document.getElementById(i), H = ['Left', 'Middle', 'Right'], esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const C = i => CARDS[i], name = i => C(i)[0], cost = c => `Cost ${c[1]}, ${c[2] === null ? 'ploy' : 'force ' + c[2]}`;
const only = id => ['lobby', 'invite', 'join', 'dead', 'game'].forEach(x => { $(x).hidden = x !== id; });
const dead = text => { $('deadmsg').textContent = text; only('dead'); };

// ---- drawing ----
let match = null, sel = null, want = -1, V = null, L = [];
const from = () => !sel ? [] : L.filter(x => sel.t === 'c' ? (x.k === 0 || x.k === 2) && x.a === sel.i : x.k === 1 && x.a === sel.i);
const isPloy = x => C(V.hand[x.a].card)[2] === null;
function draw() {
  if (!match?.table) return;
  only('game');
  const v = V = match.table.view(match.seat), mine = match.myTurn; L = mine ? match.table.legal() : [];
  if (!mine) sel = null;
  const pay = mine && v.pending, opts = from(), pv = match.table.prize();
  document.title = v.result === null && mine ? 'Your turn - Glasshand' : 'Glasshand';
  $('score').innerHTML = `<span>Round ${v.round} of 10</span><span class="a">You<b>${v.score[0]}</b></span><span class="b">Opponent<b>${v.score[1]}</b></span>`;
  $('rule').hidden = !v.variant; $('rule').textContent = ['', 'Low tide: in a hall you both hold, less force wins.', 'Open table: cards arrive shown. Pay by veiling shown cards, fold veiled ones.', 'Moving prize: the 2-point hall moves from middle to right to left each round.'][v.variant];
  $('foelab').textContent = `Opponent's hand (${v.lists[1] ? 'Shade' : 'Lantern'} deck, ${v.deck_sizes[1]} left)`;
  $('melab').textContent = `Your hand (${v.lists[0] ? 'Shade' : 'Lantern'} deck, ${v.deck_sizes[0]} left)`;
  $('foe').innerHTML = v.opponent_hand.map(c => c.card === null ? '<div class="card mini v"><span class="st">Veiled</span></div>' : `<div class="card mini ${c.shown ? '' : 'v'}" title="${esc(C(c.card)[3])}"><strong>${name(c.card)}</strong><small>${cost(C(c.card))}</small><span class="st">${c.shown ? 'Shown' : 'Veiled, but seen'}</span></div>`).join('') || '<span>Empty</span>';
  const ags = (h, me) => v.board.filter(a => a.hall === h && a.yours === me).map(a => {
    const t = opts.some(x => x.k === 0 && x.c === a.id && isPloy(x)), mv = mine && !pay && me && L.some(x => x.k === 1 && x.a === a.id);
    return `<button class="ag ${t ? 'go' : ''}" data-ag="${a.id}" ${t || mv ? '' : 'tabindex="-1"'} title="${esc(C(a.card)[3])}"><span>${name(a.card)}</span><b>${a.force}</b></button>`;
  }).join('');
  $('halls').innerHTML = H.map((nm, h) => {
    const f = [match.table.total(match.seat, h), match.table.total(1 - match.seat, h)], w = match.table.winner(h), win = w === null ? -1 : w === match.seat ? 0 : 1;
    const go = opts.some(x => x.b === h && (x.k === 1 || x.k === 0 && !isPloy(x)));
    return `<div class="hall ${go ? 'go' : ''}" data-hall="${h}"><div class="side f">${ags(h, false)}</div><div class="mid"><b class="b ${win === 1 ? 'w' : ''}">${f[1]}</b><span>${nm}, ${h === pv ? 2 : 1} pt${h === pv ? 's' : ''}</span><b class="a ${win === 0 ? 'w' : ''}">${f[0]}</b></div><div class="side">${ags(h, true)}</div></div>`;
  }).join('');
  $('me').innerHTML = v.hand.map((c, i) => {
    const k = C(c.card), ok = L.some(x => (pay ? x.k === 4 : x.k === 0 || x.k === 2) && x.a === i);
    return `<button class="card ${c.shown ? '' : 'v'} ${pay && ok ? 'go' : ''} ${sel?.t === 'c' && sel.i === i || v.pending?.card === i ? 'sel' : ''}" data-card="${i}" ${ok ? '' : 'disabled'}><strong>${k[0]}</strong><small>${cost(k)}</small><small>${esc(k[3])}</small><span class="st">${c.shown ? 'Shown' : c.known ? 'Veiled, but seen' : 'Veiled'}</span></button>`;
  }).join('') || '<span>Empty</span>';
  $('say').innerHTML = say(v, mine, pay, opts);
  $('log').innerHTML = match.lines.map(([t, c]) => `<li class="${c || ''}">${c === 'r' ? '' : c === 'a' ? 'You: ' : 'Opponent: '}${esc(t)}</li>`).join(''); $('log').scrollTop = 1e9;
}
function say(v, mine, pay, opts) {
  if (match.error) return `<p>The game stopped: ${esc(match.error)}.</p><a class="btn" href="./">Make a new game</a>`;
  if (v.result !== null) {
    const d = v.score[0] - v.score[1], need = match.waiting, wants = match.seat === 1 && need.kind === 'again' && need.from === 1;
    return `<p>${d > 0 ? 'You win' : d < 0 ? 'You lose' : 'Draw'}, ${v.score[0]} to ${v.score[1]}.</p>`
      + (match.honest === null ? '' : match.honest ? '<p class="foe">Deck check passed: your opponent\'s deck was honest.</p>' : "<p>Deck check failed: your opponent's deck wasn't the one their browser promised.</p>")
      + (want === match.game ? '<p>Waiting for your opponent to accept the rematch…</p>' : `<button class="btn main" data-again>${wants ? 'Accept rematch' : 'Rematch'}, swap decks</button>`);
  }
  if (!mine) return `<p>${match.waiting.from === match.seat || match.table.turn === match.seat ? 'One moment…' : "Your opponent's turn."}</p>`;
  if (pay) return `<p>Paying for ${name(v.hand[v.pending.card].card)}: choose ${v.pending.left} card${v.pending.left > 1 ? 's' : ''} to ${v.variant === 2 ? 'veil' : 'show'}.</p>`;
  // What the opponent did since your last move, so you needn't scroll to the log.
  const news = []; for (let i = match.lines.length - 1; i >= 0 && match.lines[i][1] !== 'a'; i--) if (match.lines[i][1] === 'b' && !/ to pay$|^Ended/.test(match.lines[i][0])) news.unshift(match.lines[i][0]);
  const seen = new Set(), btns = opts.map(x => [x, words(match.table, match.seat, x, match.seat)]).filter(([, t]) => !seen.has(t) && seen.add(t));
  return (news.length ? `<p class="foe">Opponent: ${esc(news.join('. '))}.</p>` : '')
    + `<p>Your turn: ${v.actions_left} action${v.actions_left > 1 ? 's' : ''} left. ${v.last_turn_of_round ? 'Halls are scored after your turn.' : 'The opponent plays after you, then halls are scored.'}</p><div class="row">`
    + (sel ? btns.map(([x, t]) => `<button class="btn" data-do="${L.indexOf(x)}">${esc(t)}</button>`).join('') + '<button class="btn" data-x>Cancel</button>'
      : `<span style="align-self:center">Pick a card or one of your agents.</span><button class="btn" data-do="${L.length - 1}">End turn</button>`) + '</div>';
}
const act = x => { sel = null; match.act(x); };
$('halls').onclick = e => {
  const a = e.target.closest('[data-ag]'), h = e.target.closest('[data-hall]'); if (!match.myTurn || V.pending) return; const o = from();
  if (a) {
    const id = +a.dataset.ag, m = o.filter(x => x.k === 0 && x.c === id && isPloy(x));
    if (m.length === 1) return act(m[0]); if (m.length) return;
    if (!sel && L.some(x => x.k === 1 && x.a === id)) { sel = { t: 'a', i: id }; return draw(); }
  }
  if (h) { const m = o.filter(x => x.b === +h.dataset.hall && (x.k === 1 || x.k === 0 && !isPloy(x))); if (m.length === 1) act(m[0]); }
};
$('me').onclick = e => {
  const b = e.target.closest('[data-card]'); if (!b || !match.myTurn) return; const i = +b.dataset.card;
  if (V.pending) { const x = L.find(y => y.k === 4 && y.a === i); if (x) act(x); return; }
  sel = sel?.t === 'c' && sel.i === i ? null : { t: 'c', i }; draw();
};
$('say').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if ('do' in b.dataset) act(L[+b.dataset.do]); else if ('x' in b.dataset) { sel = null; draw(); } else if ('again' in b.dataset) { want = match.game; agree(); draw(); }
};
const agree = () => { if (match && want === match.game && match.waiting.kind === 'again') match.again(); };
$('all').innerHTML = CARDS.map(c => `<li><strong>${c[0]}</strong> (${cost(c).toLowerCase()}). ${esc(c[3])}</li>`).join('');
$('howlink').onclick = e => { e.preventDefault(); $('how').scrollIntoView(); }; // Keep the room in the address.

// ---- rooms ----
// A saved seat lets you reload, or close the page and open the link again.
const key = (room, seat) => `glasshand:${room}:${seat}`;
const load = (room, seat) => { try { return JSON.parse(localStorage.getItem(key(room, seat))); } catch { return null; } };
const store = (room, s) => { try { localStorage.setItem(key(room, s.seat), JSON.stringify({ ...s, at: Date.now() })); } catch { /* Private mode: play on, without reload. */ } };
const tidy = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('glasshand:') && !(JSON.parse(localStorage.getItem(k))?.at > Date.now() - 30 * 864e5)) localStorage.removeItem(k); } catch { /* Nothing to tidy. */ } };
/** Holds a seat for this tab; false if another open tab has it. */
const hold = (room, seat) => !navigator.locks ? Promise.resolve(true) : new Promise(ok => navigator.locks.request(key(room, seat), { ifAvailable: true }, l => { ok(!!l); return l && new Promise(() => {}); }));

function sit(room, s) {
  let link = null;
  const NET = { connecting: 'Connecting…', lost: 'Your opponent is disconnected. The game picks up where it was when they return.', absent: "Your friend's page isn't open right now. Still trying…",
    broker: "Can't reach the connection service. Still trying…", version: 'The two pages run different versions. Both of you: reload the page.' };
  const save = () => store(room, s);
  match = new Match({ ...s, send: (i, m) => link?.send(i, m), save, changed: () => queueMicrotask(() => { agree(); draw(); }) });
  if (s.seat === 0 && !match.table) { $('link').value = location.href; $('share').hidden = !navigator.share; only('invite'); }
  link = connect({ room, seat: s.seat, token: s.token, guest: s.guest, log: () => s.log, receive: (i, m) => match.receive(i, m), joined: g => { s.guest = g; save(); },
    status: st => {
      if (st === 'full') return dead('This game already has two players');
      if (st === 'version' && s.seat === 1 && !match.table) return dead('This page is out of date. Reload it to join.');
      $('net').textContent = NET[st] || ''; $('net').hidden = !NET[st] || st === 'connecting' && !match.table && s.seat === 0;
    } });
}
$('make').onclick = async () => {
  tidy(); const room = secret().slice(0, 12), s = { seat: 0, master: secret(), options: { variant: +$('var').value, list: +$('deck').value }, log: [], guest: null };
  await hold(room, 0); history.pushState(null, '', '#' + room); store(room, s); sit(room, s);
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('link').value); $('copied').textContent = 'Copied'; } catch { $('link').select(); $('copied').textContent = 'Press copy on your keyboard'; } };
$('share').onclick = () => navigator.share({ title: 'Glasshand', text: 'Play me at Glasshand', url: $('link').value }).catch(() => {});
addEventListener('hashchange', () => location.reload()); addEventListener('popstate', () => location.reload());
(async () => {
  const room = location.hash.slice(1);
  if (!/^[0-9a-f]{12}$/.test(room)) return only('lobby');
  const host = load(room, 0), other = load(room, 1);
  if (host && await hold(room, 0)) return sit(room, host);
  if (other) return await hold(room, 1) ? sit(room, other) : dead('This game is open in another tab');
  if (host) $('joinmsg').textContent = 'You made this game, and it is open in another tab. Join here only if you want to play both sides: it takes the seat you would send to a friend.';
  only('join');
  $('joingo').onclick = async () => { $('joingo').disabled = true; await hold(room, 1); const s = { seat: 1, master: secret(), token: secret(), log: [] }; store(room, s); only(''); sit(room, s); };
})();
