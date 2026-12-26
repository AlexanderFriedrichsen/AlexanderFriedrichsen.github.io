// Everything personal lives encrypted in sealed/. The key arrives after the # in the link, which browsers never send to the server.
const $ = document.getElementById.bind(document), app = $('app'), STORE = 'lantern-v1';
const ICON = {
  cookie: '<circle cx="24" cy="24" r="19" fill="currentColor"/><g fill="#3a2414"><circle cx="17" cy="18" r="3.4"/><circle cx="29" cy="15" r="2.6"/><circle cx="31" cy="27" r="3.6"/><circle cx="19" cy="31" r="3"/><circle cx="25" cy="23" r="2"/></g>',
  mirror: '<g fill="none" stroke="currentColor" stroke-width="3"><ellipse cx="24" cy="18" rx="13" ry="15"/><path d="M24 33v12M17 45h14"/><path d="M18 15l6-6M18 22l11-11" stroke-width="2"/></g>',
  tie: '<path d="M18 4h12l-3 8 6 24-9 9-9-9 6-24z" fill="currentColor"/>',
  note: '<path d="M18 36V9l20-4v27" fill="none" stroke="currentColor" stroke-width="3.5"/><ellipse cx="13" cy="37" rx="6.5" ry="5" fill="currentColor"/><ellipse cx="33" cy="33" rx="6.5" ry="5" fill="currentColor"/>',
  card: '<g transform="rotate(-10 24 24)"><rect x="11" y="5" width="26" height="37" rx="4" fill="none" stroke="currentColor" stroke-width="3"/><path d="M24 14l7 9.500-7 9.500-7-9.500z" fill="currentColor"/></g>',
  bridge: '<g fill="none" stroke="currentColor" stroke-width="3"><path d="M2 36h44M13 42V8M35 42V8M2 26Q9 22 13 9Q24 40 35 9Q39 22 46 26"/></g>',
  star: '<path d="M24 3l5.500 14.500L45 18 33 28l4 16-13-9-13 9 4-16L3 18l15.500-.5z" fill="currentColor"/>',
  curl: '<path d="M38 6C14 2 6 20 16 28s22-4 12-10-16 12-4 18 16 2 16 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  heart: '<path d="M24 43C-6 24 8 3 24 15 40 3 54 24 24 43z" fill="currentColor"/>'
};
const TINT = { cookie: '#d79a55', mirror: '#bfe0dc', tie: '#6b8fd6', note: '#f4b94f', card: '#e9806a', bridge: '#d9694a', star: '#ffe39a', curl: '#c8703f', heart: '#e2607a' };
const MOTH = '<g><path d="M31 26C10 2 0 12 4 25c2 8 12 12 26 8zM33 26C54 2 64 12 60 25c-2 8-12 12-26 8z" fill="#e8d6b0"/><path d="M30 32c-12 2-16 9-11 14 5 4 10-2 12-10zM34 32c12 2 16 9 11 14-5 4-10-2-12-10z" fill="#cdb488"/><circle cx="14" cy="20" r="3.500" fill="#d9694a"/><circle cx="50" cy="20" r="3.500" fill="#d9694a"/><ellipse cx="32" cy="32" rx="6.500" ry="13" fill="#fff4da"/><circle cx="29.500" cy="24" r="1.700" fill="#2a2118"/><circle cx="34.500" cy="24" r="1.700" fill="#2a2118"/><path d="M30.500 28q1.500 1.600 3 0M28 19Q24 10 19 9M36 19q4-9 9-10" fill="none" stroke="#2a2118" stroke-width="1.300"/></g>';
const svg = (inner, box = '0 0 48 48', color) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); if (color) s.style.color = color; s.innerHTML = inner; return s; };
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...kids.flat().filter(k => k != null)); return e; };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let C, key, S = { begun: false, done: [], moths: [], end: false };
try { S = { ...S, ...JSON.parse(localStorage[STORE] || '{}') }; } catch {}
const save = () => { try { localStorage[STORE] = JSON.stringify(S); } catch {} };

/* ---------- opening sealed files ---------- */
async function unseal(name) {
  const r = await fetch('sealed/' + name); if (!r.ok) throw Error('fetch');
  const b = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
}
const urls = {};
const media = f => urls[f] ??= unseal(C.files[f]).then(b => URL.createObjectURL(new Blob([b], { type: f.endsWith('mp4') ? 'video/mp4' : 'image/jpeg' }))).catch(e => { delete urls[f]; throw e; });

/* ---------- light and moth ---------- */
let mx = innerWidth / 2, my = innerHeight * .4, px = mx + 90, py = my - 60;
const light = (x, y) => { mx = x; my = y; document.documentElement.style.setProperty('--x', x + 'px'); document.documentElement.style.setProperty('--y', y + 'px'); };
addEventListener('pointermove', e => light(e.clientX, e.clientY)); addEventListener('pointerdown', e => light(e.clientX, e.clientY));
addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && e.target !== app) { const r = e.target.getBoundingClientRect(); light(r.x + r.width / 2, r.y + r.height / 2); } });
$('moth').innerHTML = MOTH;
(function fly(t) { const a = t / 700; px += (mx + Math.cos(a) * 64 - px) * .035; py += (my + Math.sin(a * 1.6) * 44 - 26 - py) * .035; $('moth').style.transform = `translate(${px}px,${py}px) rotate(${Math.sin(a * 2) * 14}deg) scaleX(${calm ? 1 : .72 + .28 * Math.abs(Math.sin(t / 60))})`; if (!calm) requestAnimationFrame(fly); })(0);
function shower(icon) { if (calm) return; for (let i = 0; i < 26; i++) { const d = h('div', { className: 'fall' }, svg(ICON[icon], undefined, TINT[icon])); d.style.cssText = `left:${Math.random() * 100}vw;--dx:${Math.random() * 160 - 80}px;--r:${Math.random() * 900 - 450}deg;animation-duration:${2.4 + Math.random() * 2.6}s;animation-delay:${Math.random() * .8}s`; document.body.append(d); setTimeout(() => d.remove(), 6500); } }

/* ---------- views ---------- */
function show(...kids) { app.replaceChildren(...kids.flat().filter(k => k != null)); scrollTo(0, 0); app.focus({ preventScroll: true }); }
function go(view) { history.pushState({ view }, ''); route(view); }
addEventListener('popstate', e => C && route(e.state?.view));
function route(view) {
  document.querySelectorAll('video').forEach(v => v.pause());
  document.body.className = view === 'end' && S.end ? 'dawn' : 'dark' + (S.done.includes(view) || view === 'bonus' ? ' lit' : view && view !== 'cabinet' ? ' dim' : ''); $('moth').style.display = '';
  if (!S.begun) return intro();
  const c = C.cases.find(c => c.id === view);
  c ? (S.done.includes(c.id) ? reward(c) : puzzle(c)) : view === 'end' ? (S.end ? ending() : lock()) : view === 'bonus' && S.moths.length >= C.cases.length ? bonus() : cabinet();
}
function intro() {
  show(h('div', { className: 'intro' }, h('h1', {}, C.title), C.intro.map(p => h('p', {}, p)),
    h('button', { className: 'btn', onclick() { S.begun = true; save(); go('cabinet'); } }, 'Light the lantern')));
}
const HOLE = '<path d="M7.500 0a7 7 0 0 1 4 12.700L14 23H1l2.500-10.300A7 7 0 0 1 7.500 0z" fill="#050b0c" stroke="#b98a3a"/>';
const back = () => h('button', { className: 'back', onclick: () => go('cabinet') }, '← Back to the cabinet');
function cabinet() {
  const n = S.done.length, all = n === C.cases.length, m = S.moths.length;
  show(h('div', { className: 'top' }, h('div', {}, h('h1', {}, C.title), h('p', {}, n === 0 ? 'Eight locked drawers. Start with any of them.' : all ? 'Every drawer is open. One lock left.' : `${n} of ${C.cases.length} drawers open.`))),
    h('div', { className: 'cab' }, C.cases.map(c => { const open = S.done.includes(c.id); const k = svg(HOLE, '0 0 15 23'); k.classList.add('hole'); k.style.flex = 'none'; k.style.width = '15px';
      return h('button', { className: 'drawer' + (open ? ' open' : ''), onclick: () => go(c.id), 'aria-label': `${c.name}, ${open ? 'open, letter ' + c.letter : 'locked'}` }, svg(ICON[c.icon]), h('b', {}, c.name), open ? h('span', { className: 'seal' }, c.letter) : k); })),
    h('div', { className: 'wide' }, all ? h('button', { className: 'btn', onclick: () => go('end') }, S.end ? 'Read the letter again' : 'Try the last lock') : null,
      m === C.cases.length ? h('button', { className: 'btn plain', onclick: () => go('bonus') }, C.bonus.name) : null,
      m > 0 && m < C.cases.length ? h('span', { style: 'color:var(--soft)' }, `Mothew has been found ${m} of ${C.cases.length} times.`) : null));
}
function puzzle(c) {
  let shown = 0; const list = h('ol'), hb = h('button', { className: 'btn plain', onclick() { list.append(h('li', {}, c.hints[shown++])); if (shown === c.hints.length) hb.remove(); else hb.textContent = 'Another hint'; } }, 'Give us a hint');
  const msg = h('p', { className: 'msg', role: 'status' });
  const win = () => { if (S.done.includes(c.id)) return; S.done.push(c.id); save(); shower(c.icon); document.body.className = 'dark lit'; reward(c, true); };
  show(back(), h('h2', {}, c.name), ...PUZZLES[c.type](c, win, msg), msg, h('div', { className: 'hints' }, hb, list));
}
const norm = s => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const NOPE = ['The lock doesn’t budge.', 'Something rattles, but no.', 'Mothew shakes his whole body. No.', 'Not that. The drawer seems amused.'];
function answer(c, win, msg) {
  let n = 0; const inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'aria-label': 'Your answer', placeholder: 'Your answer' });
  return h('form', { onsubmit(e) { e.preventDefault(); const v = norm(inp.value); if (!v) return; c.answers.includes(v) ? win() : (msg.textContent = NOPE[n++ % NOPE.length], inp.select()); } }, inp, h('button', { className: 'btn' }, 'Try the lock'));
}
const note = (...k) => h('div', { className: 'note' }, ...k);
let ac; function tone(f, len = .7) { try { ac ??= new AudioContext(); ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); } catch {} }
const PUZZLES = {
  riddle: (c, win, msg) => [note(h('p', {}, c.clue)), answer(c, win, msg)],
  mirror: (c, win, msg) => [note(h('p', { className: 'flip' }, c.clue)), answer(c, win, msg)],
  lantern(c, win, msg) {
    let got = 0; const room = h('div', { className: 'room' }, svg(KITCHEN, '0 0 800 500'));
    [[22, 21], [63.500, 44], [80.500, 65], [45, 91], [90, 16]].forEach(([x, y], i) => { const b = h('button', { className: 'ck', 'aria-label': 'Cookie ' + (i + 1), onclick() { if (b.classList.contains('got')) return; b.classList.add('got'); b.tabIndex = -1; tone(520 + got * 90, .4); got++; msg.textContent = got < 5 ? `${got} of 5. ${['', 'Still warm.', 'Suspicious.', 'Mothew is drooling.', 'One left.'][got]}` : 'That’s all of them.'; if (got === 5) { room.classList.add('lit'); setTimeout(win, calm ? 100 : 1300); } } }, svg(ICON.cookie)); b.style.left = x + '%'; b.style.top = y + '%'; room.append(b); });
    const mv = (x, y) => { const r = room.getBoundingClientRect(); room.style.setProperty('--rx', x - r.x + 'px'); room.style.setProperty('--ry', y - r.y + 'px'); };
    room.addEventListener('pointermove', e => mv(e.clientX, e.clientY)); room.addEventListener('pointerdown', e => mv(e.clientX, e.clientY));
    room.addEventListener('focusin', e => { const r = e.target.getBoundingClientRect(); mv(r.x + r.width / 2, r.y + r.height / 2); });
    return [h('p', { style: 'margin-top:14px' }, c.clue), room];
  },
  piano(c, win, msg) {
    const F = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392, A: 440, B: 493.9 }; let at = 0, over = false;
    const dots = h('div', { className: 'dots', 'aria-hidden': 'true' }, c.notes.map(() => h('i')));
    const press = n => { if (over) return; tone(F[n]); if (n === c.notes[at]) { dots.children[at++].className = 'f'; msg.textContent = ''; if (at === c.notes.length) { over = true; msg.textContent = 'Click.'; setTimeout(win, 900); } } else { at = n === c.notes[0] ? 1 : 0; [...dots.children].forEach((d, i) => d.className = i < at ? 'f' : ''); msg.textContent = 'Not quite. From the top.'; } };
    return [note(h('p', {}, c.clue)), h('div', { className: 'keys' }, Object.keys(F).map(n => h('button', { onclick: () => press(n), 'aria-label': 'Play ' + n }, n))), dots];
  },
  cards: (c, win, msg) => [note(h('p', {}, c.clue)), h('div', { className: 'hand' }, c.cards.map(([r, k]) => h('div', { className: 'pc ' + k, role: 'img', 'aria-label': `${k} ${r}` }, r, svg(k === 'red' ? ICON.heart : '<path d="M24 4C6 20 4 38 21 33l-4 12h14l-4-12C44 38 42 20 24 4z" fill="currentColor"/>')))), answer(c, win, msg)],
  wheel(c, win, msg) {
    const turn = (s, n) => s.replace(/[A-Z]/g, l => String.fromCharCode((l.charCodeAt(0) - 65 + n + 52) % 26 + 65)), secret = turn(c.message, -c.shift);
    const p = h('p', { className: 'code' }, secret), l = h('label', { htmlFor: 'dial' }, 'Dial: 0'), d = h('input', { type: 'range', id: 'dial', min: 0, max: 25, value: 0, oninput() { p.textContent = turn(secret, +d.value); l.textContent = 'Dial: ' + d.value; } });
    d.value = 0; return [h('p', { style: 'margin-top:14px' }, c.clue), note(p), l, h('div', {}, d), answer(c, win, msg)];
  },
  stars(c, win, msg) {
    const P = [[200, 268], [130, 205], [76, 142], [82, 76], [140, 48], [200, 94], [260, 48], [318, 76], [324, 142], [270, 205]]; let at = 0;
    let dust = ''; for (let i = 0; i < 90; i++) dust += `<circle cx="${(i * 97.3) % 400}" cy="${(i * 61.7) % 300}" r="${.4 + (i % 4) * .3}" fill="#9fb6c4" opacity=".6"/>`;
    const s = svg(dust + '<path fill="none" stroke="#f4b94f" stroke-width="2"/>' + P.map(([x, y], i) => `<g class="s" tabindex="0" role="button" aria-label="Star ${i + 1}"><circle cx="${x}" cy="${y}" r="20" fill="transparent"/><circle class="d" cx="${x}" cy="${y}" r="5" fill="#ffe9b0"/><text x="${x + 10}" y="${y - 8}">${i + 1}</text></g>`).join(''), '0 0 400 300'); s.classList.add('sky'); s.removeAttribute('aria-hidden');
    const line = s.querySelector('path'), g = [...s.querySelectorAll('.s')], mark = () => g.forEach((e, i) => e.classList.toggle('next', i === at)); mark();
    const hit = i => { if (at >= 10) return; if (i !== at) return void (msg.textContent = `That’s star ${i + 1}. We need star ${at + 1}.`); at++; tone(440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 24][i] / 12), .9); msg.textContent = ''; line.setAttribute('d', 'M' + P.slice(0, at).join('L') + (at === 10 ? 'Z' : '')); mark(); if (at === 10) { line.setAttribute('fill', 'rgba(217,105,74,.45)'); msg.textContent = 'Oh.'; setTimeout(win, 1600); } };
    g.forEach((e, i) => { e.addEventListener('click', () => hit(i)); e.addEventListener('keydown', k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); hit(i); } }); });
    return [h('p', { style: 'margin-top:14px' }, c.clue), s];
  }
};
const KITCHEN = '<rect width="800" height="500" fill="#29484a"/><rect y="400" width="800" height="100" fill="#4b3a2a"/><path d="M0 430h800M0 465h800M130 400l-40 100M330 400l-15 100M520 400l20 100M700 400l45 100" stroke="#392b1f" stroke-width="3"/><rect x="400" y="60" width="180" height="170" fill="#10203a" stroke="#c9a77a" stroke-width="12"/><circle cx="530" cy="110" r="24" fill="#f3e6bd"/><path d="M490 66v158M406 145h168" stroke="#c9a77a" stroke-width="7"/><rect x="386" y="230" width="208" height="14" fill="#d8b888"/><path d="M385 50q60 60 0 170zM595 50q-60 60 0 170z" fill="#a34a3a"/><rect x="60" y="130" width="260" height="14" fill="#8a6238"/><path d="M85 144v24M295 144v24" stroke="#8a6238" stroke-width="8"/><rect x="85" y="80" width="42" height="50" rx="5" fill="#d9694a"/><rect x="80" y="72" width="52" height="11" rx="4" fill="#f1e6cc"/><rect x="205" y="70" width="34" height="60" rx="4" fill="#6b8fd6"/><path d="M255 130v-44h40v44z" fill="#e8d6b0"/><rect x="560" y="330" width="240" height="16" fill="#9a6d3e"/><path d="M590 346v110M775 346v110" stroke="#7a5430" stroke-width="15"/><path d="M660 330q-22-62 36-66 58 4 36 66z" fill="#7fb0a4"/><path d="M664 305q-34-6-40-32M730 285q36-4 22 34" fill="none" stroke="#7fb0a4" stroke-width="9"/><circle cx="696" cy="258" r="7" fill="#f4b94f"/><circle cx="690" cy="90" r="46" fill="#f1e6cc" stroke="#8a6238" stroke-width="9"/><path d="M690 62v28l20 13" stroke="#2a2118" stroke-width="5" fill="none"/><rect x="40" y="250" width="290" height="22" fill="#d8b888"/><rect x="50" y="272" width="270" height="140" fill="#3b6566"/><path d="M185 272v140M75 300h85v85H75zM210 300h85v85h-85z" stroke="#274a4b" stroke-width="4" fill="none"/><path d="M120 250q-4-36 34-36t34 36z" fill="#b9c4c1"/><path d="M188 232h40" stroke="#b9c4c1" stroke-width="7"/><ellipse cx="420" cy="440" rx="150" ry="30" fill="#a34a3a"/><ellipse cx="420" cy="440" rx="112" ry="20" fill="none" stroke="#f1e6cc" stroke-width="4"/>';

/* ---------- photos ---------- */
const when = f => { const m = f.match(/^(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)/); return new Date(m[1], m[2] - 1, m[3], m[4], m[5]).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); };
function fill(el, f) { media(f).then(u => { el.src = u; if (el.tagName === 'IMG') el.classList.add('dev'); }).catch(() => el.replaceWith(h('p', { style: 'padding:30px 14px' }, 'This one wouldn’t open. Check your connection, then reload the page.'))); }
function print([f, cap]) {
  let m; if (f.endsWith('mp4')) { m = h('video', { controls: true, playsInline: true, preload: 'metadata', 'aria-label': cap }); fill(m, f); }
  else { const i = h('img', { alt: cap }); fill(i, f); m = h('button', { 'aria-label': 'Enlarge: ' + cap, onclick() { if (i.src) { $('big').firstChild.src = i.src; $('big').firstChild.alt = cap; $('big').showModal(); } } }, i); }
  return h('figure', { className: 'print' }, m, h('figcaption', {}, cap, h('time', {}, 'Sighted ' + when(f))));
}
$('big').addEventListener('click', () => $('big').close());
function compare([a, b, la, lb]) {
  const ia = h('img', { alt: la }), ib = h('img', { alt: lb }), box = h('div', { className: 'cmp' }, ia, h('div', { className: 'b' }, ib), h('div', { className: 'ln' }), h('span', { style: 'left:10px' }, la), h('span', { style: 'right:10px' }, lb));
  fill(ia, a); fill(ib, b); box.append(h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Slide between the two photos', oninput(e) { box.style.setProperty('--c', e.target.value + '%'); } })); return box;
}
function reward(c, fresh) {
  const spot = h('div'), hid = h('button', { className: 'hid', 'aria-label': 'Something is fluttering here', onclick() { const isNew = !S.moths.includes(c.id); if (isNew) { S.moths.push(c.id); save(); tone(880, .3); } const n = S.moths.length; spot.replaceChildren(h('p', { className: 'say', role: 'status' }, '“' + c.moth + '”', isNew ? h('span', { style: 'display:block;color:var(--soft);font-size:15px;margin-top:6px' }, n === 1 ? 'You found Mothew. He hides in every drawer.' : n === C.cases.length ? 'That’s every hiding place. Go and look at the cabinet.' : `Found ${n} of ${C.cases.length} times.`) : null)); } }, svg(MOTH, '0 0 64 56'));
  const next = C.cases.find(x => !S.done.includes(x.id));
  show(back(), h('h2', {}, c.name), h('div', { className: 'stage' }, h('span', { className: 'seal' }, c.letter), h('p', { style: 'margin:0' }, c.found, fresh ? h('br') : null, fresh ? 'There was a letter in the drawer, too. Keep it for later.' : null)),
    c.compare ? compare(c.compare) : null, h('div', { className: 'prints' }, c.photos.map(print)), hid, spot,
    h('div', { className: 'wide' }, next ? h('button', { className: 'btn', onclick: () => go(next.id) }, 'Next drawer: ' + next.name) : h('button', { className: 'btn', onclick: () => go('cabinet') }, 'Back to the cabinet')));
}
function bonus() { shower('heart'); show(back(), h('h2', {}, C.bonus.name), h('p', { style: 'margin-top:12px' }, C.bonus.text), h('div', { className: 'prints' }, C.bonus.photos.map(print))); }

/* ---------- the last lock ---------- */
function lock() {
  if (S.done.length < C.cases.length) return cabinet();
  const pool = C.cases.map(c => c.letter), put = [], slots = h('div', { className: 'slots' }), bag = h('div', { className: 'slots pool' }), msg = h('p', { className: 'msg', role: 'status' });
  const draw = () => {
    slots.replaceChildren(...pool.flatMap((_, i) => [...(i === 1 || i === 5 ? [h('span', { className: 'gap' })] : []), h('button', { 'aria-label': put[i] == null ? `Empty space ${i + 1}` : `Take back ${pool[put[i]]}`, onclick() { if (put[i] != null) { put.splice(i, 1); draw(); } } }, put[i] == null ? '' : pool[put[i]])]));
    bag.replaceChildren(...pool.map((l, i) => h('button', { disabled: put.includes(i), 'aria-label': 'Letter ' + l, onclick() { put.push(i); tone(330 + put.length * 40, .3); msg.textContent = ''; draw(); check(); } }, l)));
  };
  const check = () => { if (put.length < pool.length) return; if (put.map(i => pool[i]).join('') === C.finale.word) { S.end = true; save(); setTimeout(() => { shower('heart'); route('end'); }, 900); } else msg.textContent = 'So close. Tap a letter to take it back.'; };
  draw(); show(back(), h('h2', {}, 'The last lock'), h('p', { style: 'margin-top:14px' }, C.finale.prompt), slots, bag, msg);
}
function ending() {
  const f = C.finale, img = h('img', { alt: f.heading }); fill(img, f.photo);
  show(h('div', { className: 'end' }, h('figure', { className: 'print' }, img), h('div', {}, h('h1', {}, f.heading), f.letter.map(p => h('p', {}, p)), h('div', { className: 'sign' }, f.sign))),
    h('h2', { style: 'margin-top:64px' }, f.promisesTitle),
    h('div', { className: 'prom' }, f.promises.map(([a, b]) => h('button', { onclick: () => shower('heart') }, h('b', {}, a), b))),
    h('div', { className: 'wide', style: 'margin-top:30px' }, h('button', { className: 'btn plain', onclick: () => go('cabinet') }, 'Back to the cabinet')));
}

/* ---------- start ---------- */
(async () => {
  let k = location.hash.slice(1); try { k ||= localStorage[STORE + '-key'] || ''; } catch {}
  try {
    key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    C = JSON.parse(new TextDecoder().decode(await unseal('index.bin')));
  } catch (e) { return show(h('div', { className: 'intro' }, h('h1', {}, 'It’s very dark in here'), h('p', {}, e.message === 'fetch' || e instanceof TypeError ? 'The lantern couldn’t reach its cabinet. Check your connection and reload.' : 'This lantern only lights with the full link it was sent with. Open that link again, and make sure none of it was cut off at the end.'))); }
  try { localStorage[STORE + '-key'] = k; } catch {}
  document.title = C.title; route(history.state?.view);
})();
