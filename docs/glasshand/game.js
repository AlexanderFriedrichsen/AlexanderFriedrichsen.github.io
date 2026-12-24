// Glasshand: rules, plus a two-player protocol with no server and no referee.
//
// Neither browser ever holds the other player's hidden cards. Each player shuffles their own deck
// and sends a salted hash of every card. The *opponent* then picks, blind, which one is drawn, so
// the owner can't choose their draws and the opponent can't see them. Showing a card sends its salt
// so the hash can be checked. After the game both players reveal their seed, and each browser
// checks that the other deck was honest.
//
// At every point exactly one player owes the next message, so the game is a single shared list of
// messages. Reloading replays the list; reconnecting sends whatever the other side is missing.

export const CARDS = [ // name, cost, force (null for a ploy), text
  ['Lamp Runner', 0, 1, 'When played, draw a card.'], ['Doorkeeper', 0, 2, ''], ['Stonecutter', 1, 3, ''], ['Quarry Giant', 3, 7, ''],
  ['Eavesdropper', 1, 1, "+1 force for each shown card in the opponent's hand (up to +4)."],
  ['Recluse', 1, 2, '+1 force for each veiled card in your hand (up to +4).'],
  ['Questioner', 1, 2, 'When played, the opponent shows a veiled card at random.'],
  ['Pickpocket', 2, 2, "When played, choose a shown card in the opponent's hand. It's discarded."],
  ['Street Crier', 0, 1, '+3 force in the middle hall.'], ['Firework', 0, 4, 'Discarded at the end of the round.'],
  ['Gatekeeper', 2, 4, "Opposing agents can't use Move into or out of this hall."], ['Bookkeeper', 2, 4, 'When spent, score 1 point.'],
  ['Snuff Out', 1, null, 'Discard an opposing agent with 3 or less force.'], ['Exile', 3, null, 'Discard an opposing agent.'],
  ['Blackout', 0, null, 'Veil every card in your hand.'], ['Crosswind', 1, null, 'Move an opposing agent to an adjacent hall.'],
  ['Rally', 1, null, 'One of your agents has +3 force this round.'], ['Audit', 1, null, 'The opponent shows their whole hand. Draw a card.'],
];
const RUNNER = 0, EAVES = 4, RECLUSE = 5, QUESTIONER = 6, PICKPOCKET = 7, CRIER = 8, FIREWORK = 9, GATE = 10, BOOK = 11,
  SNUFF = 12, EXILE = 13, BLACKOUT = 14, CROSS = 15, RALLY = 16, AUDIT = 17;
export const DECKS = [
  [0, 0, 1, 1, 2, 2, 4, 4, 4, 6, 6, 7, 7, 8, 9, 12, 13, 15, 17, 17],
  [0, 0, 1, 1, 2, 3, 3, 5, 5, 5, 9, 10, 11, 11, 12, 12, 13, 14, 15, 16],
];
export const NONE = 255;
const HALL = ['left', 'middle', 'right'];

// ---- hashing and randomness ----
const K = [], H0 = [];
for (let n = 2; K.length < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  if (H0.length < 8) H0.push((Math.sqrt(n) % 1) * 2 ** 32 | 0);
  K.push((Math.cbrt(n) % 1) * 2 ** 32 | 0);
}
/** SHA-256 of an ASCII string, as hex. Synchronous, unlike crypto.subtle. */
export function sha(text) {
  const n = text.length, w = new Int32Array(((n + 8 >> 6) + 1) * 16), h = H0.slice(), m = new Int32Array(64);
  for (let i = 0; i < n; i++) w[i >> 2] |= (text.charCodeAt(i) & 255) << 24 - i % 4 * 8;
  w[n >> 2] |= 0x80 << 24 - n % 4 * 8; w[w.length - 1] = n * 8;
  const r = (x, k) => x >>> k | x << 32 - k;
  for (let o = 0; o < w.length; o += 16) {
    let [a, b, c, d, e, f, g, l] = h;
    for (let i = 0; i < 64; i++) {
      if (i < 16) m[i] = w[o + i];
      else {
        const x = m[i - 15], y = m[i - 2];
        m[i] = m[i - 16] + m[i - 7] + (r(x, 7) ^ r(x, 18) ^ x >>> 3) + (r(y, 17) ^ r(y, 19) ^ y >>> 10);
      }
      const t = l + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + (e & f ^ ~e & g) + K[i] + m[i] | 0;
      const u = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
      l = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0;
    }
    [a, b, c, d, e, f, g, l].forEach((v, i) => { h[i] = h[i] + v | 0; });
  }
  return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
export const secret = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const below = n => { // Unbiased random integer in [0, n).
  const lim = 2 ** 32 - 2 ** 32 % n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
};
const asInt = hex => parseInt(hex.slice(0, 12), 16);

// ---- a player's secret deck, all derived from one seed ----
/** Shuffles `cards` for one epoch: which card is in each slot, its salt, and the public hash. */
function deal(seed, epoch, cards) {
  const order = cards.slice().sort((a, b) => a - b);
  for (let i = order.length - 1; i > 0; i--) { const j = asInt(sha(`${seed}|${epoch}|order|${i}`)) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order.map((card, i) => { const salt = sha(`${seed}|${epoch}|salt|${i}`); return { card, salt, hash: sha(`${card}|${salt}`) }; });
}
const nonceOf = (seed, i) => sha(`${seed}|rand|${i}`);
const NONCES = 3; // One for who goes first, one for each of a deck's two Questioners.

class Bad extends Error {}
const must = (ok, why) => { if (!ok) throw new Bad(why); };
const isHash = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
const isHashes = (a, n) => Array.isArray(a) && a.length === n && a.every(isHash);

// ---- rules (hidden cards of the opponent are card: null) ----
export class Table {
  constructor(variant, lists, first) {
    Object.assign(this, { variant, first, round: 1, turn: first, actions: 2, turnsDone: 0, nextId: 0, board: [], pending: null, result: null });
    this.players = lists.map(list => ({ list, deck: 20, hand: [], discard: [], score: 0 }));
  }
  get fresh() { return this.variant === 2; } // The hand state that pays: veiled, or shown under Open table.
  force(a) {
    const n = (p, shown) => Math.min(4, this.players[p].hand.filter(h => h.shown === shown).length);
    return CARDS[a.card][2] + a.bonus + (a.card === EAVES ? n(1 - a.owner, true) : a.card === RECLUSE ? n(a.owner, false) : a.card === CRIER && a.hall === 1 ? 3 : 0);
  }
  prize() { return this.variant === 3 ? this.round % 3 : 1; }
  total(p, hall) { return this.board.filter(a => a.owner === p && a.hall === hall).reduce((s, a) => s + this.force(a), 0); }
  winner(hall) {
    const has = p => this.board.some(a => a.owner === p && a.hall === hall), x = this.total(0, hall), y = this.total(1, hall);
    if (this.variant === 1) {
      if (!has(0) || !has(1)) return has(0) ? 0 : has(1) ? 1 : null;
      return x < y ? 0 : y < x ? 1 : null;
    }
    return x > y ? 0 : y > x ? 1 : null;
  }
  /** Every legal action for the player whose turn it is.
   * k: 0 play (a hand index, b hall, c target), 1 move (a agent, b hall), 2 fold (a), 3 pass, 4 pay (a).
   * A card we can't see is listed as if any card could be there: its owner must open it first. */
  legal() {
    const out = [], p = this.turn, { hand } = this.players[p], foe = this.players[1 - p].hand, add = (k, a = 0, b = 0, c = 0) => out.push({ k, a, b, c });
    if (this.result !== null) return out;
    if (this.pending) { hand.forEach((h, i) => { if (i !== this.pending.card && h.shown === this.fresh) add(4, i); }); return out; }
    const near = (a, b) => Math.abs(a - b) === 1, payers = hand.filter(h => h.shown === this.fresh).length;
    const mine = this.board.filter(a => a.owner === p), foes = this.board.filter(a => a.owner !== p);
    const gated = hall => foes.some(a => a.card === GATE && a.hall === hall);
    hand.forEach((h, i) => {
      if (h.card === null || payers - (h.shown === this.fresh ? 1 : 0) < CARDS[h.card][1]) return;
      const c = h.card;
      if (c === PICKPOCKET) {
        const marks = foe.map((_, j) => j).filter(j => foe[j].shown);
        for (let b = 0; b < 3; b++) for (const j of marks.length ? marks : [NONE]) add(0, i, b, j);
      } else if (c === SNUFF) foes.filter(a => this.force(a) <= 3).forEach(a => add(0, i, NONE, a.id));
      else if (c === EXILE) foes.forEach(a => add(0, i, NONE, a.id));
      else if (c === CROSS) foes.forEach(a => { for (let b = 0; b < 3; b++) if (near(b, a.hall)) add(0, i, b, a.id); });
      else if (c === RALLY) mine.forEach(a => add(0, i, NONE, a.id));
      else if (c === BLACKOUT || c === AUDIT) add(0, i, NONE, NONE);
      else for (let b = 0; b < 3; b++) add(0, i, b, NONE);
    });
    for (const a of mine) for (let b = 0; b < 3; b++) if (near(b, a.hall) && !gated(a.hall) && !gated(b)) add(1, a.id, b);
    hand.forEach((h, i) => { if (h.shown !== this.fresh) add(2, i); });
    add(3);
    return out;
  }
  agent(id) { return this.board.find(a => a.id === id); }
  discard(a) { this.board.splice(this.board.indexOf(a), 1); this.players[a.owner].discard.push(a.card); }
  score() {
    const won = [0, 0];
    for (let hall = 0; hall < 3; hall++) {
      const w = this.winner(hall); if (w === null) continue;
      const weakest = this.board.filter(a => a.owner === w && a.hall === hall).reduce((m, a) => this.force(a) < this.force(m) || this.force(a) === this.force(m) && a.id < m.id ? a : m);
      won[w] += (hall === this.prize() ? 2 : 1) + (weakest.card === BOOK ? 1 : 0);
      this.discard(weakest);
    }
    this.board.filter(a => a.card === FIREWORK).forEach(a => this.discard(a));
    this.board.forEach(a => { a.bonus = 0; });
    this.players.forEach((q, i) => { q.score += won[i]; });
    const [x, y] = this.players.map(q => q.score);
    if (Math.max(x, y) >= 12 && x !== y || this.round === 10) this.result = x > y ? 0 : y > x ? 1 : 2;
    return won;
  }
  view(p) {
    const me = this.players[p], foe = this.players[1 - p], { card, hall, target, left } = this.pending || {};
    return {
      variant: this.variant, round: this.round, your_turn: this.turn === p && this.result === null, last_turn_of_round: this.turnsDone === 1,
      actions_left: this.actions, score: [me.score, foe.score], hand: me.hand.map(({ card, shown, known }) => ({ card, shown, known })),
      opponent_hand: foe.hand.map(h => ({ card: h.known ? h.card : null, shown: h.shown })),
      board: this.board.map(a => ({ ...a, yours: a.owner === p, force: this.force(a) })), deck_sizes: [me.deck, foe.deck],
      discards: [me.discard.slice(), foe.discard.slice()], lists: [me.list, foe.list], pending: this.turn === p && this.pending ? { card, hall, target, left } : null, result: this.result,
    };
  }
}

/** Words for an action by `p`, read by `me`, before it is applied. */
export function words(t, p, x, me) {
  const mine = p === me, my = mine ? 'your' : 'their', opp = mine ? 'the opposing' : 'your';
  const who = id => { const a = t.agent(id); return `${a.owner === p ? my : opp} ${CARDS[a.card][0]} (${HALL[a.hall]})`; };
  const card = i => CARDS[t.players[p].hand[i].card][0];
  if (x.k === 3) return mine ? 'End turn' : 'Ended their turn';
  if (x.k === 1) return `Move ${who(x.a)} to ${HALL[x.b]}`;
  if (x.k === 2) return `Fold ${card(x.a)} and draw`;
  if (x.k === 4) return `${t.variant === 2 ? 'Veil' : 'Show'} ${card(x.a)} to pay`;
  const c = t.players[p].hand[x.a].card;
  if (c === CROSS) return `Crosswind ${who(x.c)} to ${HALL[x.b]}`;
  let s = `Play ${CARDS[c][0]}`;
  if (x.b !== NONE) s += ` in ${HALL[x.b]}`;
  if (c === PICKPOCKET) return s + (x.c === NONE ? ', no target' : `, discard ${mine ? 'their' : 'your'} ${CARDS[t.players[1 - p].hand[x.c].card][0]}`);
  return s + (x.c !== NONE ? ` on ${who(x.c)}` : '');
}

// ---- the match ----
/** One player's side. seat 0 made the game, seat 1 joined. `options` is {variant, list}, for seat 0 only.
 * send(i, msg) delivers message i; changed() is called after anything happens. */
export class Match {
  constructor({ seat, master, options, log = [], send = () => {}, changed = () => {}, save = () => {} }) {
    Object.assign(this, { seat, master, options, log, send, changed, save, pos: 0, table: null, lines: [], error: null, honest: null, game: 0 });
    this.it = this.play(); this.step();
  }
  /** What we're waiting for: {from, kind}. */
  get waiting() { return this.need; }
  get myTurn() { return !this.error && this.need.from === this.seat && this.need.kind === 'act'; }
  step(msg) {
    try {
      this.need = this.it.next(msg).value;
      for (;;) {
        if (this.pos === this.log.length) {
          if (this.need.from !== this.seat || !this.need.make) break;
          this.push(this.need.make());
        }
        this.need = this.it.next(this.log[this.pos++]).value;
      }
    } catch (e) {
      if (!(e instanceof Bad)) console.error(e);
      this.error = e.message || String(e);
    }
    this.changed();
  }
  push(m) { this.log.push(m); this.save(); this.send(this.log.length - 1, m); }
  /** A message from the other player. Anything out of order is ignored; the sync on reconnect repairs gaps. */
  receive(i, m) {
    if (this.error || i !== this.log.length || this.need.from === this.seat || !m || typeof m !== 'object') return;
    this.log.push(m); this.save(); this.pos++; this.step(m);
  }
  answer(m) { this.push(m); this.pos++; this.step(m); }
  act(x) {
    if (!this.myTurn) return;
    const m = { x }, t = this.table, h = t.players[this.seat].hand[x.a];
    if (x.k === 0 || x.k === 2 || x.k === 4) if (!h.known) m.open = this.opening(h);
    if (x.k === 0 && h.card === QUESTIONER) m.n = secret();
    if (x.k === 2) m.hashes = this.redeal(h.card).map(s => s.hash);
    this.answer(m);
  }
  again() { if (!this.error && this.need.from === this.seat && this.need.kind === 'again') this.answer({ again: true }); }

  // -- my secrets --
  opening(h) { const s = this.decks[this.seat].at(h.epoch).slots[h.slot]; return { card: s.card, salt: s.salt }; }
  left(p) { const d = this.decks[p].at(-1); return d.hashes.map((_, i) => i).filter(i => !d.taken.has(i)); }
  redeal(card) { const d = this.decks[this.seat]; return deal(this.seed, d.length, [...this.left(this.seat).map(i => d.at(-1).slots[i].card), card]); }

  // -- steps that need a message --
  say(text, who) { this.lines.push([text, who]); }
  check(h, p, o) { // Player p opens hand card h; both sides end up knowing its face.
    if (h.known) return;
    must(o && Number.isInteger(o.card) && CARDS[o.card] && isHash(o.salt), 'a card was shown without proof');
    must(sha(`${o.card}|${o.salt}`) === this.decks[p][h.epoch].hashes[h.slot], 'a shown card does not match the deck');
    h.card = o.card;
  }
  * draw(p, n) {
    n = Math.min(n, this.left(p).length); if (!n) return;
    const free = this.left(p), t = this.table, d = this.decks[p];
    const m = yield { from: 1 - p, kind: 'pick', make: () => { const f = free.slice(); return { pick: Array.from({ length: n }, () => f.splice(below(f.length), 1)[0]) }; } };
    must(Array.isArray(m.pick) && m.pick.length === n && new Set(m.pick).size === n && m.pick.every(i => free.includes(i)), 'an impossible draw');
    const got = m.pick.map(slot => ({ card: p === this.seat ? d.at(-1).slots[slot].card : null, shown: false, known: false, epoch: d.length - 1, slot }));
    m.pick.forEach(i => d.at(-1).taken.add(i));
    t.players[p].deck -= n; t.players[p].hand.push(...got);
    if (t.fresh) { yield* this.show(p, got); }
  }
  * show(p, cards) { // Opens cards to the opponent.
    const hidden = cards.filter(h => !h.known);
    if (hidden.length) {
      const m = yield { from: p, kind: 'open', make: () => ({ open: hidden.map(h => this.opening(h)) }) };
      must(Array.isArray(m.open) && m.open.length === hidden.length, 'a card was not shown');
      hidden.forEach((h, i) => this.check(h, p, m.open[i]));
    }
    cards.forEach(h => { h.shown = h.known = true; });
  }
  * play() {
    let list = null, variant = 0;
    for (;; this.game++) {
      yield* this.one(list, variant);
      ({ list } = this.table.players[0]); variant = this.table.variant; list = 1 - list; // A rematch swaps decks.
      for (const from of [0, 1]) { const m = yield { from, kind: 'again' }; must(m.again === true, 'an unexpected message'); }
    }
  }
  * one(list, variant) {
    const seed = this.seed = sha(`${this.master}|game|${this.game}`), nonces = Array.from({ length: NONCES }, (_, i) => nonceOf(seed, i));
    const used = [0, 0], commits = [], mine = l => deal(seed, 0, DECKS[l]);
    this.lines = []; this.honest = null; this.decks = [[], []];
    // Joint randomness: the asker sends n first, then `p` opens a number they fixed before the game.
    const chance = (p, m, n) => { must(isHash(m.r) && sha(m.r) === commits[p][used[p]++], 'a random number was changed'); return asInt(sha(`${m.r}|${n}`)); };
    const a = yield { from: 0, kind: 'deal', make: () => { const l = list ?? this.options.list; return { variant: list === null ? this.options.variant : variant, list: l, hashes: mine(l).map(s => s.hash), nonces: nonces.map(sha) }; } };
    must([0, 1].includes(a.list) && [0, 1, 2, 3].includes(a.variant) && (list === null || a.list === list && a.variant === variant), 'an impossible setup');
    const b = yield { from: 1, kind: 'deal', make: () => ({ hashes: mine(1 - a.list).map(s => s.hash), nonces: nonces.map(sha), n: secret() }) };
    [a, b].forEach((m, p) => {
      must(isHashes(m.hashes, 20) && isHashes(m.nonces, NONCES), 'a broken deck');
      commits[p] = m.nonces; this.decks[p] = [{ hashes: m.hashes, taken: new Set(), slots: p === this.seat ? mine(p ? 1 - a.list : a.list) : null }];
    });
    must(typeof b.n === 'string', 'a missing number');
    const c = yield { from: 0, kind: 'rand', make: () => ({ r: nonces[0] }) };
    const t = this.table = new Table(a.variant, [a.list, 1 - a.list], chance(0, c, b.n) % 2);
    this.say('Round 1', 'r');
    for (const p of [0, 1]) yield* this.draw(p, 5);
    yield* this.draw(t.turn, 1);
    while (t.result === null) {
      const p = t.turn, o = 1 - p, me = t.players[p];
      const m = yield { from: p, kind: 'act' };
      const x = m.x; must(x && typeof x === 'object', 'an unexpected message');
      const h = [0, 2, 4].includes(x.k) ? me.hand[x.a] : null;
      if (h) this.check(h, p, m.open);
      must(t.legal().some(l => l.k === x.k && l.a === x.a && l.b === x.b && l.c === x.c), 'an illegal move');
      this.say(words(t, p, x, this.seat), p === this.seat ? 'a' : 'b');
      let ends = x.k === 3;
      if (x.k === 0) t.pending = { card: x.a, hall: x.b, target: x.c, left: CARDS[h.card][1], n: m.n };
      else if (x.k === 4) { h.shown = !t.fresh; h.known = true; t.pending.left--; }
      else if (x.k === 1) t.agent(x.a).hall = x.b;
      else if (x.k === 2) {
        const left = this.left(p).length;
        must(isHashes(m.hashes, left + 1), 'a broken deck');
        const slots = p === this.seat ? this.redeal(h.card) : null;
        this.decks[p].push({ hashes: m.hashes, taken: new Set(), slots, folded: h.card });
        me.hand.splice(x.a, 1); me.deck++;
        yield* this.draw(p, 1);
      }
      if (t.pending?.left) continue;
      if (t.pending) {
        const { card: i, hall, target, n } = t.pending; t.pending = null;
        const [{ card }] = me.hand.splice(i, 1);
        if (CARDS[card][2] === null) me.discard.push(card);
        else t.board.push({ id: t.nextId++, card, owner: p, hall, bonus: 0 });
        if (card === RUNNER) yield* this.draw(p, 1);
        else if (card === QUESTIONER) {
          const veiled = t.players[o].hand.filter(q => !q.shown); must(typeof n === 'string', 'a missing number');
          if (veiled.length) {
            const pick = r => veiled[asInt(sha(`${r}|${n}`)) % veiled.length];
            const w = yield { from: o, kind: 'rand', make: () => { const r = nonces[used[o]], q = pick(r); return { r, open: q.known ? null : this.opening(q) }; } };
            const q = veiled[chance(o, w, n) % veiled.length];
            this.check(q, o, w.open); q.shown = q.known = true;
            this.say(`Questioner: ${o === this.seat ? 'you show' : 'the opponent shows'} ${CARDS[q.card][0]}`, o === this.seat ? 'a' : 'b');
          }
        } else if (card === PICKPOCKET && target !== NONE) t.players[o].discard.push(t.players[o].hand.splice(target, 1)[0].card);
        else if (card === SNUFF || card === EXILE) t.discard(t.agent(target));
        else if (card === BLACKOUT) me.hand.forEach(q => { q.shown = false; });
        else if (card === CROSS) t.agent(target).hall = hall;
        else if (card === RALLY) t.agent(target).bonus += 3;
        else if (card === AUDIT) { yield* this.show(o, t.players[o].hand); yield* this.draw(p, 1); }
      }
      if (!ends) ends = --t.actions === 0;
      if (!ends) continue;
      if (++t.turnsDone < 2) t.turn = o;
      else {
        const won = t.score(), s = this.seat;
        this.say(`Round ${t.round} scored: you +${won[s]}, opponent +${won[1 - s]}`, 'r');
        if (t.result !== null) break;
        t.round++; t.turnsDone = 0; t.turn = t.round % 2 ? t.first : 1 - t.first;
      }
      t.actions = 2;
      if (t.players[t.turn].hand.length < 7) yield* this.draw(t.turn, 1);
    }
    for (const from of [0, 1]) {
      const m = yield { from, kind: 'seed', make: () => ({ seed }) };
      if (from !== this.seat) this.honest = isHash(m.seed) && this.audit(from, m.seed);
    }
  }
  /** Rebuilds every deck the opponent committed to and compares the hashes. */
  audit(p, seed) {
    let cards = DECKS[this.table.players[p].list];
    return this.decks[p].every((d, e, all) => {
      const slots = deal(seed, e, cards), next = all[e + 1];
      if (next) cards = [...slots.filter((_, i) => !d.taken.has(i)).map(s => s.card), next.folded];
      return slots.every((s, i) => s.hash === d.hashes[i]);
    });
  }
}
