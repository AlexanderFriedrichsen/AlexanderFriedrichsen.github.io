// The page as Storyteller: collects everyone's choices from their phones, resolves them with game.js,
// and makes the Storyteller's judgement calls so that the game stays as even as possible.
// No page or network code here, so tests can play whole games.
import * as G from './game.js';
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
const NUDGE = .09; // how far one piece of good or bad information is assumed to move the odds
const nm = (t, i) => t.s.players[i].name, list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const others = (t, i) => t.s.players.map((_, j) => j).filter(j => j !== i);
export const token = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
export const create = names => ({ names, toks: names.map(() => token(14)), stage: 'lobby', turn: 0, s: null, in: {}, say: 'Open your own link, and keep your screen to yourself.' });
const stage = (t, name, say) => { t.stage = name; t.turn++; t.in = {}; t.say = say; };

export function deal(t) {
  t.s = G.deal(t.names); t.sus = t.names.map(() => 0); t.odds = []; t.calls = []; t.res = {}; t.notes = t.names.map(() => []); t.nom = null; t.read = null; t.shot = [];
  stage(t, 'reveal', 'Your characters are on your phones. Read yours in secret, then tap ready.');
}

/* ---------- keeping it even ---------- */
// Good's chance of winning, from playing the rest of the game out many times. Players are
// executed in proportion to how much the good players really suspect them.
export function chance(t, runs = 500) {
  const s = t.s; if (s.winner) return s.winner === 'good' ? 1 : 0;
  const L = G.alive(s), imp = G.real(s, 'imp'), sum = L.reduce((a, i) => a + t.sus[i], 0) || 1, scarlet = G.real(s, 'scarletwoman');
  const all = L.map(i => ({ i, evil: G.evil(s.players[i].role), w: .35 + .65 * L.length * t.sus[i] / sum })); let won = 0;
  for (let r = 0; r < runs; r++) { let q = all.slice(), demon = imp, day = s.phase === 'day' && !s.ended, first = s.night === 1;
    while (q.length > 2) {
      if (day) { if (Math.random() > .12) { let x = Math.random() * q.reduce((a, b) => a + b.w, 0), k = 0; while (k < q.length - 1 && (x -= q[k].w) > 0) k++;
        const [out] = q.splice(k, 1); if (out.i === demon) { if (q.length >= 4 && q.some(p => p.i === scarlet) && scarlet !== demon) demon = scarlet; else { won++; break; } } } }
      else if (!first) { const g = q.filter(p => !p.evil); if (g.length) q = q.filter(p => p !== g[rnd(g.length)] ); }
      if (!day) first = false; day = !day; } }
  return won / runs;
}
// Each option has a push: +1 helps good fully, -1 helps evil fully. Take the one that lands nearest 50%.
function decide(t, who, what, opts) {
  if (opts.length === 1) return opts[0].v;
  const o = G.shuffle(opts).map(x => ({ ...x, to: Math.min(1, Math.max(0, t.est + NUDGE * x.push)) })).sort((a, b) => Math.abs(a.to - .5) - Math.abs(b.to - .5))[0];
  t.calls.push({ night: t.s.night, who: nm(t, who), what, chose: o.note || (o.push > 0 ? 'true' : 'false'), est: t.est }); t.est = o.to; return o.v;
}
// The Recluse may look evil and the Spy may look good, while their own ability works.
const bends = (s, i, r) => s.players[i].role === r && G.sober(s, i);
function looks(t, js, count) { let sets = [[]]; for (const j of js) { const e = G.evil(t.s.players[j].role), alt = bends(t.s, j, 'recluse') || bends(t.s, j, 'spy'); sets = sets.flatMap(x => alt ? [[...x, e], [...x, !e]] : [[...x, e]]); } return [...new Set(sets.map(count))]; }

function learn(t, k, i, picks) {
  const s = t.s, P = s.players, loose = !G.sober(s, i), what = G.name(k), ids = others(t, i);
  const kind = { washerwoman: 'town', librarian: 'outsider', investigator: 'minion' }[k];
  if (kind) {
    const as = j => G.team(P[j].role) === kind ? P[j].role : null, o = [], add = (role, j, push, note) => { const d = pick(ids.filter(x => x !== j && P[x].role !== role)); o.push({ v: { role, two: G.shuffle([j, d]) }, push, note }); };
    const hits = ids.filter(as); hits.forEach(j => add(as(j), j, 1, 'true'));
    if (k === 'librarian' && !hits.length) o.push({ v: { none: true }, push: 1, note: 'true' });
    const free = G.ids(kind).filter(r => !P.some(p => p.role === r || p.shown === r)), bend = kind === 'minion' ? 'recluse' : 'spy';
    if (free.length) { ids.filter(j => bends(s, j, bend)).forEach(j => add(pick(free), j, -.7, 'misleading but allowed'));
      if (loose) { const r = pick(free), g = G.shuffle(ids.filter(j => !as(j))); if (g.length > 1) o.push({ v: { role: r, two: g.slice(0, 2) }, push: -1, note: 'false' }); } }
    if (!o.length) add(P[i].role, i, 1, 'true'); // five players and a Baron can leave her as the only Townsfolk
    const v = decide(t, i, what, o); return v.none ? 'There are no Outsiders in this game.' : `One of these two is the ${G.name(v.role)}: ${v.two.map(j => nm(t, j)).join(' or ')}.`;
  }
  if (k === 'chef' || k === 'empath') {
    const nb = k === 'empath' ? [...new Set(G.neighbours(s, i))] : null, tr = nb ? nb.filter(j => G.evil(P[j].role)).length : G.truth(s, k);
    const can = nb ? looks(t, nb, x => x.filter(Boolean).length) : looks(t, P.map((_, j) => j), x => x.filter((e, j) => e && x[(j + 1) % x.length]).length);
    const all = loose ? [...new Set([...can, 0, 1, 2])] : can;
    const v = decide(t, i, what, all.map(n => ({ v: n, push: n === tr ? 1 : Math.abs(n - tr) === 1 ? -.6 : -1 })));
    return nb ? `Evil players among your living neighbours, ${list(nb.map(j => nm(t, j)))}: ${v}.` : `Pairs of evil players sitting side by side: ${v}.`;
  }
  if (k === 'fortuneteller') {
    const tr = G.truth(s, k, picks), bend = !tr && picks.some(j => bends(s, j, 'recluse'));
    const v = decide(t, i, what, [{ v: tr, push: 1 }, ...(loose || bend ? [{ v: !tr, push: -1 }] : [])]); return `${list(picks.map(j => nm(t, j)))}: ${v ? 'yes, one of them looks like the Demon' : 'no, neither looks like the Demon'}.`;
  }
  const j = k === 'undertaker' ? s.executed : picks[0], tr = P[j].role, bend = bends(s, j, 'recluse') || bends(s, j, 'spy');
  const lie = pick(Object.keys(G.ROLES).filter(r => r !== tr && r !== 'drunk' && G.evil(r) !== G.evil(tr)));
  return `${nm(t, j)} is the ${G.name(decide(t, i, what, [{ v: tr, push: 1 }, ...(loose || bend ? [{ v: lie, push: -1 }] : [])]))}.`;
}

/* ---------- night ---------- */
const PICKS = { poisoner: ['Who will you poison?', 1], monk: ['Who will you protect tonight?', 1], imp: ['Who will you kill tonight?', 1], fortuneteller: ['Which two players will you ask about?', 2], butler: ['Who will be your master tomorrow?', 1] };
const acting = (t, i) => { const r = t.s.players[i].shown; return PICKS[r] && !(t.s.night === 1 && (r === 'imp' || r === 'monk')) ? r : null; };
export function questions(t, i) {
  const s = t.s, live = G.alive(s), opt = a => a.map(j => ({ id: j, name: nm(t, j) + (s.players[j].dead ? ' (dead)' : '') }));
  if (t.stage === 'night') { const r = acting(t, i), not = live.filter(j => j !== i), from = r === 'fortuneteller' || r === 'imp' ? s.players.map((_, j) => j) : r === 'poisoner' ? live : not;
    return [r ? { ask: PICKS[r][0], n: PICKS[r][1], of: opt(from) } : { ask: 'Who do you trust most?', n: 1, of: opt(not) }, { ask: 'Who do you suspect most?', n: 1, of: opt(not) }]; }
  if (t.stage === 'results' && t.raven === i) return [{ ask: 'You died tonight. Whose character will you learn?', n: 1, of: opt(others(t, i)) }];
  if (t.stage === 'vote') return [{ ask: `Execute ${nm(t, t.nom.on)}?` + (s.players[i].dead ? ' This would use your only vote.' : ''), n: 1, of: [{ id: 1, name: 'Yes' }, { id: 0, name: 'No' }] }];
  return null;
}
export const waiting = t => (({ reveal: () => t.names.map((_, i) => i), night: () => G.alive(t.s), results: () => t.up, vote: () => G.voters(t.s) })[t.stage]?.() || []).filter(i => !(i in t.in));
export function nightfall(t, before = '') {
  t.s.asleep = true; stage(t, 'night', `${before}Night ${t.s.night} falls. Heads down, and no talking. Everyone, answer the two questions on your phone.`);
}
function resolve(t) {
  const s = t.s, P = s.players, did = {}; t.up = G.alive(s); t.est = t.read?.night === s.night ? .6 * t.read.v + .4 * chance(t) : chance(t); t.odds.push({ at: 'Night ' + s.night, v: t.est }); t.res = {}; t.raven = null;
  t.sus = t.sus.map(x => x * .5);
  for (const i of t.up) { const v = t.in[i]; if (!v) continue; if (acting(t, i)) did[i] = v[0]; if (!G.evil(P[i].role)) t.sus[v[1][0]]++; }
  const tell = (i, x) => { t.res[i] = (t.res[i] ? t.res[i] + '\n' : '') + x; t.notes[i].push(`Night ${s.night}: ${x}`); };
  for (let k; !s.winner && (k = G.current(s));) {
    const i = G.actor(s, k), a = did[i], mins = P.map((_, j) => j).filter(j => G.team(P[j].role) === 'minion');
    if (k === 'minions') mins.forEach(j => tell(j, `Your Demon is ${nm(t, G.real(s, 'imp'))}.` + (mins.length > 1 ? ` Your fellow Minion${mins.length > 2 ? 's' : ''}: ${list(mins.filter(x => x !== j).map(x => nm(t, x)))}.` : '')));
    else if (k === 'demon') tell(i, `Your Minion${mins.length > 1 ? 's are' : ' is'} ${list(mins.map(j => nm(t, j)))}. Nobody has these characters, so they are safe to claim: ${list(s.bluffs.map(G.name))}.`);
    else if (k === 'poisoner') { s.poisoned = a ? a[0] : null; }
    else if (k === 'monk') { s.safe = a ? a[0] : null; }
    else if (k === 'butler') { s.master = a ? a[0] : null; if (a) tell(i, `Your master is ${nm(t, a[0])}. Tomorrow your vote only counts if they vote too.`); }
    else if (k === 'imp') { if (a) strike(t, i, a[0]); }
    else if (k === 'newimp' || k === 'scarletwoman') tell(i, 'You are now the Imp.');
    else if (k === 'spy') tell(i, 'The Grimoire:\n' + P.map((p, j) => `${p.name}: ${G.name(p.role)}${p.role === 'drunk' ? ` (thinks ${G.name(p.shown)})` : ''}${G.poisonedNow(s, j) ? ', poisoned' : ''}${p.dead ? ', dead' : ''}`).join('\n'));
    else if (k === 'ravenkeeper') t.raven = i;
    else if (k !== 'fortuneteller' || a) tell(i, learn(t, k, i, a));
    if (!s.winner) G.finish(s, k);
  }
  if (s.winner) return finish(t, `The sun comes up. ${deaths(t)}`);
  stage(t, 'results', 'Look at your phone. Read what the night brought you, then tap done.');
}
function strike(t, imp, x) {
  const s = t.s, P = s.players, o = {};
  if (!G.blocked(s, x) && P[x].role === 'mayor' && G.sober(s, x)) {
    const v = decide(t, x, 'Mayor', [{ v: x, push: -.5, note: 'the Mayor dies' }, ...G.alive(s).filter(j => j !== x && j !== imp).map(j => ({ v: j, push: G.blocked(s, j) || G.evil(P[j].role) ? 1 : 0, note: `the attack moves to ${nm(t, j)}` }))]); if (v !== x) o.instead = v; }
  if (x === imp) { const H = G.heirs(s); if (H.length) o.heir = pick(H); }
  G.attack(s, x, o);
}
const deaths = t => t.s.died.length ? `${list(t.s.died.map(i => nm(t, i)))} died in the night. ` : t.s.night === 1 ? 'Everyone is still alive. ' : 'Nobody died last night. ';
function dawn(t) {
  const s = t.s, d = deaths(t); G.dawn(s); t.odds.push({ at: 'Day ' + s.night, v: chance(t) });
  stage(t, 'day', `The sun comes up on day ${s.night}. ${d}Talk, whisper and lie. When you are ready, nominate someone from your phone.`);
}

/* ---------- day ---------- */
const finish = (t, said) => { t.odds.push({ at: 'End', v: t.s.winner === 'good' ? 1 : 0 }); stage(t, 'over', `${said || ''}${t.s.why}`); };
export const canNominate = (t, i) => t.stage === 'day' && !t.s.ended && G.canNominate(t.s).includes(i);
export const canSlay = (t, i) => t.stage === 'day' && !t.s.ended && !t.s.players[i].dead && !(t.shot ||= []).includes(i);
function daytime(t, i, v) {
  const s = t.s, j = v?.on; if (!Number.isInteger(j) || !s.players[j]) return false;
  if (v.do === 'nominate') { if (!canNominate(t, i) || !G.canBeNominated(s).includes(j)) return false;
    if (!G.evil(s.players[i].role)) t.sus[j]++;
    if (G.nominate(s, i, j)) return s.winner ? finish(t, `${nm(t, i)} nominated ${nm(t, j)}, and was executed on the spot. `) : stage(t, 'day', `${nm(t, i)} nominated ${nm(t, j)}, and is executed on the spot. The day is over.`), true;
    t.nom = { by: i, on: j }; stage(t, 'nom', `${nm(t, i)} nominates ${nm(t, j)}. ${nm(t, i)}, make your case. ${nm(t, j)}, answer it. Then start the vote.`); return true; }
  if (v.do === 'slay') { if (!canSlay(t, i) || s.players[j].dead) return false; t.shot.push(i);
    const hit = s.players[i].shown === 'slayer' && !s.slayer ? G.slay(s, i, j) : (s.log.push(`${nm(t, i)} claimed to be the Slayer. Nothing happened.`), false), said = `${nm(t, i)} claims to be the Slayer, and shoots ${nm(t, j)}. `;
    if (s.winner) finish(t, said); else stage(t, 'day', said + (hit ? `${nm(t, j)} dies.` : 'Nothing happens.')); return true; }
  return false;
}
export const callVote = t => { if (t.stage === 'nom') stage(t, 'vote', `Vote on your phone. Should ${nm(t, t.nom.on)} be executed? It takes ${G.needed(t.s)} votes.`); };
function count(t) {
  const s = t.s, on = t.nom.on; let by = G.voters(s).filter(i => t.in[i]?.[0][0] === 1);
  const b = by.find(i => s.players[i].role === 'butler'); if (b != null && !s.players[b].dead && G.sober(s, b) && s.master != null && !by.includes(s.master)) { by = by.filter(i => i !== b); t.notes[b].push(`Day ${s.night}: your vote on ${nm(t, on)} didn’t count, because your master didn’t vote.`); }
  by.forEach(i => { if (!G.evil(s.players[i].role)) t.sus[on] += 1.5; });
  const r = G.vote(s, on, by); t.nom = null;
  stage(t, 'day', `${by.length} vote${by.length === 1 ? '' : 's'} for ${nm(t, on)}${by.length ? ', from ' + list(by.map(i => nm(t, i))) : ''}. ` + (r === 'block' ? `${nm(t, on)} will be executed, unless someone gets more votes.` : r === 'tie' ? 'That is a tie, so for now nobody will be executed.' : 'That is not enough. Nothing changes.'));
}
export function endDay(t) {
  const s = t.s; if (t.stage !== 'day') return; const had = s.ended, x = s.block?.on; G.endDay(s);
  const said = had ? '' : x != null ? `${nm(t, x)} is executed. ` : 'Nobody is executed today. ';
  s.winner ? finish(t, said) : nightfall(t, said);
}

/* ---------- phones ---------- */
export function next(t) { const f = { reveal: () => { G.startNight(t.s); nightfall(t); }, night: () => resolve(t), results: () => dawn(t), vote: () => count(t) }[t.stage]; f?.(); }
export function submit(t, i, turn, v) {
  if (turn !== t.turn || !t.s) return false; if (t.stage === 'day') return daytime(t, i, v);
  if (!waiting(t).includes(i)) return false; const q = questions(t, i);
  if (q) { if (!Array.isArray(v) || v.length !== q.length) return false; for (let k = 0; k < q.length; k++) if (!Array.isArray(v[k]) || v[k].length !== q[k].n || new Set(v[k]).size !== q[k].n || !v[k].every(x => q[k].of.some(o => o.id === x))) return false; }
  if (t.stage === 'results' && q) { t.raven = null; const x = learn(t, 'ravenkeeper', i, v[0]); t.res[i] = x; t.notes[i].push(`Night ${t.s.night}: ${x}`); return true; }
  t.in[i] = v ?? true; if (!waiting(t).length) next(t); return true;
}
export function view(t, i) {
  const o = { name: t.names[i], stage: t.stage, turn: t.turn }, s = t.s; if (!s) return o; const p = s.players[i], role = p.shown;
  Object.assign(o, { role: G.name(role), evil: G.evil(role), text: G.ROLES[role][2], dead: p.dead, notes: t.notes[i], done: i in t.in });
  if (waiting(t).includes(i)) { o.ask = questions(t, i); o.ok = !o.ask; }
  if (t.stage === 'results' && t.up.includes(i)) o.res = t.res[i] || (t.raven === i ? '' : 'The night brought you nothing.');
  if (canNominate(t, i)) o.nominate = G.canBeNominated(s).map(j => ({ id: j, name: nm(t, j) }));
  if (canSlay(t, i)) o.slay = G.alive(s).filter(j => j !== i).map(j => ({ id: j, name: nm(t, j) }));
  if (t.stage === 'over') o.won = (s.winner === 'evil') === G.evil(p.role); return o;
}
