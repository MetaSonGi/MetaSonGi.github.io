'use strict';
/* =========================================================
   직접 배선 실습 — 단자에서 단자로 전선을 끌어 연결한다.
   전선·나사 단자·와이드 스위치·콘센트를 실물처럼 그리고,
   연결 상태로 회로를 풀어 점등·단락·누전·접지를 판정한다.
   ========================================================= */
(() => {
  const BROWN = '#8b5a2b', BLUE = '#2563eb', PE = 'pe', BLACK = '#262a31', GRAY = '#9aa3ae';
  const COLORS = [[BROWN, '갈색', 'L 활선'], [BLUE, '청색', 'N 중성선'], [PE, '녹황', 'PE 접지'], [BLACK, '흑색', '스위치 귀로'], [GRAY, '회색', '3로 연결선']];
  const W = {ex: 0, comps: [], wires: [], color: BROWN, sel: null, mcb: true, msg: '', drag: null, pend: null, nid: 1, plug: true, volt: true, sw: {}};
  const svg = () => document.getElementById('wire');
  const q = s => document.querySelector(s);

  /* ---------- 부품 ---------- */
  const screw = (x, y, key, label) => `<g class="term" data-t="${key}" transform="translate(${x} ${y})">
    <circle r="16" fill="transparent"/><circle r="10.5" fill="url(#brass)" stroke="#7a5a12" stroke-width="1.2"/>
    <path d="M-6 -1.2 H6 V1.2 H-6z" fill="#6b4e0e" transform="rotate(-30)"/><circle r="10.5" fill="none" stroke="#fff6" stroke-width="1" stroke-dasharray="8 40"/>
    <text y="-15" text-anchor="middle" class="tlbl">${label}</text></g>`;
  const TYPES = {
    panel: {w: 200, h: 260, terms: [['L', 45, 228, 'L'], ['N', 100, 228, 'N'], ['PE', 155, 228, '⏚']],
      draw: (c, st) => `<rect width="200" height="260" rx="10" fill="url(#steel)" stroke="#6b7684" filter="url(#sh)"/>
        <rect x="14" y="14" width="172" height="26" rx="4" fill="#1f2a37"/><text x="100" y="32" text-anchor="middle" fill="#e5edf5" font-size="12" font-weight="700">분전반 · 220V</text>
        <g class="clk" data-mcb="1"><rect x="62" y="52" width="76" height="118" rx="6" fill="#f4f6f8" stroke="#9aa5b1"/>
          <rect x="70" y="58" width="60" height="14" rx="2" fill="${W.mcb ? '#16a34a' : '#dc2626'}"/><text x="100" y="69" text-anchor="middle" fill="#fff" font-size="9" font-weight="700">${W.mcb ? 'ON' : 'OFF'}</text>
          <rect x="88" y="${W.mcb ? 80 : 112}" width="24" height="36" rx="4" fill="#2b3440"/><rect x="91" y="${W.mcb ? 82 : 136}" width="18" height="8" rx="2" fill="#4b5563"/>
          <text x="100" y="138" text-anchor="middle" fill="#334155" font-size="8.5" font-weight="700">누전차단기</text><text x="100" y="150" text-anchor="middle" fill="#64748b" font-size="8">20A · 30mA</text>
          <rect x="74" y="154" width="20" height="10" rx="2" fill="#f59e0b"/><text x="84" y="162" text-anchor="middle" font-size="6.5" font-weight="700">TEST</text></g>
        <rect x="20" y="198" width="160" height="52" rx="5" fill="#e5e7eb" stroke="#9aa5b1"/>`},
    sw1: {w: 130, h: 210, terms: [['a', 40, 188, '1'], ['b', 90, 188, '2']],
      draw: (c, st) => plate(c, st, '단로 스위치')},
    sw3: {w: 130, h: 210, terms: [['c', 30, 188, 'COM'], ['t1', 65, 188, '1'], ['t2', 100, 188, '2']],
      draw: (c, st) => plate(c, st, '3로 스위치')},
    lamp: {w: 180, h: 200, terms: [['a', 65, 178, '①'], ['b', 115, 178, '②']],
      draw: (c, st) => `<circle cx="90" cy="76" r="${st.lit ? 96 : 0}" fill="url(#lampGlow)" class="glowR"/>
        <circle cx="90" cy="76" r="66" fill="#f8fafc" stroke="#b6c0cc" stroke-width="3" filter="url(#sh)"/>
        <circle cx="90" cy="76" r="54" fill="${st.lit ? 'url(#ledOn)' : 'url(#ledOff)'}"/>
        <circle cx="90" cy="76" r="54" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>
        <text x="90" y="81" text-anchor="middle" font-size="12" font-weight="700" fill="${st.lit ? '#7a5d00' : '#94a3b8'}">${st.lit ? 'LED ON' : 'LED 등'}</text>
        <rect x="40" y="152" width="100" height="44" rx="6" fill="#e5e7eb" stroke="#9aa5b1"/>`},
    outlet: {w: 190, h: 230, terms: [['L', 45, 206, 'L'], ['N', 95, 206, 'N'], ['PE', 145, 206, '⏚']],
      draw: (c, st) => `<rect x="10" y="0" width="170" height="160" rx="14" fill="#fbfbfa" stroke="#c9ced6" stroke-width="2" filter="url(#sh)"/>
        ${[48, 112].map(y => `<g><circle cx="95" cy="${y - 8}" r="24" fill="#eef0f2" stroke="#cfd5dc"/><circle cx="85" cy="${y - 8}" r="4" fill="#2b3440"/><circle cx="105" cy="${y - 8}" r="4" fill="#2b3440"/>
          <rect x="91" y="${y - 32}" width="8" height="5" rx="1" fill="#c0c7cf"/><rect x="91" y="${y + 11}" width="8" height="5" rx="1" fill="#c0c7cf"/></g>`).join('')}
        <circle cx="160" cy="18" r="5" fill="${st.live ? '#22c55e' : '#cbd5e1'}"/>
        <rect x="20" y="176" width="150" height="44" rx="6" fill="#e5e7eb" stroke="#9aa5b1"/>
        ${W.plug ? `<g><path d="M95 40 C 140 40 150 -10 205 -18" stroke="#2b3440" stroke-width="5" fill="none"/>
          <g transform="translate(205 -64)"><circle r="34" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/><g class="${st.live ? 'fanRun' : ''}" style="transform-origin:0 0">
          ${[0, 120, 240].map(a => `<ellipse rx="8" ry="24" cy="-13" fill="#60a5fa" transform="rotate(${a})"/>`).join('')}</g><circle r="5" fill="#334155"/>
          <text y="50" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">선풍기</text></g></g>` : ''}`}
  };
  function plate(c, st, name) {
    const on = st.on, three = c.type === 'sw3';
    return `<g class="clk" data-sw="${c.id}"><rect x="5" y="0" width="120" height="150" rx="12" fill="#fbfbfa" stroke="#c9ced6" stroke-width="2" filter="url(#sh)"/>
      <rect x="22" y="16" width="86" height="118" rx="8" fill="${on ? 'url(#rockOn)' : 'url(#rockOff)'}" stroke="#d6dbe1"/>
      <rect x="56" y="${on ? 26 : 112}" width="18" height="4" rx="2" fill="${on ? '#f59e0b' : '#cbd5e1'}"/>
      <text x="65" y="80" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">${three ? (on ? '▲ 1' : '▼ 2') : (on ? 'ON' : 'OFF')}</text></g>
      <text x="65" y="-9" text-anchor="middle" font-size="12" font-weight="700" fill="#475569">${name}</text>
      <rect x="10" y="172" width="110" height="34" rx="6" fill="#e5e7eb" stroke="#9aa5b1"/>`;
  }
  const L3 = [['p', 'panel', 40, 380]];
  const EXW = [
    {t: '1. 스위치로 전등 켜기', goal: '단로 스위치로 LED 등을 켜고 끄세요. 스위치는 꼭 <b>활선(L)</b> 쪽에 넣어야 해요.',
      hint: ['분전반 L → 스위치 1 (갈색)', '스위치 2 → 등 ① (흑색)', '분전반 N → 등 ② (청색)'],
      comps: [...L3, ['s', 'sw1', 420, 170], ['l', 'lamp', 760, 120]],
      sol: [['p.L', 's.a', BROWN], ['s.b', 'l.a', BLACK], ['p.N', 'l.b', BLUE]], check: 'lamp1'},
    {t: '2. 접지 콘센트', goal: '콘센트에 L·N·접지(PE)를 연결해 선풍기를 돌리세요. 접지선이 빠지면 불합격이에요.',
      hint: ['분전반 L → 콘센트 L (갈색)', '분전반 N → 콘센트 N (청색)', '분전반 ⏚ → 콘센트 ⏚ (녹황)'],
      comps: [...L3, ['o', 'outlet', 620, 300]],
      sol: [['p.L', 'o.L', BROWN], ['p.N', 'o.N', BLUE], ['p.PE', 'o.PE', PE]], check: 'outlet'},
    {t: '3. 3로 스위치 (계단 등)', goal: '1층·2층 두 곳의 3로 스위치 어느 쪽으로도 같은 등을 켜고 끌 수 있게 연결하세요.',
      hint: ['분전반 L → 1층 스위치 COM (갈색)', '1층 1 ↔ 2층 1, 1층 2 ↔ 2층 2 (회색 2가닥)', '2층 COM → 등 ① (흑색), 분전반 N → 등 ② (청색)'],
      comps: [...L3, ['s1', 'sw3', 330, 170], ['l', 'lamp', 560, 60], ['s2', 'sw3', 880, 170]],
      sol: [['p.L', 's1.c', BROWN], ['s1.t1', 's2.t1', GRAY], ['s1.t2', 's2.t2', GRAY], ['s2.c', 'l.a', BLACK], ['p.N', 'l.b', BLUE]], check: 'three'},
    {t: '4. 자유 배선', goal: '부품을 마음대로 연결해 보세요. 일부러 합선·누전을 만들어 차단기가 어떻게 동작하는지도 확인해 보세요.',
      hint: ['L과 N을 바로 이으면 합선(단락)', 'L과 ⏚를 이으면 누전', '검전 표시를 켜면 전기가 살아 있는 선이 빨갛게 보여요'],
      comps: [...L3, ['s', 'sw1', 300, 170], ['l', 'lamp', 470, 50], ['l2', 'lamp', 700, 50], ['s2', 'sw3', 920, 170], ['o', 'outlet', 920, 430]], sol: null, check: 'free'}
  ];

  /* ---------- 회로 풀이 ---------- */
  function solve(swOverride, noTrip) {
    const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k]))), u = (a, b) => { par[f(a)] = f(b); };
    for (const w of W.wires) u(w.a, w.b);
    const swOn = id => (swOverride && id in swOverride ? swOverride[id] : !!W.sw[id]);
    for (const c of W.comps) {
      if (c.type === 'sw1' && swOn(c.id)) u(c.id + '.a', c.id + '.b');
      if (c.type === 'sw3') u(c.id + '.c', c.id + (swOn(c.id) ? '.t1' : '.t2'));
    }
    const on = W.mcb || noTrip;
    const rL = f('p.L'), rN = f('p.N'), rPE = f('p.PE');
    const res = {short: on && rL === rN, leak: on && rL === rPE, lit: {}, live: {}, grounded: {}, hot: new Set(), f, rL, rN, rPE};
    const pair = (a, b) => on && !res.short && !res.leak && ((f(a) === rL && f(b) === rN) || (f(a) === rN && f(b) === rL));
    for (const c of W.comps) {
      if (c.type === 'lamp') res.lit[c.id] = pair(c.id + '.a', c.id + '.b');
      if (c.type === 'outlet') { res.live[c.id] = pair(c.id + '.L', c.id + '.N'); res.grounded[c.id] = f(c.id + '.PE') === rPE; }
    }
    if (on && !res.short && !res.leak) for (const w of W.wires) if (f(w.a) === rL) res.hot.add(w.id);
    if (!noTrip && W.mcb && (res.short || res.leak)) {
      W.mcb = false;
      W.msg = res.short ? '⚡ 합선! L과 N이 바로 이어져 누전차단기가 떨어졌어요.' : '💧 누전! L이 접지(PE)로 새서 누전차단기가 떨어졌어요.';
      window.toast && toast(W.msg); window.log && log(W.msg, true);
      return solve(swOverride, noTrip);
    }
    return res;
  }

  /* ---------- 검사 ---------- */
  function colorNotes() {
    const n = [], name = c => (COLORS.find(x => x[0] === c) || [, '기타'])[1];
    for (const w of W.wires) {
      const ends = [w.a, w.b];
      if (ends.includes('p.N') && w.color !== BLUE) n.push(`중성선(N)은 청색을 써요 (지금 ${name(w.color)})`);
      if (ends.includes('p.L') && w.color !== BROWN) n.push(`분전반 L에서 나가는 활선은 갈색을 써요 (지금 ${name(w.color)})`);
      if (ends.some(e => /\.PE$/.test(e)) && w.color !== PE) n.push(`접지선(⏚)은 녹황색을 써요 (지금 ${name(w.color)})`);
      if (w.color === PE && !ends.every(e => /\.PE$/.test(e))) n.push('녹황색 선은 접지 전용이에요. 다른 단자에 쓰면 안 돼요.');
    }
    return [...new Set(n)];
  }
  function check() {
    const ex = EXW[W.ex], out = [];
    let pass = false;
    const base = solve({}, true);
    if (base.short || base.leak) out.push(['bad', base.short ? '합선 상태예요. L과 N이 어디선가 바로 이어져 있어요.' : '누전 상태예요. L이 접지(⏚)에 닿아 있어요.']);
    else if (ex.check === 'lamp1') {
      const on = solve({s: true}, true), off = solve({s: false}, true);
      if (!on.lit.l) out.push(['bad', '스위치를 켜도 등이 안 켜져요. L에서 스위치를 거쳐 등으로, 등에서 N으로 길이 이어졌는지 보세요.']);
      else if (off.lit.l) out.push(['bad', '스위치를 꺼도 등이 켜져 있어요. 스위치를 거치지 않는 길이 있어요.']);
      else if ([off.f('l.a'), off.f('l.b')].includes(off.rL)) out.push(['bad', '불은 켜지고 꺼지지만, <b>스위치가 중성선(N) 쪽</b>에 있어요. 꺼도 등에 220V가 남아 있어 전구를 갈다가 감전될 수 있어요.']);
      else { pass = true; out.push(['good', '합격! 스위치가 활선(L)을 끊어서, 끄면 등에 전기가 전혀 남지 않아요.']); }
    } else if (ex.check === 'outlet') {
      if (!base.live.o) out.push(['bad', '콘센트에 전기가 안 와요. L과 N이 콘센트의 L·N 단자에 하나씩 가야 해요.']);
      else if (!base.grounded.o) out.push(['bad', '선풍기는 돌지만 <b>접지가 빠졌어요</b>. 기기가 누전되면 전기가 사람 몸으로 흘러요.']);
      else { pass = true; out.push(['good', '합격! L·N으로 전기가 오고, 접지가 있어서 누전돼도 전기가 땅으로 빠져요.']); }
    } else if (ex.check === 'three') {
      const lit = (a, b) => solve({s1: a, s2: b}, true);
      const st = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => lit(!!a, !!b));
      if (st.some(r => r.short || r.leak)) out.push(['bad', '스위치 위치에 따라 합선이 생겨요. 3로 스위치 1·2 단자를 L이나 N에 바로 연결하지 않았는지 보세요.']);
      else {
        const v = st.map(r => !!r.lit.l), flipA = v[0] !== v[2] && v[1] !== v[3], flipB = v[0] !== v[1] && v[2] !== v[3];
        if (!v.some(Boolean)) out.push(['bad', '어떤 조합으로도 등이 안 켜져요.']);
        else if (!(flipA && flipB)) out.push(['bad', `한쪽 스위치로만 켜지고 꺼져요. 두 스위치의 1↔1, 2↔2를 각각 이어 주세요. (켜짐 조합: ${['↓↓', '↓↑', '↑↓', '↑↑'].filter((_, i) => v[i]).join(', ')})`]);
        else { pass = true; out.push(['good', '합격! 어느 스위치를 눌러도 등 상태가 바뀌어요. 계단·복도 등이 이렇게 연결돼요.']); }
      }
    } else {
      const lit = Object.values(base.lit).filter(Boolean).length, live = Object.values(base.live).filter(Boolean).length;
      out.push(['note', `켜진 등 ${lit}개 · 전기가 오는 콘센트 ${live}개 · 연결 ${W.wires.length}개`]);
      if (W.comps.some(c => c.type === 'outlet') && base.live.o && !base.grounded.o) out.push(['bad', '콘센트 접지가 빠져 있어요.']);
      pass = true;
    }
    for (const n of colorNotes()) out.push(['note', '🎨 ' + n]);
    q('#wResult').innerHTML = out.map(([k, t]) => `<p class="${k === 'good' ? 'good' : k === 'bad' ? 'bad' : ''}">${t}</p>`).join('');
    if (pass && ex.check !== 'free') { W.done[W.ex] = true; try { localStorage.setItem('wire-done-v1', JSON.stringify(W.done)); } catch (e) {} side(); }
  }
  try { W.done = JSON.parse(localStorage.getItem('wire-done-v1') || '{}'); } catch (e) { W.done = {}; }

  /* ---------- 그리기 ---------- */
  const termPos = key => {
    const [id, t] = key.split('.'), c = W.comps.find(x => x.id === id); if (!c) return null;
    const d = TYPES[c.type].terms.find(x => x[0] === t); return d ? [c.x + d[1], c.y + d[2]] : null;
  };
  const curve = (a, b) => {
    const dy = Math.max(70, Math.abs(a[0] - b[0]) * 0.22 + 40);
    return `M${a[0]} ${a[1]} C${a[0]} ${a[1] + dy} ${b[0]} ${b[1] + dy} ${b[0]} ${b[1]}`;
  };
  function wireSvg(w, hot) {
    const a = termPos(w.a), b = termPos(w.b); if (!a || !b) return '';
    const d = curve(a, b), sel = W.sel === w.id, pe = w.color === PE, col = pe ? '#16a34a' : w.color;
    return `<g class="wire3" data-w="${w.id}">
      <path d="${d}" stroke="#0005" stroke-width="9" fill="none" transform="translate(2 4)"/>
      ${sel ? `<path d="${d}" stroke="#38bdf8" stroke-width="15" fill="none" opacity=".55"/>` : ''}
      <path d="${d}" stroke="${col}" stroke-width="8" fill="none" stroke-linecap="round"/>
      ${pe ? `<path d="${d}" stroke="#facc15" stroke-width="8" fill="none" stroke-dasharray="10 10"/>` : ''}
      <path d="${d}" stroke="#ffffff" stroke-opacity=".35" stroke-width="2" fill="none" transform="translate(-1.5 -1.5)"/>
      ${hot && W.volt ? `<path d="${d}" class="hotLine" fill="none"/>` : ''}
      <path d="${d}" stroke="transparent" stroke-width="18" fill="none"/>
      ${[a, b].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="#d08a3a" stroke="#8a5a1c"/>`).join('')}</g>`;
  }
  function render() {
    const r = solve();
    const st = c => ({on: !!W.sw[c.id], lit: !!r.lit[c.id], live: !!r.live[c.id]});
    const comps = W.comps.map(c => {
      const T = TYPES[c.type];
      return `<g transform="translate(${c.x} ${c.y})">${T.draw(c, st(c))}</g>`;
    }).join('');
    const terms = W.comps.map(c => `<g transform="translate(${c.x} ${c.y})">${TYPES[c.type].terms.map(([k, x, y, l]) => screw(x, y, c.id + '.' + k, l)).join('')}</g>`).join('');
    const wires = W.wires.map(w => wireSvg(w, r.hot.has(w.id))).join('');
    let prev = '';
    if (W.drag && W.drag.moved) { const a = termPos(W.drag.from); prev = `<path d="${curve(a, [W.drag.x, W.drag.y])}" stroke="${W.color === PE ? '#16a34a' : W.color}" stroke-width="7" fill="none" stroke-dasharray="10 6" opacity=".75" pointer-events="none"/>`; }
    const pend = W.pend ? (() => { const p = termPos(W.pend); return `<circle cx="${p[0]}" cy="${p[1]}" r="17" fill="none" stroke="#0ea5e9" stroke-width="3" class="pendRing" pointer-events="none"/>`; })() : '';
    svg().innerHTML = DEFS + `<rect width="1200" height="680" fill="url(#board)"/>${[200, 400, 600, 800, 1000].map(x => `<path d="M${x} 0 V680" stroke="#c9c2b4" stroke-width="1" stroke-dasharray="2 10"/>`).join('')}
      ${comps}${wires}${terms}${prev}${pend}
      ${W.msg && !W.mcb ? `<g><rect x="300" y="16" width="600" height="40" rx="10" fill="#fee2e2" stroke="#fca5a5"/><text x="600" y="42" text-anchor="middle" font-size="15" font-weight="800" fill="#b91c1c">${W.msg}</text></g>` : ''}`;
    q('#wStat').innerHTML = `차단기 <span class="state ${W.mcb ? 'on' : 'trip'}">${W.mcb ? 'ON' : 'OFF (트립)'}</span> · 연결 ${W.wires.length}개`;
  }
  const DEFS = `<defs>
    <radialGradient id="brass" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#d6a730"/><stop offset="1" stop-color="#8a6510"/></radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe4ea"/><stop offset="1" stop-color="#b9c1cb"/></linearGradient>
    <linearGradient id="rockOn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9ecef"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <linearGradient id="rockOff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#e9ecef"/></linearGradient>
    <radialGradient id="ledOn" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#fff7c2"/><stop offset="1" stop-color="#ffe066"/></radialGradient>
    <radialGradient id="ledOff" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#dde3ea"/></radialGradient>
    <radialGradient id="lampGlow"><stop offset="0" stop-color="#fff3a0" stop-opacity=".95"/><stop offset="1" stop-color="#fff3a0" stop-opacity="0"/></radialGradient>
    <pattern id="board" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#ece6da"/><circle cx="6" cy="9" r="1" fill="#d9d1c2"/><circle cx="27" cy="31" r="1.2" fill="#d9d1c2"/><circle cx="33" cy="12" r=".8" fill="#ddd5c6"/></pattern>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".28"/></filter></defs>`;

  /* ---------- 조작 ---------- */
  function load(i, withSol) {
    W.ex = i; const ex = EXW[i];
    W.comps = ex.comps.map(([id, type, x, y]) => ({id, type, x, y}));
    W.wires = []; W.sel = null; W.pend = null; W.sw = {}; W.mcb = true; W.msg = '';
    if (withSol && ex.sol) for (const [a, b, col] of ex.sol) W.wires.push({id: 'w' + W.nid++, a, b, color: col});
    q('#wResult').innerHTML = '';
    side(); render();
  }
  function addWire(a, b) {
    if (a === b) return;
    if (a.split('.')[0] === b.split('.')[0] && !['sw1', 'sw3'].includes((W.comps.find(c => c.id === a.split('.')[0]) || {}).type)) { /* 같은 부품 단자끼리도 허용 (실수 체험) */ }
    if (W.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) { window.toast && toast('이미 연결된 선이에요.'); return; }
    if (W.wires.filter(w => w.a === a || w.b === a).length >= 3 || W.wires.filter(w => w.a === b || w.b === b).length >= 3) { window.toast && toast('나사 단자 하나에는 선을 3가닥까지만 물릴 수 있어요.'); return; }
    W.wires.push({id: 'w' + W.nid++, a, b, color: W.color}); W.sel = null;
  }
  const pt = e => { const s = svg(), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = p.matrixTransform(s.getScreenCTM().inverse()); return [m.x, m.y]; };
  function bind() {
    const s = svg();
    s.addEventListener('pointerdown', e => {
      const t = e.target.closest('[data-t]');
      if (t) { e.preventDefault(); const [x, y] = pt(e); W.drag = {from: t.dataset.t, x, y, sx: e.clientX, sy: e.clientY, moved: false}; s.setPointerCapture(e.pointerId); return; }
      const sw = e.target.closest('[data-sw]'); if (sw) { W.sw[sw.dataset.sw] = !W.sw[sw.dataset.sw]; render(); return; }
      if (e.target.closest('[data-mcb]')) { W.mcb = !W.mcb; if (W.mcb) W.msg = ''; window.log && log(`분전반 차단기 ${W.mcb ? 'ON' : 'OFF'}`); render(); return; }
      const w = e.target.closest('[data-w]'); if (w) { W.sel = W.sel === w.dataset.w ? null : w.dataset.w; render(); side(); return; }
      W.pend = null; W.sel = null; render(); side();
    });
    s.addEventListener('pointermove', e => {
      if (!W.drag) return; const [x, y] = pt(e); W.drag.x = x; W.drag.y = y;
      if (Math.hypot(e.clientX - W.drag.sx, e.clientY - W.drag.sy) > 6) W.drag.moved = true;
      if (W.drag.moved) render();
    });
    s.addEventListener('pointerup', e => {
      if (!W.drag) return; const d = W.drag; W.drag = null;
      const el = document.elementFromPoint(e.clientX, e.clientY), t = el && el.closest('[data-t]');
      if (d.moved) { if (t && t.dataset.t !== d.from) addWire(d.from, t.dataset.t); }
      else if (W.pend && W.pend !== d.from) { addWire(W.pend, d.from); W.pend = null; }
      else W.pend = W.pend === d.from ? null : d.from;
      render(); side();
    });
    s.addEventListener('dblclick', e => { const w = e.target.closest('[data-w]'); if (w) { W.wires = W.wires.filter(x => x.id !== w.dataset.w); W.sel = null; render(); side(); } });
    document.addEventListener('keydown', e => {
      if (!s.classList.contains('cur')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && W.sel) { W.wires = W.wires.filter(x => x.id !== W.sel); W.sel = null; render(); side(); e.preventDefault(); }
      if (e.key === 'Escape') { W.pend = null; W.sel = null; render(); }
    });
  }
  function side() {
    const ex = EXW[W.ex];
    q('#wList').innerHTML = EXW.map((x, i) => `<button data-wex="${i}" class="${i === W.ex ? 'cur' : ''}">${x.t}${W.done[i] ? ' ✓' : ''}</button>`).join('');
    q('#wGoal').innerHTML = ex.goal;
    q('#wHint').innerHTML = ex.hint.map(h => `<li>${h}</li>`).join('');
    q('#wColors').innerHTML = COLORS.map(([c, n, r]) => `<button data-wc="${c}" class="wcol ${W.color === c ? 'cur' : ''}" title="${r}"><i style="background:${c === PE ? 'repeating-linear-gradient(90deg,#16a34a 0 6px,#facc15 6px 12px)' : c}"></i>${n}<small>${r}</small></button>`).join('');
    q('#wDel').disabled = !W.sel;
  }
  function init() {
    q('#wList').onclick = e => { const b = e.target.closest('[data-wex]'); if (b) load(+b.dataset.wex, false); };
    q('#wColors').onclick = e => { const b = e.target.closest('[data-wc]'); if (b) { W.color = b.dataset.wc; side(); } };
    q('#wCheck').onclick = check;
    q('#wSol').onclick = () => { if (!EXW[W.ex].sol) return toast('자유 배선은 정답이 없어요.'); load(W.ex, true); toast('정답 배선을 불러왔어요. 스위치를 눌러 확인해 보세요.'); };
    q('#wClear').onclick = () => load(W.ex, false);
    q('#wDel').onclick = () => { W.wires = W.wires.filter(x => x.id !== W.sel); W.sel = null; render(); side(); };
    q('#wVolt').onchange = e => { W.volt = e.target.checked; render(); };
    q('#wPlug').onchange = e => { W.plug = e.target.checked; render(); };
    bind(); load(0, false);
  }
  window.wiringInit = init;
})();
