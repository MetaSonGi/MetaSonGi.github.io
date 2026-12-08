'use strict';
/* =========================================================
   공통 유틸 · 상태
   ========================================================= */
const $ = s => document.querySelector(s);
const GRID = 10;
const snap = v => Math.round(v / GRID) * GRID;
const esc = s => String(s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const T = (x, y, s, cls = 'lbl') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let comps = [], links = [], nextId = 1, byId = {};
let running = true;

const P = (id, k, x, y, o = {}) => Object.assign({id, k, x, y}, o);
const E = (id, x, y, label = '', c = 'yel', o = {}) => P(id, 'elec', x, y, Object.assign({label, c}, o));

/* 부품 로컬 좌표 → 작업대 좌표 (회전·반전 반영) */
function localToTable(c, lx, ly) {
  const d = DEFS[c.type];
  let dx = (c.flip ? d.w - lx : lx) - d.w / 2, dy = ly - d.h / 2;
  for (let i = 0; i < (c.rot || 0); i++) [dx, dy] = [-dy, dx];
  return {x: c.x + d.w / 2 + dx, y: c.y + d.h / 2 + dy};
}
function footprint(c) {
  const d = DEFS[c.type], r = (c.rot || 0) % 2;
  const w = r ? d.h : d.w, h = r ? d.w : d.h, cx = c.x + d.w / 2, cy = c.y + d.h / 2;
  return {x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, cx, cy};
}

/* =========================================================
   텍스처용 SVG 스타일
   ========================================================= */
const TEX_CSS = `
text{font-family:"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif}
.body{stroke:#8a96a5;stroke-width:1.5}.bodyA{fill:#eef1f5}.bodyE{fill:#2b323c;stroke:#151a21}
.ttl,.lbl,.small,.tiny,.plbl,.mk,.miniT,.swTxt,.lcdT{text-anchor:middle}
.ttl,.ttlL{font-size:12px;font-weight:700;fill:#1f2937}.big{font-size:15px}
.lbl{font-size:11px;font-weight:700;fill:#1f2937}.small{font-size:11px;fill:#374151}.tiny{font-size:9.5px;fill:#4b5563}
.plbl{font-size:9.5px;font-weight:700;fill:#334155}
.E .ttl,.E .ttlL,.E .lbl,.E .tiny,.E .small,.E .plbl{fill:#e8edf3}.E text.red{fill:#f87171}
.metal{fill:#cfd6de;stroke:#8a96a5}.bowl{fill:#dbeafe;stroke:#64748b}.gauge{fill:#fff;stroke:#475569;stroke-width:2}
.tick{stroke:#475569;stroke-width:1.5}.needle{stroke:#dc2626;stroke-width:2;stroke-linecap:round}.hub{fill:#334155}
.swOn{fill:#16a34a}.swOff{fill:#9ca3af}.swTxt{font-size:10.5px;font-weight:700;fill:#fff}
.ln{stroke:#1f2937;stroke-width:1.6;fill:none}.exh{fill:#1f2937}.vbox{fill:#fff;stroke:#1f2937;stroke-width:1.6}.vbox.act{fill:#e0ebff}
.sol{fill:#fff;stroke:#1f2937;stroke-width:1.6}.sol.on{fill:#facc15}
.mini{fill:#e2e8f0;stroke:#64748b}.E .mini{fill:#475569;stroke:#94a3b8}.miniT{font-size:13px;font-weight:700;fill:#1f2937}.E .miniT{fill:#fff}
.led{fill:#3f3f46;stroke:#18181b}.led.onG{fill:#4ade80}.led.onR{fill:#f87171}
.coil{fill:#e5e7eb;stroke:#9ca3af}.coil.on{fill:#facc15}
.blade{stroke:#e5e7eb;stroke-width:3;stroke-linecap:round}.A .blade{stroke:#475569}
.bezel{fill:#11161c;stroke:#64748b;stroke-width:2}
.lever{stroke:#d1d5db;stroke-width:6;stroke-linecap:round}.hub2{fill:#9ca3af}
.lcd{fill:#0f2a1a;stroke:#4b5563}.lcdT{font-size:12px;font-weight:700;fill:#4ade80;font-family:Consolas,monospace}
.bz{fill:#3f4650;stroke:#64748b}.bzh{fill:#111}
.lsbody{fill:#475569;stroke:#1f2937}.lsLever{stroke:#334155;stroke-width:4;stroke-linecap:round}.roller{fill:#e5e7eb;stroke:#334155;stroke-width:2}
.thread{fill:#cbd5e1;stroke:#64748b}.face{fill:#f59e0b;stroke:#92400e}
.mline{stroke:#e5e7eb;stroke-width:2.5;fill:none}.mech{stroke:#94a3b8;stroke-width:1.5;stroke-dasharray:4 3}.heat{stroke:#fca5a5;stroke-width:2;fill:none}
.hole{fill:#0b0f14;stroke:#4b5563;stroke-width:1.5}.holeA{fill:#334155;stroke:#94a3b8;stroke-width:1.5}
.warnT{font-size:10px;font-weight:700;fill:#f87171;text-anchor:middle}
.flipped text{transform-box:fill-box;transform-origin:center;transform:scale(-1,1)}
`;
const TEX_DEFS = `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10z" fill="#1f2937"/></marker></defs>`;

/* =========================================================
   부품 정의
   ========================================================= */
/* 미쓰비시 디바이스 표기: X·Y 는 FX5 8진수 / Q·iQ-R 16진수, B 16진수, M·L 10진수 */
function devParse(dev, ser) {
  const m = /^(X|Y|M|L|B|F)([0-9A-F]+)$/.exec(String(dev || '').trim().toUpperCase());
  if (!m) return null;
  const base = m[1] === 'X' || m[1] === 'Y' ? (ser === 'q' ? 16 : 8) : m[1] === 'B' ? 16 : 10;
  const n = parseInt(m[2], base);
  return isNaN(n) || n.toString(base).toUpperCase() !== m[2].replace(/^0+(?=.)/, '') ? null : {p: m[1], n, base};
}
function devRange(dev, count, ser) {
  const d = devParse(dev, ser);
  return d ? `${d.p}${d.n.toString(d.base).toUpperCase()}~${d.p}${(d.n + count - 1).toString(d.base).toUpperCase()}` : `${dev} (잘못된 주소)`;
}
/* 지멘스 주소: M10.0 / MB10 / Q0.0 / I0.0 / DB1.DBX0.0 / DB1.DBB0 (독일식 E·A 허용), 시작은 .0 비트 */
function s7Parse(dev) {
  let t = String(dev || '').trim().toUpperCase().replace(/\s/g, '');
  t = t.replace(/^E(?=B?\d)/, 'I').replace(/^A(?=B?\d)/, 'Q');
  let m = /^([IQM])(\d+)\.0$/.exec(t) || /^([IQM])B(\d+)$/.exec(t);
  if (m) return {area: m[1], db: 0, byte: +m[2]};
  m = /^DB(\d+)\.DBX(\d+)\.0$/.exec(t) || /^DB(\d+)\.DBB(\d+)$/.exec(t);
  return m ? {area: 'DB', db: +m[1], byte: +m[2]} : null;
}
function s7Range(dev, count) {
  const a = s7Parse(dev); if (!a) return `${dev} (잘못된 주소)`;
  const endB = a.byte + Math.ceil(count / 8) - 1, last = (count - 1) % 8;
  return a.area === 'DB' ? `DB${a.db}.DBX${a.byte}.0~DBX${endB}.${last}` : `${a.area}${a.byte}.0~${a.area}${endB}.${last}`;
}
/* 옴론 주소: W10.00 / W10 / H0.05 / D100.00 / CIO100.00 / 100.00(=CIO) — 비트 00~15 */
function omParse(dev) {
  const m = /^(CIO|W|H|D)?(\d+)(?:\.(\d{1,2}))?$/.exec(String(dev || '').trim().toUpperCase().replace(/\s/g, ''));
  if (!m || +(m[3] || 0) > 15) return null;
  return {area: m[1] || 'CIO', word: +m[2], bit: +(m[3] || 0)};
}
function omRange(dev, count) {
  const a = omParse(dev); if (!a) return `${dev} (잘못된 주소)`;
  const p = a.area === 'CIO' ? '' : a.area, f = (w, b) => `${p}${w}.${String(b).padStart(2, '0')}`;
  const e = a.bit + count - 1;
  return `${f(a.word, a.bit)}~${f(a.word + Math.floor(e / 16), e % 16)}`;
}
/* 외부 PLC 연동 모듈 정의 (제조사별) */
const MAKERS = {
  mitsubishi: {label: '미쓰비시 PLC 연동', desc: '실제 PLC와 SLMP 통신 (IN16·OUT16)', named: 'MEL', sub: '미쓰비시 PLC 연동 (SLMP / MC 프로토콜)',
    init: {url: 'http://127.0.0.1:8790', inDev: 'M100', outDev: 'M200'},
    range: (dev, info) => devRange(dev, 16, (info && info.series) || 'fx5'), valid: (dev, info) => !!devParse(dev, (info && info.series) || 'fx5'),
    where: i => `${i.ip}:${i.port} (${String(i.series || '').toUpperCase()})`},
  siemens: {label: '지멘스 PLC 연동', desc: 'S7-1200·1500 등 S7 통신 (IN16·OUT16)', named: 'S7-', sub: '지멘스 S7 PLC 연동 (S7 통신 / PUT·GET)',
    init: {url: 'http://127.0.0.1:8791', inDev: 'M10.0', outDev: 'M20.0'},
    range: dev => s7Range(dev, 16), valid: dev => !!s7Parse(dev),
    where: i => `${i.ip} (랙 ${i.rack} / 슬롯 ${i.slot})`},
  omron: {label: '옴론 PLC 연동', desc: 'CP1·CJ·NJ 등 FINS 통신 (IN16·OUT16)', named: 'OMR', sub: '옴론 PLC 연동 (FINS / UDP)',
    init: {url: 'http://127.0.0.1:8792', inDev: 'W10.00', outDev: 'W20.00'},
    range: dev => omRange(dev, 16), valid: dev => !!omParse(dev),
    where: i => `${i.ip} (FINS 노드 ${i.node})`}
};
function extPlcDef(maker) {
  const mk = MAKERS[maker];
  return {
    label: mk.label, desc: mk.desc, grp: 'elec', w: 560, h: 205, dark: true, named: mk.named, maker,
    // offline: 브리지·PLC 와 통신이 안 될 때 — 'off' 출력 OFF / 'hold' 마지막 출력 유지 / 'ladder' 내장 래더로 운전
    init: () => ({...mk.init, offline: 'off', prog: [{cols: [[{t: 'NO', d: 'X0'}]], coil: {op: 'OUT', d: 'Y0', k: 10}}]}),
    st: () => ({pw: false, x: Array(16).fill(false), y: Array(16).fill(false), yPlc: Array(16).fill(false), yHold: Array(16).fill(false),
      m: Array(64).fill(false), tm: {}, cn: {}, mon: null, src: 'none', link: 'off', err: '', info: null}),
    ports: [E('pv', 22, 46, '+24V', 'red'), E('pg', 52, 46, '0V', 'blk')]
      .concat([...Array(16).keys()].map(i => E('x' + i, 36 + i * 30, 112, String(i))))
      .concat([...Array(16).keys()].map(i => E('y' + i, 36 + i * 30, 172, String(i))))
      .concat([E('com', 530, 172, 'COM', 'red')]),
    draw(c) {
      const s = c.st, p = c.props;
      let LS = {off: ['#6b7280', '대기 (전원/시뮬레이션 꺼짐)'], wait: ['#d97706', '연결 중…'], nobridge: ['#dc2626', '브리지 프로그램이 실행되지 않음'],
        err: ['#dc2626', 'PLC 통신 오류'], ok: ['#16a34a', '연결됨  ' + (s.info ? mk.where(s.info) : '')]}[s.link] || ['#6b7280', ''];
      if (s.src === 'ladder') LS = ['#2563eb', '브리지 없음 → 내장 래더 운전 중'];
      else if (s.src === 'hold') LS = ['#d97706', '브리지 없음 → 마지막 출력 유지'];
      const ladderBtn = p.offline === 'ladder' ? `<g data-ctl="plcEdit"><rect x="84" y="50" width="96" height="20" rx="5" fill="#2563eb"/>${T(132, 64, '내장 래더 편집', 'swTxt')}</g>` : '';
      const leds = (arr, y, col) => arr.map((v, i) => `<circle cx="${36 + i * 30}" cy="${y}" r="4" class="led ${v && s.pw ? col : ''}"/>`).join('');
      return `<rect class="body bodyE" width="560" height="205" rx="8"/>${T(84, 22, esc(p.name), 'ttlL big')}${T(84, 40, mk.sub, 'ttlL')}
      <rect x="300" y="10" width="250" height="22" rx="11" fill="${LS[0]}"/>${T(425, 25, esc(LS[1]), 'swTxt')}
      ${s.link === 'err' ? T(425, 46, esc(s.err.slice(0, 40)), 'warnT') : ''}${ladderBtn}
      ${T(300, 70, `IN0~15 → PLC ${esc(mk.range(p.inDev, s.info))}`, 'ttlL')}${T(300, 86, `OUT0~15 ← PLC ${esc(mk.range(p.outDev, s.info))}`, 'ttlL')}
      ${T(12, 116, 'IN', 'tiny')}${T(12, 176, 'OUT', 'tiny')}${leds(s.x, 92, 'onG')}${leds(s.y, 152, 'onR')}`;
    }
  };
}
const isExtPlc = c => c.type === 'mplc' || c.type === 'splc' || c.type === 'oplc';
const lcd = (x, y, w, s) => `<rect x="${x}" y="${y}" width="${w}" height="22" rx="3" class="lcd"/>${T(x + w / 2, y + 16, s, 'lcdT')}`;
const mini = (ctl, x, y, s) => `<g data-ctl="${ctl}"><circle cx="${x}" cy="${y}" r="9" class="mini"/>${T(x, y + 4.5, s, 'miniT')}</g>`;

const DEFS = {
  /* ---------- 공압 ---------- */
  service: {
    label: '서비스 유닛', desc: '압축공기 공급원', grp: 'air', w: 110, h: 166, hgt: 18,
    init: () => ({on: true}),
    ports: [P('out', 'air', 55, 146, {label: 'OUT', lx: 26, ly: 4})],
    draw(c) {
      const on = c.props.on && running, p = on ? 0.5 : 0, ang = -120 + p * 240;
      return `<rect class="body bodyA" width="110" height="166" rx="8"/>${T(55, 17, '서비스 유닛', 'ttl')}
      <rect x="12" y="28" width="30" height="10" rx="2" class="metal"/><path d="M15 38 h24 v38 q0 14 -12 14 q-12 0 -12 -14z" class="bowl"/>
      <circle cx="76" cy="58" r="22" class="gauge"/>
      ${[-120, -60, 0, 60, 120].map(a => `<line x1="76" y1="39" x2="76" y2="43" class="tick" transform="rotate(${a} 76 58)"/>`).join('')}
      <line x1="76" y1="58" x2="76" y2="41" class="needle" transform="rotate(${ang} 76 58)"/><circle cx="76" cy="58" r="2.5" class="hub"/>
      ${T(76, 96, p.toFixed(1) + ' MPa', 'small')}
      <g data-ctl="svc"><rect x="10" y="104" width="90" height="22" rx="11" class="${c.props.on ? 'swOn' : 'swOff'}"/>${T(55, 119, c.props.on ? '공기 공급 ON' : '공기 공급 OFF', 'swTxt')}</g>`;
    }
  },
  dist: {
    label: '공기 분배기', desc: '공기를 여러 갈래로 분배', grp: 'air', w: 240, h: 66,
    init: () => ({}),
    ports: [0, 1, 2, 3, 4, 5, 6, 7].map(i => P('p' + i, 'air', Math.round(24 + i * 27.4), 41)),
    draw: () => `<rect class="body bodyA" width="240" height="66" rx="8"/>${T(120, 16, '공기 분배기', 'ttl')}<rect x="8" y="27" width="224" height="28" rx="5" class="metal"/>`
  },
  cyl: {
    label: '복동 실린더', desc: 'A: 전진측, B: 후진측', grp: 'air', w: 210, h: 84, hgt: 8, named: 'cyl',
    init: () => ({}), st: () => ({pos: 0}),
    ports: [P('A', 'air', 40, 70, {label: 'A', lx: -16, ly: 4}), P('B', 'air', 170, 70, {label: 'B', lx: 16, ly: 4})],
    draw(c) {
      const n = esc(c.props.name);
      return `<rect class="body bodyA" width="210" height="84" rx="6"/>${T(8, 14, '복동 실린더 ' + n, 'ttlL')}${T(105, 80, '로드 옆에 센서를 놓으면 위치 감지', 'tiny')}`;
    }
  },
  v52s: {
    label: '편측 SOL 밸브', desc: '5포트 2위치, 스프링 복귀', grp: 'air', w: 200, h: 140,
    init: () => ({}), st: () => ({pos: 'b'}),
    ports: [P('A', 'air', 82, 20, {label: 'A', lx: -15, ly: 4}), P('B', 'air', 108, 20, {label: 'B', lx: 15, ly: 4}),
      P('P', 'air', 95, 122, {label: 'P', lx: -15, ly: 4}), E('ya', 18, 122, '', 'red'), E('yb', 42, 122, '', 'blk')],
    draw: c => drawValve(c, false)
  },
  v52d: {
    label: '양측 SOL 밸브', desc: '5포트 2위치, 메모리형', grp: 'air', w: 200, h: 140,
    init: () => ({}), st: () => ({pos: 'b'}),
    ports: [P('A', 'air', 82, 20, {label: 'A', lx: -15, ly: 4}), P('B', 'air', 108, 20, {label: 'B', lx: 15, ly: 4}),
      P('P', 'air', 95, 122, {label: 'P', lx: -15, ly: 4}),
      E('y1a', 18, 122, '', 'red'), E('y1b', 42, 122, '', 'blk'), E('y2a', 158, 122, '', 'red'), E('y2b', 182, 122, '', 'blk')],
    draw: c => drawValve(c, true)
  },
  speed: {
    label: '스피드 컨트롤러', desc: '유량 조절로 속도 제어', grp: 'air', w: 110, h: 84,
    init: () => ({pct: 50}),
    ports: [P('in', 'air', 14, 52), P('out', 'air', 96, 52)],
    draw(c) {
      return `<rect class="body bodyA" width="110" height="84" rx="8"/>${T(55, 16, '스피드 컨트롤러', 'ttl')}
      <path d="M22 52 H40 M70 52 H88" class="ln"/><path d="M40 44 q15 8 30 0 M40 60 q15 -8 30 0" class="ln"/>
      <path d="M44 66 L66 38" class="ln" marker-end="url(#arr)"/>${mini('spdDown', 16, 30, '−')}${mini('spdUp', 94, 30, '+')}
      ${T(55, 79, '개도 ' + c.props.pct + '%', 'small')}`;
    }
  },
  /* ---------- 전기 ---------- */
  power: {
    label: 'DC 24V 전원', desc: '조작 회로용 전원', grp: 'elec', w: 140, h: 166, dark: true,
    init: () => ({on: true}),
    ports: [0, 1, 2, 3].map(i => E('p' + i, 32, 80 + i * 24, '', 'red')).concat([0, 1, 2, 3].map(i => E('n' + i, 108, 80 + i * 24, '', 'blk'))),
    draw(c) {
      const on = c.props.on;
      return `<rect class="body bodyE" width="140" height="166" rx="8"/>${T(70, 17, 'DC 24V 전원', 'ttl')}
      <g data-ctl="pwr"><rect x="38" y="25" width="64" height="22" rx="11" class="${on ? 'swOn' : 'swOff'}"/>${T(70, 40, on ? 'ON' : 'OFF', 'swTxt')}</g>
      <circle cx="120" cy="36" r="5" class="led ${on && running ? 'onR' : ''}"/>${T(32, 64, '+24V', 'lbl red')}${T(108, 64, '0V', 'lbl')}`;
    }
  },
  pb: {
    label: '푸시버튼 모듈', desc: 'PB1·PB2·PB3 (a·b 접점)', grp: 'elec', w: 260, h: 168, dark: true,
    init: () => ({}), st: () => ({p1: false, p2: false, p3: false}),
    ports: [[1, 50], [2, 130], [3, 210]].flatMap(([n, cx]) => [
      E(`b${n}no1`, cx - 16, 110), E(`b${n}no2`, cx + 16, 110), E(`b${n}nc1`, cx - 16, 146), E(`b${n}nc2`, cx + 16, 146)]),
    draw() {
      const b = (n, cx) => `<circle cx="${cx}" cy="44" r="23" class="bezel"/>${T(cx, 80, 'PB' + n, 'lbl')}${T(cx, 96, 'a접점 (NO)', 'tiny')}${T(cx, 132, 'b접점 (NC)', 'tiny')}`;
      return `<rect class="body bodyE" width="260" height="168" rx="8"/>${b(1, 50)}${b(2, 130)}${b(3, 210)}`;
    }
  },
  tog: {
    label: '유지형 스위치', desc: '토글 (ON/OFF 유지)', grp: 'elec', w: 110, h: 172, dark: true,
    init: () => ({on: false}),
    ports: [E('com', 55, 102, 'COM', 'yel', {ly: 20}), E('no', 28, 148, 'NO'), E('nc', 82, 148, 'NC')],
    draw(c) {
      const on = c.props.on;
      return `<rect class="body bodyE" width="110" height="172" rx="8"/>${T(55, 15, '유지형 스위치', 'tiny')}
      <g data-ctl="tog"><circle cx="55" cy="48" r="22" class="bezel"/></g>
      ${T(55, 84, on ? 'ON' : 'OFF', 'lbl')}<line x1="55" y1="102" x2="${on ? 28 : 82}" y2="148" class="blade"/>`;
    }
  },
  relay: {
    label: '릴레이 (4c)', desc: '코일 A1·A2, 4c 접점', grp: 'elec', w: 210, h: 170, dark: true, named: 'K',
    init: () => ({}), st: () => ({on: false}),
    ports: [E('a1', 78, 44, 'A1'), E('a2', 132, 44, 'A2')].concat([1, 2, 3, 4].flatMap(i => {
      const x = 8 + i * 42;
      return [E('nc' + i, x, 86), E('c' + i, x, 116), E('no' + i, x, 146)];
    })),
    draw(c) {
      const on = c.st.on;
      return `<rect class="body bodyE" width="210" height="170" rx="8"/>${T(12, 23, esc(c.props.name), 'ttlL big')}${T(105, 20, '릴레이 (4c)', 'tiny')}
      <circle cx="192" cy="17" r="5" class="led ${on ? 'onG' : ''}"/><rect x="92" y="37" width="26" height="14" class="coil ${on ? 'on' : ''}"/>
      ${T(22, 90, 'NC', 'tiny')}${T(22, 120, 'COM', 'tiny')}${T(22, 150, 'NO', 'tiny')}
      ${[1, 2, 3, 4].map(i => { const x = 8 + i * 42; return T(x, 72, i, 'tiny') + `<line x1="${x}" y1="116" x2="${x}" y2="${on ? 146 : 86}" class="blade"/>`; }).join('')}`;
    }
  },
  timer: {
    label: '타이머', desc: 'ON 딜레이 타이머', grp: 'elec', w: 170, h: 172, dark: true, named: 'T',
    init: () => ({sec: 3}), st: () => ({on: false, t: 0, done: false}),
    ports: [E('a1', 58, 44, 'A1'), E('a2', 112, 44, 'A2'), E('com', 85, 116, 'COM', 'yel', {ly: -12}), E('nc', 45, 148, 'NC'), E('no', 125, 148, 'NO')],
    draw(c) {
      const s = c.st;
      return `<rect class="body bodyE" width="170" height="172" rx="8"/>${T(12, 23, esc(c.props.name), 'ttlL big')}${T(85, 22, 'ON 딜레이', 'tiny')}
      <circle cx="152" cy="17" r="5" class="led ${s.done ? 'onG' : ''}"/><rect x="72" y="37" width="26" height="14" class="coil ${s.on ? 'on' : ''}"/>
      ${lcd(42, 70, 86, (s.t || 0).toFixed(1) + ' / ' + c.props.sec + ' s')}${mini('tmDown', 24, 81, '−')}${mini('tmUp', 146, 81, '+')}
      <line x1="85" y1="116" x2="${s.done ? 125 : 45}" y2="148" class="blade"/>`;
    }
  },
  counter: {
    label: '카운터', desc: '프리셋 카운터', grp: 'elec', w: 190, h: 174, dark: true, named: 'C',
    init: () => ({preset: 3}), st: () => ({n: 0, done: false, prev: false}),
    ports: [E('ca', 25, 44), E('cb', 60, 44), E('ra', 130, 44), E('rb', 165, 44), E('com', 95, 120, 'COM', 'yel', {ly: -12}), E('nc', 55, 150, 'NC'), E('no', 135, 150, 'NO')],
    draw(c) {
      const s = c.st;
      return `<rect class="body bodyE" width="190" height="174" rx="8"/>${T(12, 23, esc(c.props.name), 'ttlL big')}${T(95, 22, '프리셋 카운터', 'tiny')}
      <circle cx="172" cy="17" r="5" class="led ${s.done ? 'onG' : ''}"/>${T(42, 66, 'CNT (계수)', 'tiny')}${T(148, 66, 'RST (리셋)', 'tiny')}
      ${lcd(52, 76, 86, (s.n || 0) + ' / ' + c.props.preset)}${mini('cnDown', 34, 87, '−')}${mini('cnUp', 156, 87, '+')}
      <line x1="95" y1="120" x2="${s.done ? 135 : 55}" y2="150" class="blade"/>`;
    }
  },
  lamp: {
    label: '램프 · 부저', desc: '표시등과 경보 부저', grp: 'elec', w: 170, h: 134, dark: true,
    init: () => ({color: 'red'}), st: () => ({lamp: false, bz: false}),
    ports: [E('l1', 28, 112), E('l2', 68, 112), E('z1', 102, 112), E('z2', 142, 112)],
    draw: () => `<rect class="body bodyE" width="170" height="134" rx="8"/><circle cx="48" cy="48" r="25" class="bezel"/>
      <rect x="104" y="28" width="36" height="40" rx="6" class="bz"/>${T(48, 92, 'LAMP', 'tiny')}${T(122, 92, 'BUZZER', 'tiny')}`
  },
  plc: {
    label: 'PLC (래더)', desc: 'X0~7 입력 · Y0~7 출력', grp: 'elec', w: 300, h: 196, dark: true, named: 'PLC',
    init: () => ({run: true, ai: '', ao: '', bc: '', wh: '', prog: [{cols: [[{t: 'NO', d: 'X0'}]], coil: {op: 'OUT', d: 'Y0', k: 10}}]}),
    st: () => ({pw: false, run: false, x: Array(8).fill(false), y: Array(8).fill(false), m: Array(64).fill(false), tm: {}, cn: {}, d: Array(128).fill(0), mon: null}),
    ports: [E('pv', 22, 46, '+24V', 'red'), E('pg', 52, 46, '0V', 'blk')]
      .concat([0, 1, 2, 3, 4, 5, 6, 7].map(i => E('x' + i, 22 + i * 30, 102, 'X' + i)))
      .concat([0, 1, 2, 3, 4, 5, 6, 7].map(i => E('y' + i, 22 + i * 30, 162, 'Y' + i)))
      .concat([E('com', 272, 162, 'COM', 'red')]),
    draw(c) {
      const s = c.st, run = c.props.run;
      const leds = (arr, y, col) => arr.map((v, i) => `<circle cx="${22 + i * 30}" cy="${y}" r="4" class="led ${v && s.pw ? col : ''}"/>`).join('');
      return `<rect class="body bodyE" width="300" height="196" rx="8"/>${T(12, 22, esc(c.props.name), 'ttlL big')}${T(104, 22, '래더 PLC', 'tiny')}
      <circle cx="130" cy="41" r="5" class="led ${s.run ? 'onG' : s.pw ? 'onR' : ''}"/>
      <g data-ctl="plcRun"><rect x="146" y="30" width="62" height="22" rx="11" class="${run ? 'swOn' : 'swOff'}"/>${T(177, 45, run ? 'RUN' : 'STOP', 'swTxt')}</g>
      <g data-ctl="plcEdit"><rect x="214" y="30" width="78" height="22" rx="5" fill="#2563eb"/>${T(253, 45, '래더 편집', 'swTxt')}</g>
      ${T(272, 86, '입력', 'tiny')}${T(272, 146, '출력', 'tiny')}${leds(s.x, 82, 'onG')}${leds(s.y, 142, 'onR')}`;
    }
  },
  conv: {
    label: '컨베이어 분류 스테이션', desc: '모터·푸셔·센서 3개 (PLC 실습)', grp: 'motor', w: 520, h: 214, hgt: 16, named: 'CV',
    init: () => ({feed: 'auto', gap: 2.4}),
    st: () => ({parts: [], pp: 0, seq: 0, feedT: 99, feedPrev: false, mot: false, push: false, s1: false, s2: false, s3: false, good: 0, ngPass: 0, rej: 0, rejWrong: 0, total: 0}),
    ports: [E('ma', 22, 192, 'M+', 'red'), E('mb', 60, 192, 'M−', 'blk'), E('pa', 104, 192, '푸셔+', 'red'), E('pb', 142, 192, '푸셔−', 'blk'),
      E('fa', 186, 192, '공급+', 'red'), E('fb', 224, 192, '공급−', 'blk'),
      E('s1a', 268, 192, 'S1'), E('s1b', 306, 192, 'S1'), E('s2a', 350, 192, 'S2'), E('s2b', 388, 192, 'S2'), E('s3a', 432, 192, 'S3'), E('s3b', 470, 192, 'S3')],
    draw(c) {
      const s = c.st, X = u => 40 + u * 4.2, PX = X(CONV_PUSH);
      const beam = (u, on, lbl, y0 = 52, y1 = 118) => `<path d="M${X(u)} ${y0}V${y1}" stroke="${on ? '#22c55e' : '#94a3b8'}" stroke-width="${on ? 3 : 1.2}" stroke-dasharray="${on ? '' : '4 3'}"/>
        <rect x="${X(u) - 7}" y="${y1}" width="14" height="10" rx="2" fill="${on ? '#16a34a' : '#475569'}"/>${T(X(u), y1 + 22, lbl, 'tiny')}`;
      const parts = s.parts.map(q => `<g transform="translate(${X(q.u)} ${85 + (q.dy || 0)})"><rect x="-13" y="-13" width="26" height="26" rx="4" fill="${q.k === 'B' ? '#f59e0b' : '#3b82f6'}" stroke="#1f2937" stroke-width="1.5"/>${T(0, 4, q.k, 'swTxt')}</g>`).join('');
      const ext = s.pp * 44;
      return `<rect class="body bodyA" width="520" height="214" rx="8"/>${T(12, 20, esc(c.props.name) + ' 컨베이어 분류', 'ttlL')}
        ${T(PX + 64, 40, 'S2 위치 · S3 불량', 'tiny')}${T(330, 20, `통과 ${s.good}  불량배출 ${s.rej}  오배출 ${s.rejWrong}  불량유출 ${s.ngPass}`, 'small')}
        <rect x="26" y="62" width="452" height="46" rx="23" fill="#334155"/><rect x="34" y="68" width="436" height="34" rx="17" fill="#1f2937"/>
        ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<path d="M${42 + i * 42 + ((s.belt || 0) % 42)} 70v30" stroke="#475569" stroke-width="2"/>`).join('')}
        <circle cx="48" cy="85" r="9" fill="${s.mot ? '#22c55e' : '#64748b'}"/>${T(48, 58, 'M', 'tiny')}
        <rect x="${PX - 16}" y="30" width="32" height="${12 + ext}" fill="#cbd5e1" stroke="#475569"/><rect x="${PX - 20}" y="${36 + ext}" width="40" height="8" fill="${s.push ? '#facc15' : '#94a3b8'}" stroke="#475569"/>
        ${T(PX - 40, 40, '푸셔', 'tiny')}
        <rect x="${PX - 26}" y="134" width="52" height="26" rx="3" fill="#fee2e2" stroke="#dc2626"/>${T(PX, 151, '불량함', 'tiny')}
        <rect x="478" y="70" width="34" height="56" rx="3" fill="#dcfce7" stroke="#16a34a"/>${T(495, 140, '양품함', 'tiny')}
        ${beam(CONV_S1, s.s1, 'S1 입구')}${beam(CONV_PUSH - 7, s.s2, 'S2', 52, 118)}${beam(CONV_PUSH + 7, s.s3, 'S3', 52, 118)}
        ${parts}${T(36, 178, '모터', 'tiny')}${T(124, 178, '푸셔 SOL', 'tiny')}${T(205, 178, esc(c.props.feed === 'auto' ? '공급(자동)' : '공급 입력'), 'tiny')}${T(370, 178, '센서 출력 (무전압 a접점)', 'tiny')}`;
    }
  },
  tank: {
    label: '수위 탱크 (아날로그)', desc: '펌프·배수 밸브·L/H 수위 스위치·수위 센서', grp: 'sens', w: 300, h: 270, hgt: 16, named: 'TK',
    init: () => ({use: 3, lv0: 30}),
    st: () => ({lv: 30, flow: 0, drain: false, L: false, H: false, over: false}),
    ports: [E('pa', 22, 248, '펌프+', 'red'), E('pb', 62, 248, '펌프−', 'blk'), E('va', 106, 248, '배수+', 'red'), E('vb', 146, 248, '배수−', 'blk'),
      E('la', 190, 248, 'L'), E('lb', 222, 248, 'L'), E('ha', 254, 248, 'H'), E('hb', 286, 248, 'H')],
    draw(c) {
      const s = c.st, top = 50, hgt = 150, y = top + hgt * (1 - s.lv / 100), lvl = (p, on, n) => `<path d="M60 ${top + hgt * (1 - p / 100)}h-18" stroke="${on ? '#16a34a' : '#64748b'}" stroke-width="3"/>
        <circle cx="38" cy="${top + hgt * (1 - p / 100)}" r="6" fill="${on ? '#22c55e' : '#94a3b8'}"/>${T(22, top + hgt * (1 - p / 100) + 4, n, 'tiny')}`;
      return `<rect class="body bodyA" width="300" height="270" rx="8"/>${T(12, 20, esc(c.props.name) + ' 수위 탱크', 'ttlL')}
        <rect x="60" y="${top}" width="120" height="${hgt}" fill="#f8fafc" stroke="#334155" stroke-width="2"/>
        <rect x="61" y="${y}" width="118" height="${top + hgt - y}" fill="${s.over ? '#ef4444' : '#38bdf8'}" opacity=".8"/>
        ${T(120, top + hgt / 2 + 6, s.lv.toFixed(0) + '%', 'ttl')}
        ${lvl(80, s.H, 'H')}${lvl(20, s.L, 'L')}
        <path d="M180 ${top + 10}h40" stroke="#334155" stroke-width="4"/><circle cx="232" cy="${top + 10}" r="12" fill="${s.flow > 0 ? '#22c55e' : '#64748b'}"/>${T(232, top + 34, '펌프 ' + Math.round(s.flow * 100) + '%', 'tiny')}
        <path d="M180 ${top + hgt - 10}h40" stroke="#334155" stroke-width="4"/><path d="M220 ${top + hgt - 20}l16 20v-20l-16 20z" fill="${s.drain ? '#f59e0b' : '#94a3b8'}"/>${T(236, top + hgt + 12, '배수', 'tiny')}
        ${T(250, top + 80, 'AI ' + Math.round(s.lv * 40), 'tiny')}${T(250, top + 96, '사용 ' + c.props.use + '%/s', 'tiny')}
        ${T(150, 228, 'L ≤ 20%  H ≥ 80%  (무전압 a접점)', 'tiny')}`;
    }
  },
  wh: {
    label: '자동 창고 (AS/RS)', desc: '스태커 크레인·3×3 랙·입출고대 (PLC 실습)', grp: 'motor', w: 430, h: 300, hgt: 18, named: 'WH',
    init: () => ({gap: 8}),
    st: () => ({cx: 0, cy: 0, tgt: 0, moving: false, fk: 0, act: '', carry: false, cells: Array(9).fill(false), inPart: false, inT: 0, outT: 0,
      stored: 0, shipped: 0, fault: 0, goPrev: false, fkPrev: false, rdy: true, msg: ''}),
    ports: [E('go', 22, 278, '이동+', 'red'), E('fk', 66, 278, '포크+', 'red'), E('com', 110, 278, 'COM−', 'blk'),
      E('ina', 160, 278, '입고'), E('inb', 196, 278, '입고'), E('rda', 246, 278, '준비'), E('rdb', 282, 278, '준비'), E('lda', 332, 278, '적재'), E('ldb', 368, 278, '적재')],
    draw(c) {
      const s = c.st, CX = col => 70 + col * 86, CY = row => 214 - row * 58;
      const box = (x, y, fill, txt = '') => `<rect x="${x - 15}" y="${y - 30}" width="30" height="24" rx="3" fill="${fill}" stroke="#78350f" stroke-width="1.5"/>${txt}`;
      let rack = '';
      for (let n = 1; n <= 9; n++) {
        const col = (n - 1) % 3 + 1, row = Math.floor((n - 1) / 3), x = CX(col), y = CY(row);
        rack += `<rect x="${x - 36}" y="${y - 44}" width="72" height="44" fill="#f8fafc" stroke="#94a3b8"/>${T(x + 26, y - 34, n, 'tiny')}${s.cells[n - 1] ? box(x, y, '#d97706') : ''}`;
      }
      const kx = CX(s.cx), ky = CY(s.cy), fork = s.fk > 0 ? 14 : 0;
      return `<rect class="body bodyA" width="430" height="300" rx="8"/>${T(12, 20, esc(c.props.name) + ' 자동 창고', 'ttlL')}
        ${T(260, 20, `입고 ${s.stored}  출고 ${s.shipped}  재고 ${s.cells.filter(Boolean).length}/9  오류 ${s.fault}`, 'small')}
        ${rack}<path d="M${CX(0) - 40} 222H${CX(3) + 40}" stroke="#334155" stroke-width="4"/>
        <rect x="${CX(0) - 36}" y="${CY(0) - 4}" width="72" height="8" fill="#16a34a"/>${T(CX(0), CY(0) + 22, '입·출고대', 'tiny')}
        ${s.inPart ? box(CX(0) - 18, CY(0) - 2, '#d97706') : ''}${s.outT > 0 ? box(CX(0) + 18, CY(0) - 2, '#a3e635') : ''}
        <path d="M${kx} 40V222" stroke="#64748b" stroke-width="3"/>
        <rect x="${kx - 24}" y="${ky - 12}" width="48" height="10" rx="2" fill="${s.moving ? '#f59e0b' : s.rdy ? '#22c55e' : '#3b82f6'}" stroke="#1e293b"/>
        <rect x="${kx - 20 + fork}" y="${ky - 14}" width="40" height="3" fill="#1e293b"/>${s.carry ? box(kx + fork, ky - 8, '#d97706') : ''}
        ${T(215, 254, esc(s.msg || (s.moving ? `이동 중 → ${s.tgt ? s.tgt + '번 칸' : '입출고대'}` : s.fk > 0 ? '포크 동작 중' : '준비')), 'tiny')}`;
    }
  },
  mplc: extPlcDef('mitsubishi'),
  splc: extPlcDef('siemens'),
  oplc: extPlcDef('omron'),
  /* ---------- 모터 · 동력 ---------- */
  ac3: {
    label: '3상 전원 (MCCB)', desc: 'AC 220V R·S·T 동력 전원', grp: 'motor', w: 180, h: 150, dark: true,
    init: () => ({on: true}),
    ports: [['r', 35, 'brn'], ['s', 90, 'blk'], ['t', 145, 'gry']].flatMap(([k, x, col]) => [E(k + '1', x, 104, '', col), E(k + '2', x, 132, '', col)]),
    draw(c) {
      const on = c.props.on;
      return `<rect class="body bodyE" width="180" height="150" rx="8"/>${T(12, 20, '3상 AC 220V', 'ttlL')}<circle cx="164" cy="16" r="5" class="led ${on && running ? 'onR' : ''}"/>
      <g data-ctl="mccb"><rect x="58" y="28" width="64" height="32" rx="4" fill="#0b0f14" stroke="#64748b"/><rect x="${on ? 62 : 94}" y="32" width="24" height="24" rx="3" fill="${on ? '#16a34a' : '#9ca3af'}"/></g>
      ${T(90, 74, on ? 'MCCB ON' : 'MCCB OFF (차단)', 'tiny')}${T(35, 90, 'R', 'lbl')}${T(90, 90, 'S', 'lbl')}${T(145, 90, 'T', 'lbl')}`;
    }
  },
  mc: {
    label: '전자접촉기 (MC)', desc: '주접점 3개 + 보조 2a2b', grp: 'motor', w: 220, h: 196, dark: true, named: 'MC',
    init: () => ({}), st: () => ({on: false}),
    ports: [E('l1', 30, 50, 'L1', 'yel', {ly: -13}), E('l2', 65, 50, 'L2', 'yel', {ly: -13}), E('l3', 100, 50, 'L3', 'yel', {ly: -13}),
      E('t1', 30, 166, 'T1'), E('t2', 65, 166, 'T2'), E('t3', 100, 166, 'T3'),
      E('a1', 150, 50, 'A1', 'yel', {ly: -12}), E('a2', 196, 50, 'A2', 'yel', {ly: -12}),
      E('n13', 150, 92, '13', 'yel', {lx: -15, ly: 4}), E('n14', 150, 120, '14', 'yel', {lx: -15, ly: 4}),
      E('n43', 196, 92, '43', 'yel', {lx: -15, ly: 4}), E('n44', 196, 120, '44', 'yel', {lx: -15, ly: 4}),
      E('b21', 150, 148, '21', 'yel', {lx: -15, ly: 4}), E('b22', 150, 176, '22', 'yel', {lx: -15, ly: 4}),
      E('b31', 196, 148, '31', 'yel', {lx: -15, ly: 4}), E('b32', 196, 176, '32', 'yel', {lx: -15, ly: 4})],
    draw(c) {
      const on = c.st.on;
      const main = [30, 65, 100].map(x => `<line x1="${x}" y1="58" x2="${x}" y2="92" class="mline"/><line x1="${x}" y1="126" x2="${x}" y2="158" class="mline"/>
        <line x1="${x}" y1="126" x2="${on ? x : x - 14}" y2="${on ? 92 : 96}" class="blade"/>`).join('');
      const aux = (x, y1, y2, closed) => closed ? `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" class="blade"/>` : '';
      return `<rect class="body bodyE" width="220" height="196" rx="8"/>${T(12, 22, esc(c.props.name), 'ttlL big')}<circle cx="205" cy="16" r="5" class="led ${on ? 'onG' : ''}"/>
      <rect x="160" y="43" width="26" height="14" class="coil ${on ? 'on' : ''}"/>${main}<line x1="14" y1="110" x2="116" y2="110" class="mech"/>
      ${T(173, 82, '보조 a', 'tiny')}${T(173, 140, '보조 b', 'tiny')}
      ${aux(150, 92, 120, on)}${aux(196, 92, 120, on)}${aux(150, 148, 176, !on)}${aux(196, 148, 176, !on)}`;
    }
  },
  thr: {
    label: '열동계전기 (THR)', desc: '과부하 보호, 95-96 b · 97-98 a', grp: 'motor', w: 200, h: 166, dark: true, named: 'THR',
    init: () => ({}), st: () => ({trip: false}),
    ports: [E('l1', 30, 50, 'L1', 'yel', {ly: -13}), E('l2', 65, 50, 'L2', 'yel', {ly: -13}), E('l3', 100, 50, 'L3', 'yel', {ly: -13}),
      E('t1', 30, 138, 'T1'), E('t2', 65, 138, 'T2'), E('t3', 100, 138, 'T3'),
      E('c95', 150, 50, '95', 'yel', {lx: -15, ly: 4}), E('c96', 150, 88, '96', 'yel', {lx: -15, ly: 4}),
      E('c97', 186, 50, '97', 'yel', {lx: -15, ly: 4}), E('c98', 186, 88, '98', 'yel', {lx: -15, ly: 4})],
    draw(c) {
      const tr = c.st.trip;
      const heat = [30, 65, 100].map(x => `<path d="M${x} 58 V74 l6 5 l-12 10 l12 10 l-12 10 l6 5 V130" class="heat"/>`).join('');
      return `<rect class="body bodyE" width="200" height="166" rx="8"/>${T(12, 22, esc(c.props.name), 'ttlL big')}<circle cx="186" cy="16" r="5" class="led ${tr ? 'onR' : ''}"/>
      ${tr ? T(120, 22, '트립!', 'warnT') : ''}${heat}
      ${tr ? `<line x1="186" y1="50" x2="186" y2="88" class="blade"/>` : `<line x1="150" y1="50" x2="150" y2="88" class="blade"/>`}
      <g data-ctl="thrTrip"><rect x="132" y="108" width="62" height="20" rx="4" fill="#dc2626"/>${T(163, 122, 'TRIP 시험', 'swTxt')}</g>
      <g data-ctl="thrReset"><rect x="132" y="134" width="62" height="20" rx="4" fill="#2563eb"/>${T(163, 148, 'RESET', 'swTxt')}</g>`;
    }
  },
  im3: {
    label: '3상 유도전동기', desc: 'U·V·W 결선, 정역 운전', grp: 'motor', w: 200, h: 150, hgt: 8, named: 'M',
    init: () => ({}), st: () => ({spd: 0, ang: 0, mode: '정지', warn: ''}),
    ports: [E('u', 30, 128, 'U', 'brn', {ly: -13}), E('v', 65, 128, 'V', 'blk', {ly: -13}), E('w', 100, 128, 'W', 'gry', {ly: -13})],
    draw(c) {
      const s = c.st;
      return `<rect class="body bodyA" width="200" height="150" rx="6"/>${T(8, 14, '3상 유도전동기 ' + esc(c.props.name), 'ttlL')}
      ${lcd(126, 104, 68, Math.round(Math.abs(s.spd) / 10) * 10 + ' rpm')}${T(160, 144, esc(s.mode), s.warn ? 'warnT' : 'tiny')}`;
    }
  },
  im6: {
    label: '3상 전동기 (Y-Δ)', desc: '6단자 U1·V1·W1·U2·V2·W2', grp: 'motor', w: 240, h: 170, hgt: 8, named: 'M',
    init: () => ({}), st: () => ({spd: 0, ang: 0, mode: '정지', warn: ''}),
    ports: [['u', 30, 'brn'], ['v', 70, 'blk'], ['w', 110, 'gry']].flatMap(([k, x, col]) => [
      E(k + '1', x, 120, k.toUpperCase() + '1', col, {lx: -18, ly: 4}), E(k + '2', x, 152, k.toUpperCase() + '2', col, {lx: -18, ly: 4})]),
    draw(c) {
      const s = c.st;
      return `<rect class="body bodyA" width="240" height="170" rx="6"/>${T(8, 14, 'Y-Δ 전동기 ' + esc(c.props.name), 'ttlL')}
      ${lcd(146, 110, 86, Math.round(Math.abs(s.spd) / 10) * 10 + ' rpm')}${T(189, 152, esc(s.mode), s.warn ? 'warnT' : 'small')}`;
    }
  },
  dcm: {
    label: 'DC 모터', desc: '24V, 극성에 따라 정·역회전', grp: 'motor', w: 170, h: 120, hgt: 8, named: 'DM',
    init: () => ({}), st: () => ({spd: 0, ang: 0, mode: '정지'}),
    ports: [E('mp', 30, 100, 'M+', 'red', {ly: -13}), E('mn', 70, 100, 'M−', 'blk', {ly: -13})],
    draw(c) {
      const s = c.st;
      return `<rect class="body bodyA" width="170" height="120" rx="6"/>${T(8, 14, 'DC 모터 ' + esc(c.props.name), 'ttlL')}
      ${lcd(96, 84, 68, Math.round(Math.abs(s.spd) / 10) * 10 + ' rpm')}${T(130, 116, esc(s.mode), 'tiny')}`;
    }
  },
  axis: {
    label: '서보 리니어 축', desc: '원점복귀 · 포인트 위치결정', grp: 'motor', w: 480, h: 140, hgt: 8, named: 'AX',
    init: () => ({p1: 100, p2: 250, p3: 180, spd: 150}),
    st: () => ({pw: false, pos: 120, homed: false, inp: false, mode: 'idle', tgt: 0, vel: 0, ang: 0, prev: {}}),
    ports: [E('pv', 24, 120, '+24V', 'red', {ly: -13}), E('pg', 56, 120, '0V', 'blk', {ly: -13}),
      E('jp', 100, 120, 'JOG+', 'yel', {ly: -13}), E('jn', 140, 120, 'JOG−', 'yel', {ly: -13}), E('hm', 180, 120, 'HOME', 'yel', {ly: -13}),
      E('p1', 220, 120, 'P1', 'yel', {ly: -13}), E('p2', 260, 120, 'P2', 'yel', {ly: -13}), E('p3', 300, 120, 'P3', 'yel', {ly: -13}),
      E('oz', 350, 120, 'ZRD', 'blu', {ly: -13}), E('oi', 390, 120, 'INP', 'blu', {ly: -13})],
    draw(c) {
      const s = c.st;
      const md = {idle: s.inp ? '위치결정 완료' : '대기', home: '원점복귀 중', move: '이동 중'}[s.mode] || '대기';
      return `<rect class="body bodyA" width="480" height="140" rx="6"/>${T(8, 14, '서보 리니어 축 ' + esc(c.props.name) + (s.pw ? '' : '  (전원 없음)'), 'ttlL')}
      ${lcd(412, 96, 62, s.pos.toFixed(0) + ' mm')}${T(443, 134, md, 'tiny')}
      <circle cx="350" cy="96" r="4" class="led ${s.homed && s.pw ? 'onG' : ''}"/><circle cx="390" cy="96" r="4" class="led ${s.inp && s.pw ? 'onG' : ''}"/>
      ${T(200, 92, '입력 (+24V 인가 시 ON)', 'tiny')}${T(370, 86, '출력', 'tiny')}`;
    }
  },
  /* ---------- 센서 ---------- */
  ls: {
    label: '리미트 스위치', desc: '로드 옆에 놓으면 위치 감지', grp: 'sens', w: 130, h: 126, det: [60, 26],
    init: () => ({target: '', end: '0'}), st: () => ({act: false, man: false, lbl: ''}),
    ports: [E('com', 25, 102, 'COM'), E('no', 65, 102, 'NO'), E('nc', 105, 102, 'NC')],
    draw(c) {
      const a = c.st.act;
      return `<rect class="body bodyA" width="130" height="126" rx="8"/>${T(8, 17, 'LS ' + c.st.lbl, 'ttlL')}<circle cx="118" cy="13" r="5" class="led ${a ? 'onR' : ''}"/>
      <rect x="18" y="52" width="94" height="28" rx="4" class="lsbody"/>
      <g data-ctl="lsPress"><rect x="40" y="18" width="72" height="36" fill="transparent"/><line x1="96" y1="52" x2="64" y2="${a ? 42 : 28}" class="lsLever"/><circle cx="60" cy="${a ? 40 : 26}" r="8" class="roller"/></g>
      <text x="65" y="71" class="tiny" style="fill:#e5e7eb">리미트 스위치</text>`;
    }
  },
  prox: {
    label: '근접 센서 (PNP)', desc: '3선식, 로드 옆에 놓으면 감지', grp: 'sens', w: 130, h: 126, det: [110, 51],
    init: () => ({target: '', end: '1'}), st: () => ({act: false, man: false, pw: false, lbl: ''}),
    ports: [E('pv', 25, 102, '+V', 'brn'), E('pg', 65, 102, '0V', 'blu'), E('out', 105, 102, 'OUT', 'blk')],
    draw(c) {
      const on = c.st.act && c.st.pw;
      return `<rect class="body bodyA" width="130" height="126" rx="8"/>${T(8, 17, '근접 ' + c.st.lbl, 'ttlL')}<circle cx="118" cy="13" r="5" class="led ${on ? 'onR' : ''}"/>
      <rect x="18" y="38" width="84" height="26" rx="3" class="thread"/><g data-ctl="lsPress"><rect x="102" y="34" width="16" height="34" rx="3" class="face"/></g>
      <circle cx="34" cy="51" r="4" class="led ${on ? 'onR' : ''}"/>${T(65, 84, 'PNP · 3선식', 'tiny')}`;
    }
  }
};

function drawValve(c, dbl) {
  const s = c.st, a = s.pos === 'a', off = a ? 70 : 20;
  const solL = dbl ? (s.s1 || s.man1) : (s.sol || s.man1), solR = dbl && (s.s2 || s.man2);
  return `<rect class="body bodyA" width="200" height="140" rx="8"/>${T(8, 16, dbl ? '5/2 양측' : '5/2 편측', 'ttlL')}
  <path d="M82 28 V35 M108 28 V35 M95 85 V114 M75 85 V94 M115 85 V94" class="ln"/><path d="M69 94 h12 l-6 8z M109 94 h12 l-6 8z" class="exh"/>
  ${T(30, 104, dbl ? 'Y1' : 'Y', 'tiny')}${dbl ? T(170, 104, 'Y2', 'tiny') : ''}
  <g transform="translate(${off},35)">
    <rect width="50" height="50" class="vbox ${a ? 'act' : ''}"/><rect x="50" width="50" height="50" class="vbox ${!a ? 'act' : ''}"/>
    <path d="M25 50 L12.5 3" class="ln" marker-end="url(#arr)"/><path d="M38 0 L44.5 47" class="ln" marker-end="url(#arr)"/><path d="M5 50 v-8 M1 42 h8" class="ln"/>
    <path d="M75 50 L87.5 3" class="ln" marker-end="url(#arr)"/><path d="M62 0 L55.5 47" class="ln" marker-end="url(#arr)"/><path d="M95 50 v-8 M91 42 h8" class="ln"/>
    <g data-ctl="man1"><rect x="-22" y="12" width="22" height="26" class="sol ${solL ? 'on' : ''}"/><path d="M-22 38 L0 12" class="ln"/></g>
    ${dbl ? `<g data-ctl="man2"><rect x="100" y="12" width="22" height="26" class="sol ${solR ? 'on' : ''}"/><path d="M100 38 L122 12" class="ln"/></g>`
          : `<path d="M100 25 l3 -8 l4 16 l4 -16 l4 16 l3 -8" class="ln"/>`}
  </g>`;
}

/* 부품별 닫힌 접점 (전기적으로 연결되는 단자 쌍) */
function contacts(c) {
  const s = c.st, p = c.props;
  switch (c.type) {
    case 'power': return [['p0', 'p1'], ['p0', 'p2'], ['p0', 'p3'], ['n0', 'n1'], ['n0', 'n2'], ['n0', 'n3']];
    case 'ac3': return [['r1', 'r2'], ['s1', 's2'], ['t1', 't2']];
    case 'pb': return [1, 2, 3].map(n => s['p' + n] ? [`b${n}no1`, `b${n}no2`] : [`b${n}nc1`, `b${n}nc2`]);
    case 'tog': return [p.on ? ['com', 'no'] : ['com', 'nc']];
    case 'relay': return [1, 2, 3, 4].map(i => s.on ? ['c' + i, 'no' + i] : ['c' + i, 'nc' + i]);
    case 'mc': return s.on ? [['l1', 't1'], ['l2', 't2'], ['l3', 't3'], ['n13', 'n14'], ['n43', 'n44']] : [['b21', 'b22'], ['b31', 'b32']];
    case 'thr': return [['l1', 't1'], ['l2', 't2'], ['l3', 't3'], s.trip ? ['c97', 'c98'] : ['c95', 'c96']];
    case 'timer': case 'counter': return [s.done ? ['com', 'no'] : ['com', 'nc']];
    case 'ls': return [s.act ? ['com', 'no'] : ['com', 'nc']];
    case 'prox': return s.pw && s.act ? [['out', 'pv']] : [];
    case 'plc': return s.pw && s.run ? s.y.map((v, i) => v ? ['y' + i, 'com'] : null).filter(Boolean) : [];
    case 'mplc': case 'splc': case 'oplc': return s.pw && s.src && s.src !== 'none' ? s.y.map((v, i) => v ? ['y' + i, 'com'] : null).filter(Boolean) : [];
    case 'wh': return [s.inPart ? ['ina', 'inb'] : null, s.rdy ? ['rda', 'rdb'] : null, s.carry ? ['lda', 'ldb'] : null].filter(Boolean);
    case 'tank': return [s.L ? ['la', 'lb'] : null, s.H ? ['ha', 'hb'] : null].filter(Boolean);
    case 'conv': return [s.s1 ? ['s1a', 's1b'] : null, s.s2 ? ['s2a', 's2b'] : null, s.s3 ? ['s3a', 's3b'] : null].filter(Boolean);
    case 'axis': return s.pw ? [s.homed ? ['oz', 'pv'] : null, s.inp ? ['oi', 'pv'] : null].filter(Boolean) : [];
  }
  return [];
}

/* =========================================================
   Union-Find
   ========================================================= */
class UF {
  constructor() { this.p = new Map(); }
  f(x) { let p = this.p.get(x); if (p === undefined) { this.p.set(x, x); return x; } if (p === x) return x; const r = this.f(p); this.p.set(x, r); return r; }
  u(a, b) { const x = this.f(a), y = this.f(b); if (x !== y) this.p.set(x, y); }
}
const K = (cid, pid) => cid + ':' + pid;
const KR = r => r.c + ':' + r.p;

/* =========================================================
   센서 위치 감지
   ========================================================= */
function rodGeom(cy) {
  const t0 = localToTable(cy, 210, 40), t1 = localToTable(cy, 310, 40);
  return {t0, ux: (t1.x - t0.x) / 100, uy: (t1.y - t0.y) / 100};
}
function senseInfo(c) {
  if (c.props.target) {
    const cy = byId[c.props.target];
    if (!cy || cy.type !== 'cyl') return {act: false, label: '미지정'};
    return {act: c.props.end === '0' ? cy.st.pos <= 0.001 : cy.st.pos >= 0.999, label: esc(cy.props.name) + c.props.end};
  }
  const det = DEFS[c.type].det, S = localToTable(c, det[0], det[1]);
  let best = null;
  for (const cy of comps) {
    if (cy.type !== 'cyl') continue;
    const g = rodGeom(cy), rx = S.x - g.t0.x, ry = S.y - g.t0.y;
    const along = rx * g.ux + ry * g.uy, lat = Math.abs(rx * g.uy - ry * g.ux);
    if (lat > 170 || along < -8 || along > 108) continue;
    if (!best || lat < best.lat) best = {cy, along, lat};
  }
  if (!best) return {act: false, label: '(감지 대상 없음)'};
  const n = esc(best.cy.props.name), pos = best.cy.st.pos;
  if (best.along <= 6) return {act: pos <= 0.001, label: n + '0'};
  if (best.along >= 94) return {act: pos >= 0.999, label: n + '1'};
  return {act: Math.abs(best.along - pos * 100) <= (c.type === 'ls' ? 6 : 12), label: `${n} ${Math.round(best.along)}%`};
}

/* =========================================================
   컨베이어 분류 스테이션
   부품 A(양품)·B(불량) 가 일정 간격으로 공급되고, 푸셔로 B 를 불량함에 밀어냅니다.
   S1: 입구 도착  S2: 푸셔 위치 도착  S3: 푸셔 위치에 B(불량) 도착
   ========================================================= */
const CONV_S1 = 8, CONV_PUSH = 55, CONV_SPEED = 12, CONV_PATTERN = 'AABABBAB';
function convTick(c, dt, mot, push, feedIn) {
  const s = c.st, p = c.props;
  s.mot = mot; s.push = push;
  s.pp = clamp(s.pp + (push ? 1 : -1) * dt * 6, 0, 1);
  if (mot) s.belt = ((s.belt || 0) + dt * CONV_SPEED * 4.2) % 42;
  const free = !s.parts.some(q => q.u < 14);
  s.feedT += dt;
  const auto = p.feed === 'auto';
  const feed = auto ? mot && s.feedT >= (+p.gap || 2.4) : feedIn && !s.feedPrev;
  s.feedPrev = feedIn;
  if (feed && free) {
    s.parts.push({u: 0, k: CONV_PATTERN[s.seq % CONV_PATTERN.length], id: s.seq});
    s.seq++; s.total++; s.feedT = 0;
  }
  for (const q of s.parts) {
    if (q.dy) { q.dy += dt * 160; continue; }
    if (mot) q.u += dt * CONV_SPEED;
    if (s.pp > 0.6 && Math.abs(q.u - CONV_PUSH) < 6) { q.dy = 1; if (q.k === 'B') s.rej++; else s.rejWrong++; }
  }
  s.parts = s.parts.filter(q => {
    if (q.dy && q.dy > 55) return false;
    if (q.u >= 104) { if (q.k === 'A') s.good++; else s.ngPass++; return false; }
    return true;
  });
  const near = u => s.parts.find(q => !q.dy && Math.abs(q.u - u) < 2.5);
  s.s1 = !!near(CONV_S1);
  const at = near(CONV_PUSH);
  s.s2 = !!at; s.s3 = !!(at && at.k === 'B');
  s.code = at ? BC_CODE[at.k] : 0;
}

/* 수위 탱크: 펌프(디지털 또는 PLC 아날로그 출력 D61) 로 채우고, 사용량·배수 밸브로 줄어듭니다 */
function tankTick(c, dt, pump, drain) {
  const s = c.st, p = c.props;
  if (s.lv === undefined || s.lv === null) s.lv = +p.lv0 || 30;
  const ao = comps.find(x => x.type === 'plc' && x.props.ao === p.name && x.st.run);
  const aflow = ao ? clamp((ao.st.d[AO_D] || 0) / 4000, 0, 1) : 0;
  s.flow = Math.max(pump ? 1 : 0, aflow);
  s.drain = drain;
  s.lv = clamp(s.lv + dt * (s.flow * 10 - (+p.use || 0) - (drain ? 6 : 0)), 0, 100);
  s.L = s.lv <= 20; s.H = s.lv >= 80; s.over = s.lv >= 98;
}

/* =========================================================
   자동 창고 (AS/RS)
   스태커 크레인이 입출고대(0)와 1~9번 칸 사이를 오갑니다. PLC 속성에서 창고를 고르면
   D100 → 목표 칸(이동+ 상승 시 읽음), D101 ← 현재 칸(이동 중 −1), D102 ← 재고 수,
   D103 ← 첫 빈 칸 번호(없으면 0), D104 ← 첫 재고 칸 번호(없으면 0)
   포크+ 상승 시 위치·적재 상태에 따라 집기/놓기 (입출고대: 입고품 집기 · 출고품 내려놓기)
   ========================================================= */
const WH_SPEED = 1.2, WH_FORK = 1.0, WH_D = {TGT: 100, CUR: 101, CNT: 102, EMPTY: 103, STOCK: 104};
const whCell = (x, y) => x === 0 && y === 0 ? 0 : x >= 1 && x <= 3 && y >= 0 && y <= 2 ? y * 3 + x : -1;
function whDataOut(c, d) {
  const s = c.st;
  d[WH_D.CUR] = s.moving || s.fk > 0 ? -1 : whCell(Math.round(s.cx), Math.round(s.cy));
  d[WH_D.CNT] = s.cells.filter(Boolean).length;
  d[WH_D.EMPTY] = s.cells.indexOf(false) + 1;
  d[WH_D.STOCK] = s.cells.indexOf(true) + 1;
}
function whTick(c, dt, go, fork) {
  const s = c.st, p = c.props;
  const plc = comps.find(x => x.type === 'plc' && x.props.wh === p.name && x.st.run);
  s.inT += dt;
  if (!s.inPart && +p.gap > 0 && s.inT >= +p.gap) { s.inPart = true; s.inT = 0; }
  if (s.outT > 0) s.outT -= dt;
  const busy = s.moving || s.fk > 0;
  if (go && !s.goPrev && !busy) {
    const t = plc ? plc.st.d[WH_D.TGT] : 0;
    if (t >= 0 && t <= 9 && Number.isInteger(t)) { s.tgt = t; s.moving = true; s.msg = ''; }
    else { s.fault++; s.msg = `⚠ 목표 칸 ${t} 은(는) 없는 칸`; }
  }
  if (fork && !s.fkPrev && !busy) {
    const cell = whCell(Math.round(s.cx), Math.round(s.cy));
    s.act = cell === 0 ? (s.carry ? 'ship' : s.inPart ? 'pickIn' : '') : s.carry ? (s.cells[cell - 1] ? '' : 'store') : (s.cells[cell - 1] ? 'pick' : '');
    if (s.act) { s.fk = WH_FORK; s.msg = ''; } else { s.fault++; s.msg = `⚠ ${cell === 0 ? '입출고대' : cell + '번 칸'}에서 포크 동작 불가`; }
  }
  s.goPrev = go; s.fkPrev = fork;
  if (s.moving) {
    const tx = s.tgt === 0 ? 0 : (s.tgt - 1) % 3 + 1, ty = s.tgt === 0 ? 0 : Math.floor((s.tgt - 1) / 3), st = WH_SPEED * dt;
    s.cx += clamp(tx - s.cx, -st, st); s.cy += clamp(ty - s.cy, -st, st);
    if (Math.abs(tx - s.cx) < 1e-6 && Math.abs(ty - s.cy) < 1e-6) { s.cx = tx; s.cy = ty; s.moving = false; }
  }
  if (s.fk > 0) {
    s.fk -= dt;
    if (s.fk <= 0) {
      s.fk = 0;
      const cell = whCell(Math.round(s.cx), Math.round(s.cy));
      if (s.act === 'pickIn') { s.inPart = false; s.inT = 0; s.carry = true; }
      else if (s.act === 'ship') { s.carry = false; s.shipped++; s.outT = 2; }
      else if (s.act === 'store') { s.cells[cell - 1] = true; s.carry = false; s.stored++; }
      else if (s.act === 'pick') { s.cells[cell - 1] = false; s.carry = true; }
      s.act = '';
    }
  }
  s.rdy = !s.moving && s.fk === 0;
}

/* =========================================================
   PLC 래더 실행 엔진
   ========================================================= */
const DEV_LIM = {X: 8, Y: 8, M: 64, T: 16, C: 16, D: 128};     // 내장 PLC 모듈
const LIM16 = {X: 16, Y: 16, M: 64, T: 16, C: 16, D: 128};      // 외부 PLC 연동 모듈의 내장 래더
const devLimOf = c => c && isExtPlc(c) ? LIM16 : DEV_LIM;
/* 특수 릴레이 (미쓰비시 FX 표기) — 읽기 전용 */
const SPECIAL_M = {8000: '항상 ON (RUN 중)', 8002: '최초 1스캔 ON', 8012: '0.1초 클록', 8013: '1초 클록'};
function parseDev(s, lim = DEV_LIM) {
  const m = /^([XYMTCD])(\d{1,4})$/.exec(String(s || '').trim().toUpperCase());
  if (!m) return null;
  const n = +m[2];
  if (m[1] === 'M' && SPECIAL_M[n]) return {t: 'M', n, sp: true};
  return n < (lim[m[1]] || 0) ? {t: m[1], n} : null;
}
/* 워드 피연산자: K상수(K-5, K100), D, T(현재값 0.1초 단위), C(현재값) */
function parseWord(s, lim = DEV_LIM) {
  const t = String(s == null ? '' : s).trim().toUpperCase();
  const k = /^K(-?\d{1,5})$/.exec(t);
  if (k) return {t: 'K', v: clamp(+k[1], -32768, 32767)};
  const d = parseDev(t, lim);
  return d && /[DTC]/.test(d.t) ? d : null;
}
/* 명령어 정의 — 편집기·검사·니모닉 변환이 함께 사용 */
const CT_TYPES = {NO: 'a 접점', NC: 'b 접점', P: '상승 펄스 ↑', F: '하강 펄스 ↓', CMP: '비교'};
const CMP_OPS = ['=', '<>', '>', '<', '>=', '<='];
const COIL_OPS = {
  OUT: {args: ['d'], bit: true, desc: '조건이 ON 인 동안 ON (T·C 는 K 설정값)'},
  SET: {args: ['d'], bit: true, desc: '조건이 ON 되면 ON 유지'},
  RST: {args: ['d'], bit: true, desc: '조건이 ON 되면 OFF (T·C·D 는 0 으로)'},
  PLS: {args: ['d'], bit: true, desc: '조건 상승 시 1스캔만 ON'},
  PLF: {args: ['d'], bit: true, desc: '조건 하강 시 1스캔만 ON'},
  MOV: {args: ['s', 'd'], desc: 's 값을 D 에 전송'},
  MOVP: {args: ['s', 'd'], desc: '상승 시 1회 전송'},
  ADD: {args: ['s', 's2', 'd'], desc: 'd = s + s2'},
  ADDP: {args: ['s', 's2', 'd'], desc: '상승 시 1회 덧셈'},
  SUB: {args: ['s', 's2', 'd'], desc: 'd = s − s2'},
  SUBP: {args: ['s', 's2', 'd'], desc: '상승 시 1회 뺄셈'},
  MUL: {args: ['s', 's2', 'd'], desc: 'd = s × s2'},
  DIV: {args: ['s', 's2', 'd'], desc: 'd = s ÷ s2 (몫)'},
  INC: {args: ['d'], desc: 'D 를 1 증가 (매 스캔)'},
  INCP: {args: ['d'], desc: '상승 시 D 를 1 증가'},
  DEC: {args: ['d'], desc: 'D 를 1 감소 (매 스캔)'},
  DECP: {args: ['d'], desc: '상승 시 D 를 1 감소'}
};
const isWordOp = op => COIL_OPS[op] && !COIL_OPS[op].bit;
/* 코일 디바이스가 맞는지 검사 (편집기 빨간 칸 표시용) */
function coilOk(coil, lim = DEV_LIM) {
  const op = coil.op || 'OUT', d = parseDev(coil.d, lim);
  if (!COIL_OPS[op]) return false;
  if (!isWordOp(op)) {
    if (!d || d.sp || d.t === 'X') return false;
    if (op === 'PLS' || op === 'PLF') return d.t === 'Y' || d.t === 'M';
    if (op === 'OUT' || op === 'SET') return d.t !== 'D' && !(op === 'SET' && /[TC]/.test(d.t));
    return true;
  }
  return !!d && d.t === 'D';
}
function contactOk(ct, lim = DEV_LIM) {
  if (ct.t === 'CMP') return CMP_OPS.includes(ct.op || '=') && !!parseWord(ct.a, lim) && !!parseWord(ct.b, lim);
  const d = parseDev(ct.d, lim);
  return !!d && d.t !== 'D';
}
const W16 = v => clamp(Math.trunc(v), -32768, 32767);
/* 새 PLC 상태 (테스트·채점용으로도 사용) */
function newPlcState(nx = 8, ny = 8) {
  return {pw: true, run: true, x: Array(nx).fill(false), y: Array(ny).fill(false), m: Array(64).fill(false), tm: {}, cn: {}, d: Array(128).fill(0), mon: null};
}
function resetPlcMem(s) {
  s.y = s.y.map(() => false); s.m = Array(64).fill(false); s.tm = {}; s.cn = {}; s.d = Array(128).fill(0);
  s.ed = {}; s.pl = {}; s.clk = 0; s.first = true; s.scans = 0; s.acc = 0; s.mon = null;
}
function plcScan(c, dt) {
  const s = c.st;
  if (!(c.props.run && s.pw && running)) {
    if (s.run || s.mon) resetPlcMem(s);
    s.run = false; s.y = Array(8).fill(false); s.mon = null;
    return;
  }
  if (!s.run) resetPlcMem(s);
  s.run = true;
  plcDataIn(c);
  cycleScan(s, c.props, dt, DEV_LIM);
}
/* 아날로그·바코드 입력 (배선 대신 PLC 속성에서 부품 이름으로 연결)
   D60 ← 탱크 수위 AI (0~4000 = 0~100%)  D61 → 탱크 펌프 AO (0~4000)  D62 ← 바코드 (0 없음, 1 A, 2 B) */
const AI_D = 60, AO_D = 61, BC_D = 62, BC_CODE = {A: 1, B: 2};
const compByName = (name, type) => name ? comps.find(x => x.type === type && x.props.name === name) : null;
function plcDataIn(c) {
  const s = c.st, tk = compByName(c.props.ai, 'tank'), cv = compByName(c.props.bc, 'conv');
  if (tk) s.d[AI_D] = Math.round(clamp(tk.st.lv, 0, 100) * 40);
  if (cv) s.d[BC_D] = cv.st.code || 0;
  const wh = compByName(c.props.wh, 'wh');
  if (wh) whDataOut(wh, s.d);
}
/* 고정 스캔 주기로 래더 실행 — 일시정지 중에는 1스캔 요청만 처리 */
function cycleScan(s, props, dt, lim) {
  const ms = clamp(+props.scanMs || 10, 1, 200);
  if (s.pause) {
    if (s.stepReq > 0) { s.stepReq--; ladderScan(s, props.prog, ms / 1000, lim); s.scanMs = 0; }
    return;
  }
  s.acc = (s.acc || 0) + dt * 1000;
  let n = 0;
  const t0 = performance.now();
  while (s.acc >= ms && n < 40) { ladderScan(s, props.prog, ms / 1000, lim); s.acc -= ms; n++; }
  if (n >= 40) s.acc = 0;
  if (n) s.scanMs = (performance.now() - t0) / n;
}
/* 래더 1스캔: s.x(입력) 를 읽어 s.y·s.m·s.tm·s.cn·s.d 를 갱신하고 s.mon(모니터)을 만듭니다 */
function ladderScan(s, prog, dt, lim) {
  if (!s.d || s.d.length < 128) s.d = (s.d || []).concat(Array(128 - (s.d || []).length).fill(0));
  if (!s.ed) s.ed = {};
  if (!s.pl) s.pl = {};
  if (s.first === undefined) s.first = true;
  s.clk = (s.clk || 0) + dt;
  s.scans = (s.scans || 0) + 1;
  if (s.force) for (const k in s.force) { const d = parseDev(k, lim); if (d && d.t === 'X') s.x[d.n] = s.force[k]; }
  const parse = t => parseDev(t, lim);
  const val = d => {
    if (!d) return false;
    switch (d.t) {
      case 'X': return !!s.x[d.n];
      case 'Y': return !!s.y[d.n];
      case 'M':
        if (d.sp) return d.n === 8000 ? true : d.n === 8002 ? s.first : d.n === 8012 ? (s.clk % 0.1) < 0.05 : (s.clk % 1) < 0.5;
        return !!s.m[d.n];
      case 'T': return !!(s.tm[d.n] && s.tm[d.n].done);
      case 'C': return !!(s.cn[d.n] && s.cn[d.n].done);
    }
    return false;
  };
  const word = w => {
    if (!w) return 0;
    switch (w.t) {
      case 'K': return w.v;
      case 'D': return s.d[w.n] || 0;
      case 'T': return s.tm[w.n] ? Math.floor(s.tm[w.n].acc + 1e-9) : 0;
      case 'C': return s.cn[w.n] ? s.cn[w.n].n : 0;
    }
    return 0;
  };
  const cmp = (op, a, b) => ({'=': a === b, '<>': a !== b, '>': a > b, '<': a < b, '>=': a >= b, '<=': a <= b})[op];
  const mon = [];
  prog.forEach((r, ri) => {
    const cm = r.cols.map((col, ci) => col.map((ct, ii) => {
      if (ct.t === 'CMP') return !!cmp(ct.op || '=', word(parseWord(ct.a, lim)), word(parseWord(ct.b, lim)));
      const v = val(parse(ct.d));
      if (ct.t === 'P' || ct.t === 'F') {
        const key = ri + '.' + ci + '.' + ii, prev = !!s.ed[key];
        s.ed[key] = v;
        return ct.t === 'P' ? v && !prev : !v && prev;
      }
      return ct.t === 'NC' ? !v : v;
    }));
    const pwr = cm.length > 0 && cm.every(col => col.some(Boolean));
    const op = r.coil.op || 'OUT', k = Math.max(1, +r.coil.k || 1);
    const prevP = !!s.pl[ri], rise = pwr && !prevP;
    s.pl[ri] = pwr;
    const d = parse(r.coil.d);
    if (isWordOp(op)) {
      const once = op.endsWith('P'), go = once ? rise : pwr;
      if (go && d && d.t === 'D') {
        const base = once ? op.slice(0, -1) : op;
        const a = word(parseWord(r.coil.s, lim)), b = word(parseWord(r.coil.s2, lim));
        let v = s.d[d.n];
        switch (base) {
          case 'MOV': v = a; break;
          case 'ADD': v = a + b; break;
          case 'SUB': v = a - b; break;
          case 'MUL': v = a * b; break;
          case 'DIV': v = b === 0 ? v : Math.trunc(a / b); break;
          case 'INC': v = v + 1; break;
          case 'DEC': v = v - 1; break;
        }
        s.d[d.n] = W16(v);
      }
    } else if (d && !d.sp) {
      if (d.t === 'T') {
        const t = s.tm[d.n] || (s.tm[d.n] = {acc: 0, done: false, k});
        if (op === 'RST') { if (pwr) { t.acc = 0; t.done = false; } }
        else if (op === 'OUT') {
          t.k = k;
          if (pwr) { t.acc = Math.min(t.acc + dt * 10, k); t.done = t.acc >= k - 1e-9; }
          else { t.acc = 0; t.done = false; }
        }
      } else if (d.t === 'C') {
        const q = s.cn[d.n] || (s.cn[d.n] = {n: 0, done: false, prev: false, k});
        if (op === 'RST') { if (pwr) { q.n = 0; q.done = false; } }
        else if (op === 'OUT') { q.k = k; if (pwr && !q.prev) q.n = Math.min(q.n + 1, 32767); q.prev = pwr; q.done = q.n >= k; }
      } else if (d.t === 'D') {
        if (op === 'RST' && pwr) s.d[d.n] = 0;
      } else if (d.t === 'Y' || d.t === 'M') {
        const arr = d.t === 'Y' ? s.y : s.m;
        if (op === 'OUT') arr[d.n] = pwr;
        else if (op === 'SET') { if (pwr) arr[d.n] = true; }
        else if (op === 'RST') { if (pwr) arr[d.n] = false; }
        else if (op === 'PLS') arr[d.n] = rise;
        else if (op === 'PLF') arr[d.n] = !pwr && prevP;
      }
    }
    mon.push({cm, pwr});
  });
  s.first = false;
  s.mon = mon;
}

/* 외부 PLC 연동 모듈: 출력을 무엇으로 낼지 결정 (실제 PLC / 마지막 값 유지 / 내장 래더 / OFF) */
function extDrive(c, dt) {
  const s = c.st, mode = c.props.offline || 'off';
  const down = s.link === 'nobridge' || s.link === 'err';
  let src = 'none';
  if (s.pw && running) {
    if (s.link === 'ok') src = 'plc';
    else if (down && mode === 'hold') src = 'hold';
    else if (down && mode === 'ladder') src = 'ladder';
  }
  if (src !== s.src) {
    if (src === 'ladder') { resetPlcMem(s); s.y = Array(16).fill(false); log(`${c.props.name}: 브리지 없음 → 내장 래더로 대신 운전합니다`); }
    else if (s.src === 'ladder' && src === 'plc') log(`${c.props.name}: 브리지 연결 → 실제 PLC 가 제어합니다`);
    else if (src === 'hold') log(`${c.props.name}: 브리지 없음 → 마지막 출력을 유지합니다`, true);
    s.src = src;
  }
  if (src === 'plc') s.y = s.yPlc.slice();
  else if (src === 'hold') s.y = s.yHold.slice();
  else if (src === 'ladder') cycleScan(s, c.props, dt, LIM16);
  else { s.y = s.y.map(() => false); s.mon = null; }
}

/* =========================================================
   전기 회로 해석 (DC 24V 조작회로 + 3상 동력회로)
   ========================================================= */
let elec = {uf: new UF(), fp: 'VP', fn: 'VN', fr: 'R', fs: 'S', ft: 'T', fault: false};
const VIS_SPIN = 0.12;   // 화면용 회전 감속 비율

function motorDyn(s, tgt, acc, dt, vis = VIS_SPIN) {
  s.spd += (tgt - s.spd) * Math.min(1, acc * dt);
  if (tgt === 0 && Math.abs(s.spd) < 2) s.spd = 0;
  s.ang += s.spd / 60 * 2 * Math.PI * dt * vis;
}
function phaseDir(p) {
  if (p.some(x => x < 0) || new Set(p).size < 3) return 0;
  return (p[1] - p[0] + 3) % 3 === 1 ? 1 : -1;
}

function solveElec(dt) {
  const dcs = comps.filter(c => c.type === 'power' && c.props.on && running);
  const acs = comps.filter(c => c.type === 'ac3' && c.props.on && running);
  let uf, fp, fn, fr, fs, ft, fault = null;
  const en = (c, a, b) => { const x = uf.f(K(c.id, a)), y = uf.f(K(c.id, b)); return (x === fp && y === fn) || (x === fn && y === fp); };
  for (let it = 0; it < 20; it++) {
    uf = new UF();
    for (const l of links) if (l.k === 'elec') uf.u(KR(l.a), KR(l.b));
    for (const c of comps) for (const [a, b] of contacts(c)) uf.u(K(c.id, a), K(c.id, b));
    for (const c of dcs) { uf.u('VP', K(c.id, 'p0')); uf.u('VN', K(c.id, 'n0')); }
    for (const c of acs) { uf.u('R', K(c.id, 'r1')); uf.u('S', K(c.id, 's1')); uf.u('T', K(c.id, 't1')); }
    fp = uf.f('VP'); fn = uf.f('VN'); fr = uf.f('R'); fs = uf.f('S'); ft = uf.f('T');
    const act = [];
    if (dcs.length) act.push(['+24V', fp, 'dc'], ['0V', fn, 'dc']);
    if (acs.length) act.push(['R상', fr, 'ac'], ['S상', fs, 'ac'], ['T상', ft, 'ac']);
    for (let i = 0; i < act.length && !fault; i++) for (let j = i + 1; j < act.length; j++) if (act[i][1] === act[j][1]) { fault = [act[i], act[j]]; break; }
    if (fault) break;
    let changed = false;
    for (const c of comps) {
      if (c.type === 'relay' || c.type === 'mc') { const on = en(c, 'a1', 'a2'); if (on !== c.st.on) { c.st.on = on; changed = true; } }
      if (c.type === 'prox' || c.type === 'plc' || c.type === 'axis' || isExtPlc(c)) {
        const pw = uf.f(K(c.id, 'pv')) === fp && uf.f(K(c.id, 'pg')) === fn;
        if (pw !== c.st.pw) { c.st.pw = pw; changed = true; }
      }
    }
    if (!changed) break;
  }
  if (fault) {
    const [a, b] = fault, kind = a[2] === b[2] ? a[2] : 'mix';
    if (kind !== 'ac') dcs.forEach(c => c.props.on = false);
    if (kind !== 'dc') acs.forEach(c => c.props.on = false);
    const msg = kind === 'dc' ? '⚠ 단락(쇼트)! +24V와 0V가 직접 연결되었습니다. DC 전원을 차단했습니다.'
      : kind === 'ac' ? `⚠ 상간 단락! ${a[0]}과 ${b[0]}이 직접 연결되었습니다. MCCB가 트립되었습니다.`
      : `⚠ 혼촉! 3상 동력회로와 DC 24V 조작회로가 연결되었습니다 (${a[0]}–${b[0]}). 모든 전원을 차단했습니다.`;
    log(msg, true); toast(msg.split('!')[0] + '! 전원 차단');
    for (const c of comps) if (c.type === 'relay' || c.type === 'mc') c.st.on = false;
    elec = {uf: new UF(), fp: 'VP', fn: 'VN', fr: 'R', fs: 'S', ft: 'T', fault: true};
    return;
  }
  elec = {uf, fp, fn, fr, fs, ft, fault: false};
  const ph = (c, p) => { const r = uf.f(K(c.id, p)); return r === fr ? 0 : r === fs ? 1 : r === ft ? 2 : -1; };
  const singlePhase = (c, on, terms) => {
    const s = c.st;
    if (!on) { s.spT = 0; s.spDone = false; return; }
    s.spT = (s.spT || 0) + dt;
    if (s.spT > 2 && !s.spDone) {
      s.spDone = true;
      const roots = terms.map(t => uf.f(K(c.id, t)));
      for (const th of comps) if (th.type === 'thr' && !th.st.trip && ['t1', 't2', 't3'].some(t => roots.includes(uf.f(K(th.id, t))))) {
        th.st.trip = true; log(`⚠ ${c.props.name} 결상 운전 → 열동계전기 ${th.props.name} 트립`, true);
      }
    }
  };
  for (const c of comps) {
    const s = c.st;
    switch (c.type) {
      case 'timer':
        s.on = en(c, 'a1', 'a2');
        s.t = s.on ? Math.min(s.t + dt, c.props.sec) : 0;
        s.done = s.on && s.t >= c.props.sec;
        break;
      case 'counter': {
        const cnt = en(c, 'ca', 'cb');
        if (cnt && !s.prev) s.n++;
        s.prev = cnt;
        if (en(c, 'ra', 'rb')) s.n = 0;
        s.done = s.n >= c.props.preset;
        break;
      }
      case 'v52s': s.sol = en(c, 'ya', 'yb'); break;
      case 'v52d': s.s1 = en(c, 'y1a', 'y1b'); s.s2 = en(c, 'y2a', 'y2b'); break;
      case 'lamp': s.lamp = en(c, 'l1', 'l2'); s.bz = en(c, 'z1', 'z2'); break;
      case 'plc':
        s.x = s.x.map((_, i) => s.pw && uf.f(K(c.id, 'x' + i)) === fp);
        plcScan(c, dt);
        break;
      case 'mplc': case 'splc': case 'oplc':
        s.x = s.x.map((_, i) => s.pw && uf.f(K(c.id, 'x' + i)) === fp);
        extDrive(c, dt);
        break;
      case 'dcm': {
        const x = uf.f(K(c.id, 'mp')), y = uf.f(K(c.id, 'mn'));
        const dir = (x === fp && y === fn) ? 1 : (x === fn && y === fp) ? -1 : 0;
        s.mode = dir > 0 ? '정회전' : dir < 0 ? '역회전' : '정지';
        motorDyn(s, dir * 3000, 3, dt, 0.06);
        break;
      }
      case 'im3': {
        const p = [ph(c, 'u'), ph(c, 'v'), ph(c, 'w')], dir = phaseDir(p);
        const sp = !dir && new Set(p.filter(x => x >= 0)).size === 2;
        s.warn = sp ? '결상!' : '';
        s.mode = dir > 0 ? '정회전' : dir < 0 ? '역회전' : sp ? '결상 (기동 불가)' : '정지';
        singlePhase(c, sp, ['u', 'v', 'w']);
        motorDyn(s, dir * 1750, 1.2, dt);
        break;
      }
      case 'im6': {
        const p = [ph(c, 'u1'), ph(c, 'v1'), ph(c, 'w1')], dir = phaseDir(p);
        const r2 = ['u2', 'v2', 'w2'].map(k => uf.f(K(c.id, k))), p2 = ['u2', 'v2', 'w2'].map(k => ph(c, k));
        let mode = '정지', tgt = 0, acc = 1, warn = '';
        if (dir) {
          if (r2[0] === r2[1] && r2[1] === r2[2] && p2[0] < 0) { mode = 'Y 기동'; tgt = 1500; acc = 0.7; }
          else if (p2[2] === p[0] && p2[0] === p[1] && p2[1] === p[2]) { mode = 'Δ 운전'; tgt = 1750; acc = 1.8; }
          else if (p2.every(x => x < 0)) { mode = '권선 미결선'; warn = 1; }
          else { mode = '결선 오류'; warn = 1; }
          if (tgt) mode = (dir > 0 ? '정 ' : '역 ') + mode;
        } else if (new Set(p.filter(x => x >= 0)).size === 2) { mode = '결상!'; warn = 1; }
        s.mode = mode; s.warn = warn ? 1 : '';
        singlePhase(c, mode === '결상!', ['u1', 'v1', 'w1']);
        motorDyn(s, dir * tgt, acc, dt);
        break;
      }
      case 'axis': axisTick(c, uf, fp, dt); break;
      case 'wh': whTick(c, dt, en(c, 'go', 'com'), en(c, 'fk', 'com')); break;
      case 'tank': tankTick(c, dt, en(c, 'pa', 'pb'), en(c, 'va', 'vb')); break;
      case 'conv': convTick(c, dt, en(c, 'ma', 'mb'), en(c, 'pa', 'pb'), en(c, 'fa', 'fb')); break;
    }
  }
}

function axisTick(c, uf, fp, dt) {
  const s = c.st, p = c.props;
  const I = k => s.pw && uf.f(K(c.id, k)) === fp;
  const rise = k => { const v = I(k), r = v && !s.prev[k]; s.prev[k] = v; return r; };
  const rh = rise('hm'), rp = [rise('p1'), rise('p2'), rise('p3')];
  if (!s.pw) { s.mode = 'idle'; s.vel = 0; return; }
  if (rh) { s.mode = 'home'; s.inp = false; }
  rp.forEach((r, i) => {
    if (!r) return;
    if (!s.homed) log(`${p.name}: 원점복귀가 되지 않아 위치결정을 할 수 없습니다 (HOME 먼저 실행)`, true);
    else { s.tgt = clamp(+p['p' + (i + 1)] || 0, 0, 300); s.mode = 'move'; s.inp = false; }
  });
  const sp = clamp(+p.spd || 150, 10, 500);
  let v = 0;
  if (s.mode === 'home') {
    v = -sp * 0.6; s.pos += v * dt;
    if (s.pos <= 0) { s.pos = 0; s.homed = true; s.mode = 'idle'; s.inp = true; s.tgt = 0; log(`${p.name}: 원점복귀 완료`); }
  } else if (s.mode === 'move') {
    const d = s.tgt - s.pos, step = sp * dt;
    if (Math.abs(d) <= step) { s.pos = s.tgt; s.mode = 'idle'; s.inp = true; }
    else { v = Math.sign(d) * sp; s.pos += Math.sign(d) * step; }
  } else {
    const jp = I('jp'), jn = I('jn');
    if (jp !== jn) { v = (jp ? 1 : -1) * 50; s.pos = clamp(s.pos + v * dt, 0, 300); s.inp = false; }
  }
  s.vel = v; s.ang += v * dt * 0.5;
}

/* =========================================================
   공압 회로 해석
   ========================================================= */
let air = {uf: new UF(), src: new Set(), vent: new Set()};
let leakWarned = false;
function solveAir(dt) {
  const uf = new UF(), ventKeys = [], srcKeys = [];
  for (const l of links) if (l.k === 'air') uf.u(KR(l.a), KR(l.b));
  for (const c of comps) {
    const s = c.st;
    if (c.type === 'dist') for (let i = 1; i < 8; i++) uf.u(K(c.id, 'p0'), K(c.id, 'p' + i));
    if (c.type === 'speed' && c.props.pct > 0) uf.u(K(c.id, 'in'), K(c.id, 'out'));
    if (c.type === 'service' && c.props.on && running) srcKeys.push(K(c.id, 'out'));
    if (c.type === 'v52s') s.pos = (s.sol || s.man1) ? 'a' : 'b';
    if (c.type === 'v52d') { const a = s.s1 || s.man1, b = s.s2 || s.man2; if (a && !b) s.pos = 'a'; else if (b && !a) s.pos = 'b'; }
    if (c.type === 'v52s' || c.type === 'v52d') {
      if (s.pos === 'a') { uf.u(K(c.id, 'P'), K(c.id, 'A')); ventKeys.push(K(c.id, 'B')); }
      else { uf.u(K(c.id, 'P'), K(c.id, 'B')); ventKeys.push(K(c.id, 'A')); }
    }
  }
  const src = new Set(srcKeys.map(k => uf.f(k))), vent = new Set(ventKeys.map(k => uf.f(k)));
  air = {uf, src, vent};
  const pres = r => src.has(r) && !vent.has(r), vented = r => vent.has(r) && !src.has(r);
  const leak = [...src].some(r => vent.has(r));
  if (leak && !leakWarned) log('⚠ 공기 누설: 공급 라인이 배기구로 바로 연결되어 압력이 유지되지 않습니다.', true);
  leakWarned = leak;
  for (const c of comps) {
    if (c.type !== 'cyl') continue;
    const rA = uf.f(K(c.id, 'A')), rB = uf.f(K(c.id, 'B')), s = c.st;
    s.pa = pres(rA); s.pb = pres(rB);
    let dir = 0;
    if (s.pa && vented(rB)) dir = 1; else if (s.pb && vented(rA)) dir = -1;
    let f = 1;
    for (const sc of comps) if (sc.type === 'speed') { const r = uf.f(K(sc.id, 'in')); if (r === rA || r === rB) f = Math.min(f, sc.props.pct / 100); }
    s.pos = clamp(s.pos + dir * dt / 0.7 * Math.max(f, 0.05), 0, 1);
  }
}

/* =========================================================
   한 스텝 진행
   ========================================================= */
function tick(dt) {
  for (const c of comps) if (c.type === 'ls' || c.type === 'prox') {
    const si = senseInfo(c);
    c.st.act = c.st.man || si.act; c.st.lbl = si.label;
  }
  solveElec(dt);
  solveAir(dt);
  buzzer(comps.some(c => c.type === 'lamp' && c.st.bz));
}

let actx = null, osc = null;
function buzzer(on) {
  if (!on && !osc) return;
  try {
    if (on && !osc) {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      osc = actx.createOscillator(); const g = actx.createGain();
      osc.type = 'square'; osc.frequency.value = 2400; g.gain.value = 0.03;
      osc.connect(g).connect(actx.destination); osc.start();
    } else if (!on && osc) { osc.stop(); osc.disconnect(); osc = null; }
  } catch (e) { osc = null; }
}

/* =========================================================
   부품 추가 · 연결
   ========================================================= */
function reindex() { byId = Object.fromEntries(comps.map(c => [c.id, c])); }
function portDef(r) { const c = byId[r.c]; return c && DEFS[c.type].ports.find(p => p.id === r.p); }
function sameRef(a, b) { return a.c === b.c && a.p === b.p; }
function nextName(type) {
  if (type === 'cyl') {
    const used = new Set(comps.filter(c => c.type === 'cyl').map(c => c.props.name));
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(ch)) return ch;
    return 'Z';
  }
  const pre = DEFS[type].named, used = new Set(comps.filter(c => DEFS[c.type].named === pre).map(c => c.props.name));
  for (let i = 1; ; i++) if (!used.has(pre + i)) return pre + i;
}
function addComp(type, x, y, props = {}, id, extra = {}) {
  const d = DEFS[type];
  const c = {id: id || (type + nextId++), type, x: snap(x), y: snap(y), rot: extra.rot || 0, flip: !!extra.flip,
    props: {...d.init(), ...props}, st: d.st ? d.st() : {}};
  if (d.named && !c.props.name) c.props.name = nextName(type);
  comps.push(c); byId[c.id] = c;
  return c;
}
function tryLink(a, b, color) {
  if (sameRef(a, b)) return false;
  const pa = portDef(a), pb = portDef(b);
  if (!pa || !pb) return false;
  if (pa.k !== pb.k) { toast('공압 포트(파란 링)와 전기 단자(바나나 잭)는 서로 연결할 수 없습니다.'); return false; }
  if (links.some(l => (sameRef(l.a, a) && sameRef(l.b, b)) || (sameRef(l.a, b) && sameRef(l.b, a)))) { toast('이미 연결되어 있습니다.'); return false; }
  if (pa.k === 'air' && links.some(l => l.k === 'air' && [l.a, l.b].some(r => sameRef(r, a) || sameRef(r, b)))) {
    toast('공압 포트 하나에는 튜브를 하나만 연결할 수 있습니다. 분배기를 사용하세요.'); return false;
  }
  const l = {id: 'L' + nextId++, k: pa.k, a, b, color: pa.k === 'air' ? '' : (color || wireColor)};
  links.push(l);
  return l;
}
