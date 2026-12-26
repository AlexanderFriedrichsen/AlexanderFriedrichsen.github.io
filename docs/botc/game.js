// Rules for the 22 characters of the beginner script. No page code here, so tests can play whole games.
export const ROLES = {
  washerwoman: ['Washerwoman', 'town', 'On the first night, learns that one of two players is a particular Townsfolk.'],
  librarian: ['Librarian', 'town', 'On the first night, learns that one of two players is a particular Outsider, or that there are none.'],
  investigator: ['Investigator', 'town', 'On the first night, learns that one of two players is a particular Minion.'],
  chef: ['Chef', 'town', 'On the first night, learns how many pairs of evil players are sitting side by side.'],
  empath: ['Empath', 'town', 'Every night, learns how many of their two closest living neighbours are evil.'],
  fortuneteller: ['Fortune Teller', 'town', 'Every night, points at two players and learns if either is the Demon. One good player always looks like the Demon to them.'],
  undertaker: ['Undertaker', 'town', 'Every night after the first, learns the character of whoever was executed that day.'],
  monk: ['Monk', 'town', 'Every night after the first, keeps one other player safe from the Demon.'],
  ravenkeeper: ['Ravenkeeper', 'town', 'If they die at night, they wake, point at a player and learn that player’s character.'],
  virgin: ['Virgin', 'town', 'The first time they are nominated, if the nominator is a Townsfolk, the nominator is executed on the spot.'],
  slayer: ['Slayer', 'town', 'Once per game, during the day, publicly accuses a player. If that player is the Demon, the Demon dies.'],
  soldier: ['Soldier', 'town', 'The Demon cannot kill them.'],
  mayor: ['Mayor', 'town', 'If three players are left and nobody is executed that day, good wins. If the Demon attacks them, someone else might die instead.'],
  butler: ['Butler', 'outsider', 'Every night, chooses a master. The next day, they may only vote if their master is voting too.'],
  drunk: ['Drunk', 'outsider', 'Thinks they are a Townsfolk, but has no ability at all. They are never told.'],
  recluse: ['Recluse', 'outsider', 'Good, but might look evil, or like a Minion or the Demon, to other characters.'],
  saint: ['Saint', 'outsider', 'If they are executed, evil wins.'],
  poisoner: ['Poisoner', 'minion', 'Every night, poisons one player. That player’s ability fails tonight and tomorrow.'],
  spy: ['Spy', 'minion', 'Every night, looks through the Grimoire. Might look good to other characters.'],
  scarletwoman: ['Scarlet Woman', 'minion', 'If the Demon dies while five or more players are alive, becomes the new Demon.'],
  baron: ['Baron', 'minion', 'Two extra Outsiders are in the game from the start.'],
  imp: ['Imp', 'demon', 'Every night after the first, kills a player. If they choose themself, a Minion becomes the Imp.']
};
export const TEAM = { town: 'Townsfolk', outsider: 'Outsider', minion: 'Minion', demon: 'Demon' };
export const COUNTS = { 5: [3, 0, 1], 6: [3, 1, 1], 7: [5, 0, 1], 8: [5, 1, 1], 9: [5, 2, 1], 10: [7, 0, 2], 11: [7, 1, 2], 12: [7, 2, 2], 13: [9, 0, 3], 14: [9, 1, 3], 15: [9, 2, 3] };
export const name = r => ROLES[r][0], team = r => ROLES[r][1], evil = r => team(r) === 'minion' || team(r) === 'demon';
export const ids = t => Object.keys(ROLES).filter(r => team(r) === t);
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function counts(n, baron) { const [t, o, m] = COUNTS[n]; return baron ? [t - 2, o + 2, m] : [t, o, m]; }
export function deal(names) {
  const n = names.length, minions = shuffle(ids('minion')).slice(0, COUNTS[n][2]), [t, o] = counts(n, minions.includes('baron'));
  const roles = shuffle([...shuffle(ids('town')).slice(0, t), ...shuffle(ids('outsider')).slice(0, o), ...minions, 'imp']);
  const s = { phase: 'reveal', night: 1, players: names.map((nm, i) => ({ name: nm, role: roles[i], shown: roles[i], dead: false, voted: false })), done: [], died: [], log: [], poisoned: null, safe: null, master: null, info: {}, virgin: false, slayer: false, nominators: [], nominees: [], block: null, executed: null, ended: false, winner: null };
  return prepare(s);
}
// Everything that hangs off the seating: the Drunk's false character, the false Demon and the Demon's three bluffs.
export function prepare(s) {
  const inPlay = s.players.map(p => p.role), spare = shuffle(ids('town').filter(r => !inPlay.includes(r)));
  s.players.forEach(p => { p.shown = p.role === 'drunk' ? spare.pop() : p.role; });
  const good = s.players.map((p, i) => i).filter(i => !evil(s.players[i].role) && s.players[i].shown !== 'fortuneteller');
  s.herring = good.length ? pick(good) : null;
  const shown = s.players.map(p => p.shown);
  s.bluffs = shuffle([...ids('town'), 'butler', 'recluse', 'saint'].filter(r => !inPlay.includes(r) && !shown.includes(r))).slice(0, 3);
  s.info = {}; return s;
}
export const alive = s => s.players.flatMap((p, i) => p.dead ? [] : [i]);
export const real = (s, r) => s.players.findIndex(p => p.role === r && !p.dead);
export const holder = (s, r) => { const a = s.players.findIndex(p => !p.dead && (p.role === r || (p.role === 'drunk' && p.shown === r))); return a; };
export const poisonedNow = (s, i) => s.poisoned === i && real(s, 'poisoner') >= 0;
export const sober = (s, i) => s.players[i].role !== 'drunk' && !poisonedNow(s, i);
const say = (s, t) => s.log.push(t), who = (s, i) => s.players[i].name;

const FIRST = ['minions', 'demon', 'poisoner', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'spy'];
const LATER = ['poisoner', 'monk', 'scarletwoman', 'imp', 'newimp', 'ravenkeeper', 'empath', 'fortuneteller', 'undertaker', 'butler', 'spy'];
export function applies(s, k) {
  if (k === 'minions' || k === 'demon') return s.players.length >= 7;
  if (k === 'scarletwoman') return s.promoted === 'scarlet';
  if (k === 'newimp') return s.promoted === 'starpass';
  if (k === 'ravenkeeper') return s.died.some(i => s.players[i].shown === 'ravenkeeper');
  if (k === 'undertaker') return s.executed != null && holder(s, k) >= 0;
  return holder(s, k) >= 0;
}
export const steps = s => (s.night === 1 ? FIRST : LATER).filter(k => applies(s, k) || s.done.includes(k));
export const current = s => (s.night === 1 ? FIRST : LATER).find(k => !s.done.includes(k) && applies(s, k)) ?? null;
export const actor = (s, k) => k === 'ravenkeeper' ? s.died.find(i => s.players[i].shown === k) : k === 'demon' || k === 'newimp' || k === 'scarletwoman' ? real(s, 'imp') : k === 'minions' ? -1 : holder(s, k);
export function finish(s, k) { s.done.push(k); if (k === 'scarletwoman' || k === 'newimp') s.promoted = null; }

export function neighbours(s, i) { const n = s.players.length, go = d => { let j = i; do j = (j + d + n) % n; while (s.players[j].dead && j !== i); return j; }; return [go(-1), go(1)]; }
export function truth(s, k, picks = []) {
  const P = s.players, i = actor(s, k), bad = j => evil(P[j].role);
  if (k === 'chef') return P.filter((p, j) => bad(j) && bad((j + 1) % P.length)).length;
  if (k === 'empath') return neighbours(s, i).filter(bad).length;
  if (k === 'fortuneteller') return picks.some(j => P[j].role === 'imp' || j === s.herring);
  if (k === 'ravenkeeper') return P[picks[0]].role;
  if (k === 'undertaker') return P[s.executed].role;
}
// A suggested answer to show. It is true when the player is sober and false when drunk or poisoned.
export function suggest(s, k, picks = []) {
  const P = s.players, i = actor(s, k), ok = sober(s, i), others = P.map((_, j) => j).filter(j => j !== i);
  const kind = { washerwoman: 'town', librarian: 'outsider', investigator: 'minion' }[k];
  if (kind) {
    const hits = others.filter(j => team(P[j].role) === kind);
    if (ok) { if (!hits.length) return { none: true }; const j = pick(hits); return { role: P[j].role, two: shuffle([j, pick(others.filter(x => x !== j))]) }; }
    const absent = ids(kind).filter(r => !P.some(p => p.role === r)), role = pick(absent.length ? absent : ids(kind));
    return { role, two: shuffle(others.filter(j => P[j].role !== role)).slice(0, 2) };
  }
  const t = truth(s, k, picks); if (ok) return t;
  if (k === 'chef') return t === 0 ? 1 : 0;
  if (k === 'empath') return pick([0, 1, 2].filter(x => x !== t));
  if (k === 'fortuneteller') return !t;
  return pick(Object.keys(ROLES).filter(r => r !== t && r !== 'drunk'));
}

/* ---------- deaths and endings ---------- */
function over(s, w, why) { if (s.winner) return; s.winner = w; s.why = why; s.phase = 'over'; say(s, why); }
function kill(s, i, heir) {
  const p = s.players[i]; if (p.dead) return;
  const n = alive(s).length, demon = p.role === 'imp', scarlet = real(s, 'scarletwoman'), able = scarlet >= 0 && n >= 5 && sober(s, scarlet);
  p.dead = true;
  if (demon) {
    if (heir != null) { s.players[heir].role = s.players[heir].shown = 'imp'; s.promoted = 'starpass'; say(s, `${who(s, heir)} became the Imp.`); }
    else if (able) { s.players[scarlet].role = s.players[scarlet].shown = 'imp'; s.promoted = 'scarlet'; say(s, `The Scarlet Woman, ${who(s, scarlet)}, became the Imp.`); }
    else return over(s, 'good', 'The Demon is dead. Good wins!');
  }
  if (alive(s).length <= 2) over(s, 'evil', 'Only two players are left alive. Evil wins!');
}
export const heirs = s => { const sw = real(s, 'scarletwoman'); if (sw >= 0 && alive(s).length >= 5 && sober(s, sw)) return [sw]; return alive(s).filter(i => team(s.players[i].role) === 'minion'); };
// Who the Imp's attack really kills. `instead` is the storyteller's choice when the Mayor is attacked.
export function blocked(s, t) {
  const p = s.players[t], imp = real(s, 'imp'), monk = holder(s, 'monk');
  if (p.dead) return 'That player is already dead, so nothing happens.';
  if (!sober(s, imp)) return 'The Imp is poisoned, so nobody dies.';
  if (s.safe === t && monk >= 0 && sober(s, monk)) return 'The Monk is protecting them, so nobody dies.';
  if (p.role === 'soldier' && sober(s, t)) return 'They are the Soldier, so nobody dies.';
  return null;
}
export function attack(s, t, { instead = null, heir = null } = {}) {
  const v = instead ?? t, why = blocked(s, t) ?? (instead != null ? blocked(s, v) : null);
  if (why) { say(s, `Night ${s.night}: the Imp chose ${who(s, t)}. ${why}`); return why; }
  const h = v === real(s, 'imp') ? heir ?? heirs(s)[0] ?? null : null;
  s.died.push(v); say(s, `Night ${s.night}: the Imp killed ${who(s, v)}.`); kill(s, v, h); return null;
}
export function startNight(s) { s.phase = 'night'; s.done = []; s.died = []; s.info = {}; s.safe = null; }
export function dawn(s) { if (s.winner) return; s.phase = 'day'; s.nominators = []; s.nominees = []; s.block = null; s.executed = null; s.ended = false; }
export const needed = s => Math.ceil(alive(s).length / 2);
export const canNominate = s => alive(s).filter(i => !s.nominators.includes(i));
export const canBeNominated = s => s.players.map((_, i) => i).filter(i => !s.nominees.includes(i));
export function nominate(s, by, on) {
  s.nominators.push(by); s.nominees.push(on); say(s, `Day ${s.night}: ${who(s, by)} nominated ${who(s, on)}.`);
  const p = s.players[on];
  if (p.shown === 'virgin' && !p.dead && !s.virgin) { s.virgin = true; if (sober(s, on) && team(s.players[by].role) === 'town') { say(s, 'The Virgin’s ability worked.'); execute(s, by); return true; } }
  return false;
}
export const voters = s => s.players.flatMap((p, i) => p.dead && p.voted ? [] : [i]);
export function vote(s, on, by) {
  by.forEach(i => { if (s.players[i].dead) s.players[i].voted = true; });
  const v = by.length, top = s.block?.votes ?? 0; say(s, `${who(s, on)} got ${v} vote${v === 1 ? '' : 's'}.`);
  if (v < needed(s) || v < top) return 'short';
  if (v === top) { s.block = { on: null, votes: v }; return 'tie'; }
  s.block = { on, votes: v }; return 'block';
}
export function execute(s, i) {
  s.ended = true; const p = s.players[i]; if (p.dead) return void say(s, `${who(s, i)} was executed, but was already dead.`);
  s.executed = i; const saint = p.role === 'saint' && sober(s, i); say(s, `Day ${s.night}: ${who(s, i)} was executed.`);
  if (saint) { p.dead = true; return over(s, 'evil', `${who(s, i)} was the Saint. Evil wins!`); }
  kill(s, i);
}
export function endDay(s) {
  if (s.winner) return;
  if (!s.ended) { if (s.block?.on != null) execute(s, s.block.on); else { say(s, `Day ${s.night}: nobody was executed.`); const m = real(s, 'mayor'); if (alive(s).length === 3 && m >= 0 && sober(s, m)) return over(s, 'good', `Three players, no execution, and ${who(s, m)} is the Mayor. Good wins!`); } }
  if (s.winner) return; s.poisoned = null; s.night++; startNight(s);
}
export function slay(s, by, t) {
  s.slayer = true; const hit = s.players[by].role === 'slayer' && sober(s, by) && s.players[t].role === 'imp' && !s.players[t].dead;
  say(s, `${who(s, by)} used the Slayer’s shot on ${who(s, t)}. ${hit ? 'It hit.' : 'Nothing happened.'}`); if (hit) kill(s, t); return hit;
}
