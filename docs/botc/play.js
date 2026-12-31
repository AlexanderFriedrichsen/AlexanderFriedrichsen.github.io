import * as G from './game.js';
import * as T from './table.js';
import * as B from './brain.js';
const app = document.getElementById('app'), net = document.getElementById('net'), KEY = 'belltower-table-v1', OPT = window.BELL_PEER || {};
const h = (tag, p = {}, ...k) => { const e = document.createElement(tag); for (const [a, v] of Object.entries(p)) a.startsWith('on') ? e.addEventListener(a.slice(2), v) : a in e ? e[a] = v : e.setAttribute(a, v); e.append(...k.flat(3).filter(x => x != null && x !== false)); return e; };
const btn = (t, f, c = '', d = false) => h('button', { type: 'button', className: c, onclick: f, disabled: d }, t), para = (t, c = '') => h('p', { className: c }, t), show = (...k) => app.replaceChildren(...k.flat().filter(Boolean));
const join = location.hash.match(/^#j=([\w-]+)\.(\w+)$/);
join ? phone(join[1], join[2]) : host();
addEventListener('hashchange', () => location.reload());

/* ---------- a player's phone ---------- */
function phone(room, tok) {
  let peer, conn, last = 0, v = null, raw = '', ui = {}, dead = false;
  const link = () => { try { peer?.destroy(); } catch {} last = Date.now(); peer = new Peer(OPT); peer.on('error', () => {});
    peer.on('open', () => { conn = peer.connect(room, { reliable: true }); conn.on('open', () => conn.send({ tok })); conn.on('data', d => { last = Date.now(); net.hidden = true;
      if (d.bad) { dead = true; return show(h('h1', {}, 'This link has expired'), para('Ask whoever is running the table for a new one.')); }
      if (d.v) { const s = JSON.stringify(d.v); if (s === raw) return; if (!v || v.turn !== d.v.turn || !!v.ask !== !!d.v.ask) ui = {}; raw = s; v = d.v; draw(); } }); }); };
  net.hidden = false; net.textContent = 'Connecting to the storyteller…';
  setInterval(() => { if (dead) return; try { conn?.open && conn.send({ ping: 1 }); } catch {} if (Date.now() - last > 11000) { net.hidden = false; net.textContent = 'Reconnecting…'; link(); } }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && Date.now() - last > 5000) link(); });
  const send = val => { if (conn?.open) conn.send({ turn: v.turn, val }); };
  const choose = (of, n, k) => h('div', { className: 'grid' }, of.map(o => { const on = (ui[k] ||= []).includes(o.id), b = btn(o.name, () => { ui[k] = on ? ui[k].filter(x => x !== o.id) : [...ui[k], o.id].slice(-n); draw(); }, on ? 'on' : ''); b.setAttribute('aria-pressed', on); return b; }));
  function draw() {
    document.body.className = /day|nom|vote/.test(v.stage) ? 'day' : ''; const out = [h('h1', {}, v.name)];
    if (v.stage === 'lobby') return show(out, para('You’re in. Keep this page open and your screen on. Your secrets arrive here.'));
    if (v.stage === 'over') out.push(para(v.won ? 'You won.' : 'You lost.', 'speech')); else if (v.dead) out.push(para('You’re dead. You can still talk, and you get one more vote for the rest of the game.', 'quiet'));
    if (v.ask) { const i = ui.i || 0, q = v.ask[i]; out.push(h('h2', {}, q.ask), choose(q.of, q.n, 'q' + i), btn(i < v.ask.length - 1 ? 'Next' : 'Confirm', () => { if (i < v.ask.length - 1) { ui.i = i + 1; draw(); } else send(v.ask.map((_, k) => ui['q' + k])); }, 'main', (ui['q' + i] || []).length !== q.n)); }
    else if (ui.act) { const a = ui.act, of = v[a]; if (of) out.push(h('h2', {}, a === 'nominate' ? 'Who are you nominating?' : 'Who are you shooting?'), a === 'slay' && para('Anyone may claim to be the Slayer. The whole table will hear this.', 'quiet'), choose(of, 1, 'a'), btn(a === 'nominate' ? 'Nominate them' : 'Take the shot', () => send({ do: a, on: ui.a[0] }), 'main', !(ui.a || []).length), btn('Cancel', () => { ui = {}; draw(); })); }
    else { if (v.nominate || v.slay) out.push(h('div', { className: 'row' }, v.nominate && btn('Nominate someone', () => { ui = { act: 'nominate' }; draw(); }), v.slay && btn('Claim Slayer', () => { ui = { act: 'slay' }; draw(); }))); else if (v.stage !== 'over' && !v.ok) out.push(para(/day|nom/.test(v.stage) ? 'Phones down. Talk to each other.' : 'Done. Waiting for the others.')); }
    const hide = () => { ui.open = false; draw(); };
    out.push(h('div', { className: 'secret' }, !ui.open ? btn(v.res ? 'Show what I learned' : 'Show my character', () => { ui.open = ui.seen = true; draw(); }) : [v.res && h('h2', {}, v.res), h('h2', {}, v.role), para(v.evil ? 'You are evil.' : 'You are good.'), para(v.text), v.notes.length ? [h('strong', {}, 'So far'), v.notes.map(n => para(n))] : null, btn('Hide', hide)]));
    if (v.ok) out.push(btn(v.stage === 'reveal' ? 'I’m ready' : 'Done', () => send(true), 'main', !ui.seen));
    show(out);
  }
  link();
}

/* ---------- the table's screen ---------- */
function host() {
  let H = null, peer, conns = new Map(), links = true, mute = false, end = 0, said = -1;
  try { H = JSON.parse(localStorage[KEY] || 'null'); } catch {}
  const save = () => { try { localStorage[KEY] = JSON.stringify(H); } catch {} }, synth = window.speechSynthesis;
  // Speech: lines queue up, and the microphone is off while the page is talking so that it never hears itself.
  let talking = 0, heard = [], rec = null, mic = false, wantAsk = 0, asking = false; const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const VKEY = 'belltower-voice', rank = v => /premium/i.test(v.name) ? 0 : /enhanced|natural/i.test(v.name) ? 1 : /google us/i.test(v.name) ? 2 : /google/i.test(v.name) ? 3 : /samantha/i.test(v.name) ? 4 : 5;
  const voices = () => (synth?.getVoices() || []).filter(v => /^en/i.test(v.lang)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const voice = () => { let k = ''; try { k = localStorage[VKEY]; } catch {} const v = voices(); return v.find(x => x.voiceURI === k) || v[0]; };
  // One sentence at a time, because Chrome's online voices stop partway through long lines.
  let run = 0; const speak = (t, after) => { if (mute || !synth || !t) return; if (!after) { run++; synth.cancel(); talking = 0; } const me = run, v = voice(); hush();
    for (const x of t.match(/[^.!?]+[.!?]*[”"’]*\s*/g) || [t]) { const u = new SpeechSynthesisUtterance(x.trim()); u.rate = .95; u.lang = v?.lang || 'en-US'; if (v) u.voice = v; talking++; let done = false; u.onend = u.onerror = () => { if (done || me !== run) return; done = true; talking = Math.max(0, talking - 1); if (!talking) setTimeout(hear, 300); }; synth.speak(u); } };
  if (synth) synth.onvoiceschanged = () => { if (H) draw(); };
  const quiet = () => { run++; synth?.cancel(); talking = 0; hear(); };
  const voicePick = () => { const v = voices(), now = voice(); return v.length > 1 && h('label', { className: 'row' }, 'Voice ', h('select', { onchange: e => { try { localStorage[VKEY] = e.target.value; } catch {} speak('Good evening. I will be your Storyteller tonight.'); } }, v.map(x => h('option', { value: x.voiceURI, selected: x === now }, x.name)))); };
  const hush = () => { try { rec?.abort(); } catch {} }, hear = () => { if (mic && !talking && rec) try { rec.start(); } catch {} };
  function listen(yes) { mic = yes && !!Rec; if (!mic) { hush(); return; } if (!rec) { rec = new Rec(); rec.continuous = true; rec.lang = 'en-US'; rec.onend = () => setTimeout(hear, 400); rec.onerror = e => { if (/not-allowed|service-not-allowed/.test(e.error)) { mic = false; draw(); } };
    rec.onresult = e => { for (let k = e.resultIndex; k < e.results.length; k++) if (e.results[k].isFinal) said_(e.results[k][0].transcript.trim()); }; } hear(); }
  function said_(x) { if (!x || !H || talking) return; const m = /\bstory ?tellers?\b[,.!? ]*(.*)/i.exec(x), q = Date.now() < wantAsk ? x : m ? m[1] || x : null;
    if (H.t.stage !== 'night' && H.t.stage !== 'results') { heard.push(x.slice(0, 400)); heard = heard.slice(-150); } if (q) { wantAsk = 0; reply(q); } }
  async function reply(q) { if (asking) return; asking = true; draw(); const a = await B.ask('answer', { ...B.open(H.t, heard), ...B.rules(), someone_said_to_you: q }); asking = false; if (!H) return; draw(); if (a) speak(a, true); else if (B.brain.on) speak('Sorry, I lost my train of thought. Ask me again.', true); }
  async function colour() { const turn = H.t.turn, a = await B.ask('narrate', B.open(H.t, heard)); if (a && H?.t.turn === turn) speak(a, true); }
  async function readTable() { const t = H.t, night = t.s.night, v = B.number(await B.ask('odds', B.secret(t, heard))); if (v != null && H?.t === t && t.s.night === night) { t.read = { night, v }; save(); } heard = heard.slice(-20); }
  const poll = async () => { const was = B.brain.on; if (await B.check() !== was && H) draw(); }; poll(); setInterval(poll, 8000);
  const wake = () => navigator.wakeLock?.request('screen').catch(() => {}), on = i => [...conns.values()].some(x => x.i === i);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && H) wake(); });
  const push = () => { for (const [c, x] of conns) if (x.i != null && c.open) try { c.send({ v: T.view(H.t, x.i) }); } catch {} };
  const up = () => { save(); push(); draw(); if (H.t.turn !== said) { said = H.t.turn; if (H.t.stage !== 'lobby') { speak(H.t.say); if (/night|over/.test(H.t.stage) || (H.t.stage === 'day' && /sun comes up/.test(H.t.say))) colour(); } } };
  function serve() { wake(); const me = peer = new Peer(H.room, OPT);
    me.on('error', e => { if (me === peer && e.type === 'unavailable-id') setTimeout(() => { me.destroy(); if (H && me === peer) serve(); }, 3000); });
    me.on('disconnected', () => setTimeout(() => { if (me === peer && !me.destroyed) me.reconnect(); }, 2000));
    me.on('connection', c => { conns.set(c, { at: Date.now() }); c.on('close', () => { conns.delete(c); draw(); });
      c.on('data', d => { const x = conns.get(c); if (!x || !d || typeof d !== 'object' || !H) return; x.at = Date.now();
        if (typeof d.tok === 'string') { const i = H.t.toks.indexOf(d.tok); if (i < 0) return c.send({ bad: 1 }); x.i = i; c.send({ v: T.view(H.t, i) }); draw(); }
        else if (x.i == null) return; else if (d.ping) c.send({ v: T.view(H.t, x.i) });
        else if (T.submit(H.t, x.i, d.turn, d.val)) up(); else c.send({ v: T.view(H.t, x.i) }); }); }); }
  setInterval(() => { let k = 0; for (const [c, x] of conns) if (Date.now() - x.at > 14000) { conns.delete(c); try { c.close(); } catch {} k = 1; } if (k) draw(); }, 4000);
  const mmss = () => { const n = Math.max(0, Math.ceil((end - Date.now()) / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
  setInterval(() => { if (!end) return; document.getElementById('clock')?.replaceChildren(mmss()); if (Date.now() > end) { end = 0; speak('Time is up. Any last nominations?'); } }, 500);
  function setup(names) {
    document.body.className = ''; const box = h('div'), add = n => { if (box.children.length < 15) box.append(h('div', { className: 'row' }, h('input', { type: 'text', maxLength: 14, value: n || '', placeholder: 'Name', ariaLabel: 'Player name', autocomplete: 'off' }), btn('Remove', e => e.target.parentNode.remove()))); };
    names.forEach(add); const err = h('p', { role: 'alert' });
    show(h('h1', {}, 'The page is your Storyteller'), para('Put this screen in the middle of the table with the sound up. It speaks to everyone, and sends secrets to each player’s phone. Whoever owns this screen needs a second device to play.'), para('Enter 5 to 15 names in seating order, going clockwise.'), box, h('div', { className: 'row' }, btn('Add a player', () => add())), err,
      btn('Make the links', () => { const n = [...box.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean); if (n.length < 5) return void (err.textContent = 'You need at least 5 players.'); if (new Set(n.map(x => x.toLowerCase())).size < n.length) return void (err.textContent = 'Two players have the same name. Add an initial.');
        speak('Welcome.'); H = { room: 'belltower-' + T.token(16), t: T.create(n) }; links = true; said = H.t.turn; serve(); up(); }, 'main'), h('p', {}, h('a', { href: './' }, 'Run it yourself instead')));
  }
  function claudePanel() {
    if (!B.brain.on) return h('details', { className: 'panel' }, h('summary', {}, 'Claude isn’t connected. The game still works without it.'), para('To connect it, open Terminal on this computer, paste this line, press Return, and leave the window open:', 'cl'), h('code', { style: 'overflow-wrap:anywhere;user-select:all' }, 'curl -fsSL https://honestafblog.com/botc/bridge.mjs -o ~/bridge.mjs && node ~/bridge.mjs'), para('It needs Node and Claude Code, signed in with your Claude plan. Use Chrome, and allow this page to reach apps on your device if it asks.', 'quiet'));
    return h('div', { className: 'panel' }, para(asking ? 'Claude is thinking…' : mic ? 'Claude is connected and listening. Say “Storyteller” and then your question.' : 'Claude is connected.'), B.brain.error && para(B.brain.error, 'quiet'),
      Rec ? h('div', { className: 'row' }, btn(mic ? 'Stop listening' : 'Let Claude listen', () => { listen(!mic); draw(); }, mic ? 'on' : ''), mic && btn('Ask now', () => { wantAsk = Date.now() + 12000; quiet(); })) : para('This browser can’t listen. Chrome can.', 'quiet'),
      !mic && para('While listening is on, your browser’s speech service turns the table’s talk into text, and that text goes to Claude. Tell everyone first.', 'quiet'));
  }
  const linkList = () => h('div', { className: 'panel' }, h('h2', {}, 'Player links'), para('Scan your own code, or send the links from this device.'), H.t.names.map((n, i) => { const u = `${location.origin}${location.pathname}#j=${H.room}.${H.t.toks[i]}`, q = qrcode(0, 'M'); q.addData(u); q.make();
    const c = btn('Copy', () => navigator.clipboard.writeText(u).then(() => { c.textContent = 'Copied'; }, () => prompt('Copy this link', u)));
    return h('div', { className: 'link' }, h('img', { src: q.createDataURL(4, 8), alt: 'QR code for ' + n }), h('div', {}, h('strong', {}, n), para(on(i) ? 'Connected' : 'Not connected yet', 'quiet'), h('div', { className: 'row' }, navigator.share && btn('Send', () => navigator.share({ text: `${n}, this is your secret link for tonight’s game:`, url: u }).catch(() => {})), c))); }));
  function draw() {
    if (!H) return; const t = H.t, s = t.s, w = T.waiting(t), off = t.names.filter((_, i) => !on(i)), go = (x, f, d) => btn(x, () => { f(); up(); }, 'main', d), night = /night|results|reveal|lobby/.test(t.stage);
    document.body.className = night ? '' : 'day';
    const out = [h('h1', {}, { lobby: 'Take your seats', reveal: 'Your characters', night: 'Night ' + s?.night, results: 'Night ' + s?.night, over: s?.winner === 'good' ? 'Good wins' : 'Evil wins', nom: 'A nomination', vote: 'The vote' }[t.stage] || 'Day ' + s.night), para(t.say, 'speech')];
    if (t.stage === 'lobby') out.push(go(off.length ? `Waiting for ${off.length} to connect` : 'Deal the characters', () => { links = false; T.deal(t); }, !!off.length));
    if (w.length) out.push(para(t.stage === 'results' ? 'Waiting for everyone to finish reading.' : 'Waiting for ' + w.map(i => t.names[i]).join(', ')));
    if (t.stage === 'nom') out.push(go('Start the vote', () => T.callVote(t)));
    if (t.stage === 'day') { const b = s.block?.on; if (!s.ended) out.push(h('div', { className: 'row' }, h('span', { id: 'clock' }, end ? mmss() : '–:––'), [3, 5, 8].map(n => btn(n + ' min', () => { end = Date.now() + n * 6e4; draw(); }))));
      if (b != null) out.push(para(`${t.names[b]} is about to be executed, with ${s.block.votes} votes.`)); out.push(go(s.ended ? 'Go to night' : b != null ? `Execute ${t.names[b]}, then night` : 'No execution, go to night', () => { end = 0; T.endDay(t); if (t.stage === 'night') readTable(); })); }
    if (t.stage === 'over') out.push(ending(t), go('Play again, same people', () => { heard = []; T.deal(t); }));
    if (s && t.stage !== 'over') out.push(h('div', { className: 'panel' }, para('Alive: ' + G.alive(s).map(i => t.names[i]).join(', ')), s.players.some(p => p.dead) && para('Dead: ' + s.players.filter(p => p.dead).map(p => p.name + (p.voted ? ' (vote used)' : ' (one vote left)')).join(', ')), off.length ? para(`Disconnected: ${off.join(', ')}. Reopening their link puts them back where they were.`, 'quiet') : null));
    out.push(voicePick(), claudePanel()); if (links) out.push(linkList());
    out.push(h('div', { className: 'row' }, btn('Say it again', () => speak(t.say)), btn(mute ? 'Voice on' : 'Mute', () => { mute = !mute; quiet(); draw(); }), btn(links ? 'Hide links' : 'Show links', () => { links = !links; draw(); }), w.length && t.stage !== 'reveal' ? btn('Go on without them', () => { if (confirm('Move on without the players who haven’t finished?')) { T.next(t); up(); } }) : null, btn('New table', () => { if (confirm('End this game?')) { const n = t.names; H = null; save(); peer.destroy(); conns.clear(); setup(n); } })));
    show(out);
  }
  function ending(t) {
    const o = t.odds, x = i => 40 + i * 540 / Math.max(1, o.length - 1), y = v => 12 + (1 - v) * 116, e = (n, a, k) => { const q = document.createElementNS('http://www.w3.org/2000/svg', n); for (const b in a) q.setAttribute(b, a[b]); if (k) q.textContent = k; return q; };
    const c = e('svg', { viewBox: '0 0 600 140', role: 'img', 'aria-label': 'Estimated chance of good winning through the game' }); c.append(e('line', { x1: 40, x2: 580, y1: y(.5), y2: y(.5), stroke: '#bcaac8', 'stroke-dasharray': '5 5' }), e('text', { x: 0, y: y(.5) + 5, fill: '#bcaac8', 'font-size': 15 }, '50%'), e('polyline', { points: o.map((q, i) => x(i) + ',' + y(q.v)).join(' '), fill: 'none', stroke: '#d8ab58', 'stroke-width': 4 })); o.forEach((q, i) => c.append(e('circle', { cx: x(i), cy: y(q.v), r: 5, fill: '#d8ab58' })));
    return h('div', { className: 'panel' }, h('h2', {}, 'The Grimoire'), t.s.players.map(p => para(`${p.name}: ${G.name(p.role)}${p.role === 'drunk' ? `, who thought they were the ${G.name(p.shown)}` : ''}${p.dead ? ', dead' : ''}`)), h('h2', {}, 'How even it was'), para('The Storyteller’s estimate of good winning, and every judgement call it made. When Claude is connected, its reading of the table counts for more than half of each estimate after the first night.', 'quiet'), c, t.calls.map(k => para(`Night ${k.night}, ${k.who} (${k.what}): ${k.chose}. Good was at ${Math.round(k.est * 100)}%.`, 'quiet')));
  }
  if (H?.t) { links = H.t.stage === 'lobby'; said = H.t.turn; serve(); draw(); } else { let n = []; try { n = (JSON.parse(localStorage['belltower-v1'] || '{}').names || []).filter(Boolean); } catch {} setup(n.length ? n : Array(7).fill('')); }
}
