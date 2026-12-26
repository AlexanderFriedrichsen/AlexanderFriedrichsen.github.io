// node --test tests/*.mjs  Plays thousands of random games and checks single rules by hand.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as G from '../docs/botc/game.js';
const R = a => a[Math.floor(Math.random() * a.length)], names = n => Array.from({ length: n }, (_, i) => 'P' + i);
const table = (...roles) => { const s = G.deal(names(Math.max(5, roles.length))); s.players.length = roles.length; roles.forEach((r, i) => { const [a, b] = r.split(':'); Object.assign(s.players[i], { role: a, shown: b || a }); }); s.herring = null; s.night = 2; G.startNight(s); return s; };
test('deals follow the setup table', () => { for (let k = 0; k < 3000; k++) { const n = 5 + k % 11, s = G.deal(names(n)), r = s.players.map(p => p.role), [t, o, m] = G.counts(n, r.includes('baron')), c = x => r.filter(y => G.team(y) === x).length;
  assert.deepEqual([c('town'), c('outsider'), c('minion'), c('demon')], [t, o, m, 1]); assert.equal(new Set(s.players.map(p => p.shown)).size, n); assert.ok(!s.players.some(p => p.shown === 'drunk')); s.bluffs.forEach(b => assert.ok(!r.includes(b) && !G.evil(b))); assert.equal(s.bluffs.length, 3); assert.ok(!G.evil(s.players[s.herring].role)); } });
test('random games always finish', () => { const wins = { good: 0, evil: 0 }; for (let g = 0; g < 4000; g++) { const s = G.deal(names(5 + g % 11)); G.startNight(s); let guard = 0;
  while (!s.winner) { assert.ok(guard++ < 80);
    for (let k; !s.winner && (k = G.current(s));) { const i = G.actor(s, k), L = G.alive(s);
      if (k === 'poisoner') s.poisoned = R(L); else if (k === 'monk') s.safe = R(L.filter(x => x !== i)); else if (k === 'butler') s.master = R(L.filter(x => x !== i)); else if (k === 'imp') G.attack(s, R(L));
      else if (!['minions', 'demon', 'scarletwoman', 'newimp', 'spy'].includes(k)) { const v = G.suggest(s, k, k === 'ravenkeeper' ? [R(L)] : [R(L), R(L)]); assert.notEqual(v, undefined); if (v.two) assert.equal(new Set(v.two).size, 2); }
      G.finish(s, k); }
    if (s.winner) break; G.dawn(s);
    for (let j = 0; j < 3 && !s.ended && !s.winner && G.canNominate(s).length; j++) { const on = R(G.canBeNominated(s)); if (!G.nominate(s, R(G.canNominate(s)), on)) G.vote(s, on, G.voters(s).filter(() => Math.random() < .6)); }
    if (!s.winner) G.endDay(s); assert.ok(s.winner || s.players.filter(p => p.role === 'imp' && !p.dead).length === 1); }
  wins[s.winner]++; } assert.ok(wins.good > 200 && wins.evil > 200); });
test('protection, poison and the Soldier', () => {
  let s = table('monk', 'soldier', 'chef', 'poisoner', 'imp', 'empath'); s.safe = 2; assert.ok(G.attack(s, 2)); assert.ok(G.attack(s, 1)); s.poisoned = 0; assert.equal(G.attack(s, 2), null); assert.ok(s.players[2].dead);
  s = table('monk', 'soldier', 'chef', 'poisoner', 'imp', 'empath'); s.poisoned = 1; assert.equal(G.attack(s, 1), null);
  s = table('monk', 'soldier', 'chef', 'poisoner', 'imp', 'empath'); s.poisoned = 4; assert.ok(G.attack(s, 2)); s.players[3].dead = true; assert.equal(G.attack(s, 2), null); });
test('the Imp passes on, and the Scarlet Woman steps in at five', () => {
  let s = table('chef', 'monk', 'empath', 'baron', 'scarletwoman', 'imp'); G.attack(s, 5); assert.equal(s.players[4].role, 'imp'); assert.equal(G.current({ ...s, done: ['poisoner', 'monk', 'imp'] }), 'newimp');
  s = table('chef', 'monk', 'empath', 'scarletwoman', 'imp'); G.dawn(s); G.execute(s, 4); assert.equal(s.winner, null); assert.equal(s.players[3].role, 'imp');
  s = table('chef', 'monk', 'scarletwoman', 'imp'); G.dawn(s); G.execute(s, 3); assert.equal(s.winner, 'good'); });
test('Saint, Mayor, Virgin and Slayer', () => {
  let s = table('saint', 'monk', 'empath', 'poisoner', 'imp'); G.dawn(s); G.execute(s, 0); assert.equal(s.winner, 'evil');
  s = table('saint', 'monk', 'empath', 'poisoner', 'imp'); s.poisoned = 0; G.dawn(s); G.execute(s, 0); assert.equal(s.winner, null);
  s = table('mayor', 'monk', 'imp'); G.dawn(s); G.endDay(s); assert.equal(s.winner, 'good');
  s = table('virgin', 'monk', 'empath', 'baron', 'imp'); G.dawn(s); assert.equal(G.nominate(s, 3, 0), false); s = table('virgin', 'monk', 'empath', 'baron', 'imp'); G.dawn(s); assert.equal(G.nominate(s, 1, 0), true); assert.ok(s.players[1].dead);
  s = table('drunk:slayer', 'slayer', 'empath', 'baron', 'imp'); assert.equal(G.slay(s, 0, 4), false); assert.equal(G.slay(s, 1, 4), true); assert.equal(s.winner, 'good'); });
test('votes: half the living, ties clear the block', () => { const s = table('chef', 'monk', 'empath', 'baron', 'imp'); G.dawn(s); assert.equal(G.vote(s, 0, [1, 2]), 'short'); assert.equal(G.vote(s, 0, [1, 2, 3]), 'block'); assert.equal(G.vote(s, 1, [0, 2, 3]), 'tie'); G.endDay(s); assert.equal(s.executed, null); });
test('Chef and Empath count correctly', () => { let s = table('chef', 'imp', 'baron', 'empath', 'monk'); assert.equal(G.truth(s, 'chef'), 1); assert.equal(G.truth(s, 'empath'), 1); s.players[4].dead = s.players[0].dead = true; assert.equal(G.truth(s, 'empath'), 2); });
