'use strict';
/* =========================================================
   조작 (부품 위의 버튼·스위치)
   ========================================================= */
function ctlDown(c, n) {
  const s = c.st, p = c.props;
  switch (n) {
    case 'svc': p.on = !p.on; log(`서비스 유닛 공기 공급 ${p.on ? 'ON' : 'OFF'}`); break;
    case 'pwr': p.on = !p.on; log(`DC 전원 ${p.on ? 'ON' : 'OFF'}`); break;
    case 'mccb': p.on = !p.on; log(`3상 전원 MCCB ${p.on ? 'ON' : 'OFF'}`); break;
    case 'pb1': case 'pb2': case 'pb3': s['p' + n[2]] = true; break;
    case 'tog': p.on = !p.on; break;
    case 'man1': s.man1 = true; break;
    case 'man2': s.man2 = true; break;
    case 'lsPress': s.man = true; break;
    case 'spdUp': p.pct = Math.min(100, p.pct + 10); break;
    case 'spdDown': p.pct = Math.max(0, p.pct - 10); break;
    case 'tmUp': p.sec = Math.min(60, +(p.sec + 0.5).toFixed(1)); break;
    case 'tmDown': p.sec = Math.max(0.5, +(p.sec - 0.5).toFixed(1)); break;
    case 'cnUp': p.preset = Math.min(99, p.preset + 1); break;
    case 'cnDown': p.preset = Math.max(1, p.preset - 1); break;
    case 'thrTrip': if (!s.trip) { s.trip = true; log(`${p.name} 트립 시험`); } break;
    case 'thrReset': if (s.trip) { s.trip = false; log(`${p.name} 리셋`); } break;
    case 'plcRun': p.run = !p.run; log(`${p.name} ${p.run ? 'RUN' : 'STOP'}`); break;
    case 'plcEdit': openLadder(c.id); break;
    case 'lampColor': { const o = ['red', 'green', 'yellow', 'white']; p.color = o[(o.indexOf(p.color) + 1) % o.length]; break; }
  }
  if (selSet.size === 1 && selSet.has(c.id)) renderProps();
  save();
}
function ctlUp(c, n) {
  const s = c.st;
  if (/^pb\d$/.test(n)) s['p' + n[2]] = false;
  if (n === 'man1') s.man1 = false;
  if (n === 'man2') s.man2 = false;
  if (n === 'lsPress') s.man = false;
}

/* =========================================================
   선택 · 편집 동작
   ========================================================= */
function onSelChange() { renderProps(); drawMinimap(); }
function deleteSel() {
  if (selLink) { disposeLink(selLink); links = links.filter(l => l.id !== selLink); selLink = null; onSelChange(); save(); return; }
  if (!selSet.size) return;
  const ids = [...selSet];
  links.filter(l => selSet.has(l.a.c) || selSet.has(l.b.c)).forEach(l => disposeLink(l.id));
  links = links.filter(l => !selSet.has(l.a.c) && !selSet.has(l.b.c));
  removeCompsVis(ids);
  comps = comps.filter(c => !selSet.has(c.id)); reindex();
  log(`부품 ${ids.length}개 삭제`);
  selSet = new Set(); onSelChange(); save();
  $('#empty').style.display = comps.length ? 'none' : 'flex';
}
/* 여러 개를 선택하면 묶음 전체의 중심을 기준으로 회전·반전 (배치 유지) */
function groupCenter() {
  const fs = [...selSet].map(id => footprint(byId[id]));
  return {x: fs.reduce((a, f) => a + f.cx, 0) / fs.length, y: fs.reduce((a, f) => a + f.cy, 0) / fs.length};
}
function moveCenter(c, cx, cy) { const d = DEFS[c.type]; c.x = snap(cx - d.w / 2); c.y = snap(cy - d.h / 2); }
function rotateSel() {
  if (!selSet.size) return;
  const g = groupCenter();
  for (const id of selSet) {
    const c = byId[id], f = footprint(c);
    if (selSet.size > 1) moveCenter(c, g.x - (f.cy - g.y), g.y + (f.cx - g.x));
    c.rot = ((c.rot || 0) + 1) % 4; placeComp(c);
  }
  for (const id of selSet) relinkComp(id);
  save();
}
function flipSel() {
  if (!selSet.size) return;
  const g = groupCenter();
  for (const id of selSet) {
    const c = byId[id], f = footprint(c);
    if (selSet.size > 1) moveCenter(c, 2 * g.x - f.cx, f.cy);
    // 회전된 부품은 화면 기준 좌우 반전이 되도록 회전값도 보정
    if ((c.rot || 0) % 2) c.rot = (c.rot + 2) % 4;
    c.flip = !c.flip; placeComp(c); vis[id].sig = '';
  }
  for (const id of selSet) relinkComp(id);
  save();
}
let clip = null, pasteN = 0;
function copySel() {
  if (!selSet.size) return;
  clip = {comps: [...selSet].map(id => { const c = byId[id]; return {id: c.id, type: c.type, x: c.x, y: c.y, rot: c.rot, flip: c.flip, props: JSON.parse(JSON.stringify(c.props))}; }),
    links: links.filter(l => selSet.has(l.a.c) && selSet.has(l.b.c)).map(l => ({a: {...l.a}, b: {...l.b}, color: l.color}))};
  pasteN = 0;
  toast(`부품 ${clip.comps.length}개 복사됨 (Ctrl+V 붙여넣기)`);
}
function pasteClip() {
  if (!clip) return;
  pasteN++;
  const map = {}, sel = new Set();
  for (const o of clip.comps) {
    const props = JSON.parse(JSON.stringify(o.props));
    if (DEFS[o.type].named) delete props.name;
    const c = addComp(o.type, o.x + 40 * pasteN, o.y + 40 * pasteN, props, null, {rot: o.rot, flip: o.flip});
    map[o.id] = c.id; sel.add(c.id); addCompVis(c);
  }
  for (const l of clip.links) { const nl = tryLink({c: map[l.a.c], p: l.a.p}, {c: map[l.b.c], p: l.b.p}, l.color); if (nl) buildLink(nl); }
  selSet = sel; selLink = null; onSelChange(); save();
  log(`부품 ${sel.size}개 붙여넣기`);
}

document.addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'c') { copySel(); e.preventDefault(); }
    else if (k === 'v') { pasteClip(); e.preventDefault(); }
    else if (k === 'd') { copySel(); pasteClip(); e.preventDefault(); }
    else if (k === 'a') { selSet = new Set(comps.map(c => c.id)); selLink = null; onSelChange(); e.preventDefault(); }
    return;
  }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSel(); }
  else if (k === 'escape') { if (ladderId) closeLadder(); else { endLinking(); selSet = new Set(); selLink = null; onSelChange(); } }
  else if (k === 'r') rotateSel();
  else if (k === 'f') flipSel();
  else if (k === ' ') { e.preventDefault(); setView('top'); }
  else if (e.key === 'F1') { e.preventDefault(); setView('iso1'); }
  else if (e.key === 'F2') { e.preventDefault(); setView('iso2'); }
});

/* =========================================================
   팔레트
   ========================================================= */
const GROUPS = [['air', '공압 기기'], ['elec', '전기 기기'], ['motor', '모터 · 동력'], ['sens', '센서 기기']];
function initPalette() {
  const pal = $('#palette');
  pal.innerHTML = GROUPS.map(([g, t]) => `<h3>${t}</h3>` + Object.entries(DEFS).filter(([, d]) => d.grp === g)
    .map(([k, d]) => `<button class="pitem ${g}" data-type="${k}">${d.label}<small>${d.desc}</small></button>`).join('')).join('');
  let palDrag = null, cascade = 0;
  pal.addEventListener('pointerdown', e => { const b = e.target.closest('.pitem'); if (b) palDrag = b.dataset.type; });
  document.addEventListener('pointerup', e => {
    if (!palDrag) return;
    const type = palDrag; palDrag = null;
    const d = DEFS[type], r = renderer.domElement.getBoundingClientRect();
    let x, y;
    const overView = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom && !e.target.closest('#ladder');
    if (overView) { const p = planePoint(e); if (!p) return; x = p.x - d.w / 2; y = p.y - d.h / 2; }
    else if (e.target.closest && e.target.closest('#palette')) { x = cam.tx - d.w / 2 + cascade * 30; y = cam.tz - d.h / 2 + cascade * 30; cascade = (cascade + 1) % 6; }
    else return;
    const c = addComp(type, x, y);
    addCompVis(c);
    selSet = new Set([c.id]); selLink = null; onSelChange(); save();
    log(`${d.label} 추가`);
  });
}

/* =========================================================
   속성 패널
   ========================================================= */
const HELP = `<div class="help">
<h4>화면 조작</h4>
• <b>오른쪽 드래그</b>: 시점 회전 &nbsp;• <b>빈 곳 왼쪽 드래그</b>: 화면 이동<br>
• <b>마우스 휠</b>: 확대/축소<br>
• <kbd>Space</kbd> 평면 보기 · <kbd>F1</kbd> 등각 보기 1 · <kbd>F2</kbd> 등각 보기 2
<h4>배치</h4>
• 부품 추가: 왼쪽 목록 클릭 또는 작업대로 끌어다 놓기<br>
• 부품 이동: 부품을 드래그 &nbsp;• <kbd>R</kbd> 회전 · <kbd>F</kbd> 좌우 반전<br>
• 여러 개 선택: <kbd>Shift</kbd>+빈 곳 드래그(범위) 또는 <kbd>Ctrl</kbd>+클릭<br>
• <kbd>Ctrl+C</kbd> 복사 · <kbd>Ctrl+V</kbd> 붙여넣기 · <kbd>Ctrl+D</kbd> 복제 · <kbd>Delete</kbd> 삭제
<h4>연결</h4>
• <b>공압 튜브</b>: 파란 링 포트 → 파란 링 포트로 드래그<br>
• <b>전선</b>: 바나나 잭 → 바나나 잭으로 드래그<br>
• 단자를 클릭한 뒤 다른 단자를 클릭해도 연결됩니다 (연결 가능한 단자는 초록색)<br>
<h4>센서</h4>
• 리미트 스위치·근접 센서를 <b>실린더 로드 옆</b>(앞쪽 위/아래)에 놓으면 그 위치를 자동으로 감지합니다. 이름에 감지 위치(A0, A1, A 50%)가 표시됩니다.
<h4>표시</h4>
• 압력이 걸린 튜브는 <span style="color:#2563eb;font-weight:700">파란 흐름</span>, 전압이 걸린 전선은 빛납니다<br>
• 단락·상간 단락·혼촉 시 전원이 자동 차단됩니다
</div>`;

function field(label, inner) { return `<div class="field"><label>${label}</label>${inner}</div>`; }
function renderProps() {
  const box = $('#props');
  if (selLink) {
    const l = links.find(x => x.id === selLink); if (!l) { selLink = null; return renderProps(); }
    const nm = r => `${DEFS[byId[r.c].type].label}${byId[r.c].props.name ? ' ' + esc(byId[r.c].props.name) : ''} · ${portDef(r).label || r.p}`;
    box.innerHTML = `<h3 style="margin:0 0 8px">${l.k === 'air' ? '공압 튜브' : '전선'}</h3><p>${nm(l.a)}<br>↔ ${nm(l.b)}</p>
      ${l.k === 'elec' ? field('전선 색', `<div class="swatches">${WIRE_COLORS.map(c => `<span class="sw" data-lc="${c}" style="background:${c}"></span>`).join('')}</div>`) : ''}
      <button class="danger" id="pDel">연결 삭제 (Delete)</button>`;
    box.querySelectorAll('[data-lc]').forEach(s => s.onclick = () => { l.color = s.dataset.lc; disposeLink(l.id); buildLink(l); save(); });
    $('#pDel').onclick = deleteSel;
    return;
  }
  if (selSet.size > 1) {
    box.innerHTML = `<h3 style="margin:0 0 8px">부품 ${selSet.size}개 선택됨</h3>
      <div class="btnrow"><button id="mRot">회전 (R)</button><button id="mFlip">반전 (F)</button><button id="mDup">복제 (Ctrl+D)</button></div>
      <button class="danger" id="pDel" style="margin-top:10px">선택 삭제 (Delete)</button>` + HELP;
    $('#mRot').onclick = rotateSel; $('#mFlip').onclick = flipSel; $('#mDup').onclick = () => { copySel(); pasteClip(); };
    $('#pDel').onclick = deleteSel;
    return;
  }
  if (!selSet.size) { box.innerHTML = '<p class="muted">부품이나 연결선을 클릭하면 이곳에 속성이 표시됩니다.</p>' + HELP; return; }
  const c = byId[[...selSet][0]]; if (!c) { selSet = new Set(); return renderProps(); }
  const d = DEFS[c.type], p = c.props;
  let h = `<h3 style="margin:0 0 4px">${d.label}</h3><p class="muted" style="margin:0 0 8px">${d.desc}</p>
    <div class="btnrow"><button id="mRot">↻ 회전 (R)</button><button id="mFlip">⇋ 반전 (F)</button><button id="mDup">복제</button></div>`;
  if ('name' in p) h += field('이름', `<input type="text" data-p="name" value="${esc(p.name)}" maxlength="6">`);
  if (c.type === 'speed') h += field(`개도: <b id="pctv">${p.pct}</b>% (0% = 완전 차단)`, `<input type="range" min="0" max="100" step="5" data-p="pct" data-num value="${p.pct}">`);
  if (c.type === 'timer') h += field('설정 시간 (초)', `<input type="number" min="0.5" max="60" step="0.5" data-p="sec" data-num value="${p.sec}">`);
  if (c.type === 'counter') h += field('설정값 (회)', `<input type="number" min="1" max="99" data-p="preset" data-num value="${p.preset}">`) + `<button id="cReset">카운트 0으로 초기화</button>`;
  if (c.type === 'lamp') h += field('램프 색', `<select data-p="color">${[['red', '빨강'], ['green', '초록'], ['yellow', '노랑'], ['white', '흰색']].map(([v, t]) => `<option value="${v}" ${p.color === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`);
  if (c.type === 'ls' || c.type === 'prox') {
    const cyls = comps.filter(k => k.type === 'cyl');
    h += field('감지 방식', `<select data-p="target"><option value="">자동 — 놓인 위치로 감지 (권장)</option>${cyls.map(k => `<option value="${k.id}" ${p.target === k.id ? 'selected' : ''}>실린더 ${esc(k.props.name)} 지정</option>`).join('')}</select>`);
    if (p.target) h += field('검출 위치', `<select data-p="end"><option value="0" ${p.end === '0' ? 'selected' : ''}>후진단 (x0)</option><option value="1" ${p.end === '1' ? 'selected' : ''}>전진단 (x1)</option></select>`);
    h += `<p class="muted">현재 감지 위치: <b>${c.st.lbl || '-'}</b><br>${c.type === 'ls' ? '감지되면 COM–NO가 닫히고 COM–NC가 열립니다.' : '+V·0V에 전원을 연결해야 동작하며, 감지 시 OUT 단자에 +24V가 출력됩니다.'}</p>`;
  }
  if (c.type === 'axis') {
    h += field('P1 위치 (mm)', `<input type="number" min="0" max="300" data-p="p1" data-num value="${p.p1}">`) +
      field('P2 위치 (mm)', `<input type="number" min="0" max="300" data-p="p2" data-num value="${p.p2}">`) +
      field('P3 위치 (mm)', `<input type="number" min="0" max="300" data-p="p3" data-num value="${p.p3}">`) +
      field('이동 속도 (mm/s)', `<input type="number" min="10" max="500" data-p="spd" data-num value="${p.spd}">`) +
      `<p class="muted">• +24V/0V 전원 연결 필요<br>• HOME 입력 → 원점(0 mm)으로 복귀, ZRD 출력 ON<br>• P1~P3 입력(상승 에지) → 설정 위치로 이동, 도착하면 INP 출력 ON<br>• JOG+/JOG− 입력을 누르고 있는 동안 저속 이동<br>• 출력(ZRD·INP)은 ON 시 +24V를 내보냅니다 (PNP)</p>`;
  }
  if (c.type === 'thr') h += `<div class="btnrow"><button id="tTrip">트립 시험</button><button id="tReset">리셋</button></div><p class="muted">주회로(L→T)는 항상 연결됩니다. 정상 시 95–96 닫힘, 트립 시 97–98 닫힘.<br>전동기가 결상(2상) 상태로 2초 이상 운전되면 자동 트립됩니다.</p>`;
  if (c.type === 'mc') h += `<p class="muted">A1–A2 코일(DC 24V 조작)이 여자되면 주접점 L1→T1, L2→T2, L3→T3 과 보조 a접점(13-14, 43-44)이 닫히고, 보조 b접점(21-22, 31-32)이 열립니다.</p>`;
  if (c.type === 'im3') h += `<p class="muted">U·V·W 에 R·S·T 가 순서대로 들어오면 정회전, 두 상을 바꾸면 역회전합니다. 한 상이 빠지면 결상으로 기동하지 않습니다.</p>`;
  if (c.type === 'im6') h += `<p class="muted">U1·V1·W1 에 3상 공급.<br>• Y 결선: U2·V2·W2 를 한 점에 묶음<br>• Δ 결선: U1–W2, V1–U2, W1–V2 연결<br>Y 기동 후 Δ 운전으로 전환하세요.</p>`;
  if (c.type === 'dcm') h += `<p class="muted">M+ 에 +24V, M− 에 0V 이면 정회전, 반대면 역회전합니다.</p>`;
  if (c.type === 'cyl') h += `<p class="muted">A 포트 압력 + B 포트 배기 → 전진<br>B 포트 압력 + A 포트 배기 → 후진<br>센서를 로드 옆에 두면 위치를 감지합니다.</p>`;
  if (c.type === 'v52s') h += `<p class="muted">Y 여자: P→A, B→배기 / 비여자: P→B, A→배기<br>솔레노이드(노란 네모)를 누르면 수동 조작</p>`;
  if (c.type === 'v52d') h += `<p class="muted">Y1 → P→A (전진) / Y2 → P→B (후진)<br>신호가 꺼져도 위치 유지 (메모리)</p>`;
  if (c.type === 'relay') h += `<p class="muted">A1–A2 코일에 24V가 걸리면 4세트 접점이 모두 COM–NO로 전환됩니다.</p>`;
  if (c.type === 'conv') h += field('부품 공급', `<select data-p="feed"><option value="auto" ${p.feed === 'auto' ? 'selected' : ''}>자동 — 모터가 돌면 일정 간격으로 공급</option><option value="input" ${p.feed === 'input' ? 'selected' : ''}>공급 입력(공급+/−)이 켜질 때마다 1개</option></select>`) +
    field('자동 공급 간격 (초)', `<input type="number" min="1.5" max="10" step="0.1" data-p="gap" data-num value="${p.gap}">`) +
    `<button id="cvReset" style="width:100%">통계 · 벨트 비우기</button>
    <p class="muted">• M+/M− 에 24V → 벨트 이동, 푸셔+/− 에 24V → 푸셔 전진<br>• 부품 A(파랑)=양품, B(주황)=불량 — 순서 AABABBAB 반복<br>• S1: 입구 도착 · S2: 푸셔 위치 도착 · S3: 푸셔 위치에 불량 도착 (무전압 a접점, 감지 시 두 단자 연결)<br>• B 를 푸셔로 밀어내면 불량 배출, A 를 밀면 오배출, B 가 끝까지 가면 불량 유출로 집계됩니다</p>`;
  if (c.type === 'wh') h += field('입고품 자동 공급 간격 (초, 0 = 공급 안 함)', `<input type="number" min="0" max="60" step="1" data-p="gap" data-num value="${p.gap}">`) +
    `<button id="whReset" style="width:100%">창고 비우기 · 크레인 원위치</button>
    <p class="muted">• 이동+ 를 켜는 순간 PLC 의 D100(0=입출고대, 1~9=칸)으로 크레인이 이동<br>• 포크+ 를 켜는 순간 1초 동안 집기/놓기 (입출고대: 입고품 집기 · 출고품 내려놓기, 칸: 비어 있으면 놓기 · 차 있으면 집기)<br>• 출력 접점: 입고(입고대에 제품) · 준비(정지·포크 대기) · 적재(크레인에 제품)<br>• PLC 속성의 <b>자동 창고</b>에서 이 창고를 고르면 D101 현재 칸, D102 재고 수, D103 첫 빈 칸, D104 첫 재고 칸이 들어옵니다</p>`;
  if (c.type === 'tank') h += field('사용량 (%/초)', `<input type="number" min="0" max="8" step="0.5" data-p="use" data-num value="${p.use}">`) +
    field('시작 수위 (%)', `<input type="number" min="0" max="100" step="5" data-p="lv0" data-num value="${p.lv0}">`) +
    `<button id="tkReset" style="width:100%">수위를 시작 수위로</button>
    <p class="muted">• 펌프+/− 에 24V → 10%/초 급수, 배수+/− 에 24V → 6%/초 배수, 사용량만큼 항상 줄어듦<br>• L(≤20%)·H(≥80%) 는 무전압 a접점<br>• 수위 아날로그 값은 PLC 속성의 <b>아날로그 입력</b>에서 이 탱크를 고르면 D60(0~4000)으로 들어갑니다. <b>아날로그 출력</b>으로 고르면 D61(0~4000)이 펌프 세기가 됩니다.</p>`;
  const pick = (key, type, lbl) => {
    const list = comps.filter(x => x.type === type);
    return field(lbl, `<select data-p="${key}"><option value="">사용 안 함</option>${list.map(x => `<option ${p[key] === x.props.name ? 'selected' : ''}>${esc(x.props.name)}</option>`).join('')}</select>`);
  };
  if (c.type === 'plc') h += pick('ai', 'tank', '아날로그 입력 D60 ← 탱크 수위') + pick('ao', 'tank', '아날로그 출력 D61 → 탱크 펌프') + pick('bc', 'conv', '바코드 입력 D62 ← 컨베이어 (1 양품 · 2 불량)') + pick('wh', 'wh', '자동 창고 D100~D104 ↔ 창고');
  if (c.type === 'plc') h += `<button id="pLad" class="primary" style="width:100%">래더 편집기 열기</button>
    <p class="muted">• +24V/0V 전원 연결, RUN 상태에서 동작<br>• 입력 X 단자에 +24V → X 접점 ON<br>• 출력 COM에 +24V 연결 → ON 된 Y 단자로 +24V 출력<br>• 렁 ${p.prog.length}개</p>
    <button id="pGuide" style="width:100%">📘 래더 작성법 보기</button>`;
  if (isExtPlc(c)) {
    const mk = MAKERS[d.maker];
    const NOTES = {
      siemens: [`• 입력은 M 또는 DB 영역에만 씁니다 (I 는 실제 입력, Q 는 프로그램이 덮어써서 불가). 시작 주소부터 <b>2바이트(16비트)를 통째로</b> 쓰므로 그 2바이트는 다른 용도로 쓰지 마세요.<br>
          • DB 를 쓰려면 그 DB 의 <b>'최적화된 블록 액세스'를 해제</b>해야 합니다. M 영역은 그대로 됩니다.<br>• 출력은 기본 M20.0~ 을 읽습니다. Q0.0 처럼 실제 출력도 읽을 수 있지만,`, '사용법_지멘스.md'],
      omron: [`• 입력은 W·H·D 영역에만 씁니다 (CIO 는 실제 입출력과 겹쳐서 불가). PLC 프로그램은 입력 접점 대신 이 비트를 사용하세요.<br>
          • NJ/NX 는 이 주소에 AT 지정한 변수(예: AT %W10.00)를 만들어 사용합니다.<br>• 출력은 기본 W20.00~ 을 읽습니다. 100.00 처럼 실제 출력(CIO)도 읽을 수 있지만,`, '사용법_옴론.md'],
      mitsubishi: [`• 입력은 M·L·B 디바이스에만 씁니다 (X 는 실제 입력이 덮어써서 불가). PLC 프로그램은 X 대신 이 디바이스를 입력으로 사용하세요.<br>
          • 출력은 기본 M200~ 을 읽습니다. Y0 처럼 실제 출력도 읽을 수 있지만,`, '사용법_미쓰비시.md']
    }[d.maker];
    const chk = v => mk.valid(v, c.st.info) ? ` <span class="muted">(${esc(mk.range(v, c.st.info))})</span>` : '<span style="color:#dc2626"> ⚠ 잘못된 주소</span>';
    h += field('브리지 주소', `<input type="text" data-p="url" value="${esc(p.url)}">`) +
      field('입력 IN0~15 → PLC (쓰기)' + chk(p.inDev), `<input type="text" data-p="inDev" value="${esc(p.inDev)}" placeholder="${mk.init.inDev}">`) +
      field('PLC → 출력 OUT0~15 (읽기)' + chk(p.outDev), `<input type="text" data-p="outDev" value="${esc(p.outDev)}" placeholder="${mk.init.outDev}">`) +
      `<button id="mTest" style="width:100%">연결 테스트</button><p id="mTestR" class="muted"></p>
      <p class="muted">상태: <b>${{off: '대기', wait: '연결 중', ok: '연결됨', err: 'PLC 오류', nobridge: '브리지 없음'}[c.st.link] || '-'}</b>${c.st.err ? '<br>' + esc(c.st.err) : ''}</p>
      <div class="offbox">` + field('브리지가 없을 때 (통신 실패 시)', `<select data-p="offline">${[['off', '모든 출력 OFF (안전, 기본)'], ['hold', '마지막 출력 유지'], ['ladder', '내장 래더로 대신 운전']]
        .map(([v, t]) => `<option value="${v}" ${p.offline === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`) +
      ({off: `<p class="muted">브리지·PLC 와 통신이 끊기면 OUT0~15 를 모두 끕니다. 실린더·모터가 멈춘 상태로 안전하게 유지됩니다.</p>`,
        hold: `<p class="muted">통신이 끊기기 직전 PLC 출력을 그대로 유지합니다. 잠깐 끊겨도 동작이 이어지지만, <b>정지 신호도 전달되지 않으므로</b> 주의하세요.</p>`,
        ladder: `<p class="muted">브리지가 없으면 시뮬레이터의 내장 래더가 대신 제어합니다. 같은 배선 그대로 연습할 수 있고, 브리지가 연결되면 자동으로 실제 PLC 로 넘어갑니다.<br>
          <b>X0~15 = IN0~15, Y0~15 = OUT0~15</b> (M0~63, T0~15, C0~15 사용 가능)</p><button id="pLad" class="primary" style="width:100%">내장 래더 편집기 열기</button>`}[p.offline || 'off']) +
      `</div>
      <p class="muted">• +24V/0V 연결, 시뮬레이션 동작 중에만 통신합니다.<br>` + NOTES[0] +
      ` <b>PLC 출력 단자에 실제 장비가 연결되어 있으면 함께 움직이므로</b> 연습용 PLC 에서만 사용하세요.<br>• 실행 방법: bridge 폴더의 <b>${NOTES[1]}</b></p>
      <button id="pGuide" style="width:100%">📘 ${mk.label.replace(' 연동', '')} 설정법 · 래더 작성법 보기</button>`;
  }
  h += `<div style="margin-top:14px"><button class="danger" id="pDel">부품 삭제 (Delete)</button></div>`;
  box.innerHTML = h;
  box.querySelectorAll('[data-p]').forEach(inp => {
    inp.addEventListener(inp.type === 'range' ? 'input' : 'change', () => {
      let v = inp.value;
      if (inp.hasAttribute('data-num')) v = clamp(+v || 0, +inp.min, +inp.max);
      if (inp.dataset.p === 'name') v = v.trim() || p.name;
      p[inp.dataset.p] = v;
      if (inp.type === 'range') $('#pctv').textContent = v;
      if (inp.dataset.p === 'target' || inp.dataset.p === 'offline') renderProps();
      if (inp.dataset.p === 'offline') log(`${p.name}: 브리지가 없을 때 → ${inp.selectedOptions[0].textContent}`);
      save();
    });
  });
  $('#mRot').onclick = rotateSel; $('#mFlip').onclick = flipSel; $('#mDup').onclick = () => { copySel(); pasteClip(); };
  const q = id => box.querySelector(id);
  if (q('#cReset')) q('#cReset').onclick = () => { c.st.n = 0; };
  if (q('#whReset')) q('#whReset').onclick = () => { c.st = DEFS.wh.st(); log(`${p.name}: 창고를 비웠습니다`); };
  if (q('#tkReset')) q('#tkReset').onclick = () => { c.st.lv = +p.lv0 || 0; };
  if (q('#cvReset')) q('#cvReset').onclick = () => { c.st = DEFS.conv.st(); log(`${p.name}: 통계와 벨트를 비웠습니다`); };
  if (q('#pLad')) q('#pLad').onclick = () => openLadder(c.id);
  if (q('#pGuide')) q('#pGuide').onclick = () => openGuide(c.type === 'plc' ? 'patterns' : d.maker);
  if (q('#tTrip')) q('#tTrip').onclick = () => ctlDown(c, 'thrTrip');
  if (q('#tReset')) q('#tReset').onclick = () => ctlDown(c, 'thrReset');
  if (q('#mTest')) q('#mTest').onclick = () => {
    const out = q('#mTestR'); out.textContent = '확인 중…';
    const maker = d.maker, mk = MAKERS[maker];
    fetch(c.props.url.replace(/\/+$/, '') + '/status').then(r => r.json()).then(j => {
      const e = j.stats && j.stats.last_error, pm = j.plc && j.plc.maker;
      if (pm && pm !== maker) { out.innerHTML = `⚠ 이 주소의 브리지는 <b>${esc(MAKERS[pm] ? MAKERS[pm].label : pm)}</b> 용입니다. 브리지 주소를 확인하세요 (미쓰비시 8790, 지멘스 8791, 옴론 8792).`; return; }
      out.innerHTML = `✅ 브리지 v${esc(j.version)} 실행 중 → PLC ${esc(mk.where(j.plc))}` + (e ? `<br>⚠ 최근 PLC 오류: ${esc(e)}` : '');
    }).catch(() => { out.innerHTML = `❌ 브리지에 연결할 수 없습니다. bridge 폴더의 run_${maker}_bridge.bat (실물 없이 시험: run_${maker}_virtual_test.bat)을 먼저 실행하세요.`; });
  };
  $('#pDel').onclick = deleteSel;
}

/* =========================================================
   래더 편집기
   ========================================================= */
let ladderId = null, devSig = '', chalId = '', chalRes = null;
const ldLim = () => devLimOf(byId[ladderId]);
const OPS = Object.keys(COIL_OPS);
const needK = coil => (coil.op || 'OUT') === 'OUT' && /^[TC]/i.test(coil.d);
const CT_SYM = {NO: '─┤ ├─', NC: '─┤/├─', P: '─┤↑├─', F: '─┤↓├─'};
const ARG_LBL = {s: 'S', s2: 'S2', d: 'D'};
function openLadder(id) { ladderId = id; $('#ladder').classList.add('open'); renderLadder(); }
function closeLadder() { ladderId = null; $('#ladder').classList.remove('open'); }
const cmtOf = d => { const c = byId[ladderId], k = String(d || '').toUpperCase(); return (c && c.props.cmt && c.props.cmt[k]) || (parseDev(k) && parseDev(k).sp ? SPECIAL_M[parseDev(k).n] : ''); };
function ctHTML(ct, ci, ii) {
  const lim = ldLim(), t = CT_TYPES[ct.t] ? ct.t : 'NO', cmp = t === 'CMP';
  const typeSel = `<select data-f="t">${Object.entries(CT_TYPES).map(([v, n]) => `<option value="${v}" ${t === v ? 'selected' : ''}>${{NO: 'a', NC: 'b', P: '↑', F: '↓', CMP: '비교'}[v]}</option>`).join('')}</select>`;
  const body = cmp
    ? `<div class="sym">[ ${esc(ct.a || '')} ${esc(ct.op || '=')} ${esc(ct.b || '')} ]</div><div class="row">${typeSel}
      <input data-f="a" value="${esc(ct.a || '')}" class="${parseWord(ct.a, lim) ? '' : 'bad'}" spellcheck="false" placeholder="D0">
      <select data-f="op">${CMP_OPS.map(o => `<option ${(ct.op || '=') === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
      <input data-f="b" value="${esc(ct.b || '')}" class="${parseWord(ct.b, lim) ? '' : 'bad'}" spellcheck="false" placeholder="K10"></div>`
    : `<div class="sym">${CT_SYM[t]}</div><div class="row">${typeSel}
      <input data-f="d" value="${esc(ct.d)}" class="${contactOk(ct, lim) ? '' : 'bad'}" spellcheck="false"></div>`;
  const cm = cmp ? '' : cmtOf(ct.d);
  return `<div class="ct ${cmp ? 'cmp' : ''}" data-c="${ci}" data-i="${ii}">${body}${cm ? `<div class="cmt">${esc(cm)}</div>` : ''}
    <button class="x" data-a="delCt" title="접점 삭제">×</button></div>`;
}
function coilHTML(r) {
  const lim = ldLim(), op = COIL_OPS[r.coil.op] ? r.coil.op : 'OUT', def = COIL_OPS[op];
  const args = def.args.map(a => a === 'd'
    ? `<input data-f="cd" value="${esc(r.coil.d || '')}" class="${coilOk(r.coil, lim) ? '' : 'bad'}" spellcheck="false" title="D">`
    : `<input data-f="${a}" value="${esc(r.coil[a] || '')}" class="${parseWord(r.coil[a], lim) ? '' : 'bad'}" spellcheck="false" placeholder="${a === 's' ? 'K1' : 'D0'}" title="${ARG_LBL[a]}">`).join('');
  const word = isWordOp(op), cm = cmtOf(r.coil.d);
  return `<div class="coil ${word ? 'fn' : ''}"><div class="sym">${word ? '[ ' + op + ' ]' : '─(&nbsp;&nbsp;)─'}</div><div class="row">
    <select data-f="op">${OPS.map(o => `<option ${op === o ? 'selected' : ''}>${o}</option>`).join('')}</select>${args}
    <span class="kf ${needK(r.coil) ? '' : 'hide'}">K<input data-f="k" type="number" min="1" max="32767" value="${r.coil.k || 10}"></span></div>
    ${cm ? `<div class="cmt">${esc(cm)}</div>` : ''}</div>`;
}
function renderLadder() {
  const c = byId[ladderId]; if (!c) return closeLadder();
  $('#ldTitle').textContent = isExtPlc(c) ? `${c.props.name} 내장 래더 (브리지 없을 때)` : `${c.props.name} 래더 프로그램`;
  const prog = c.props.prog;
  $('#ldScan').value = c.props.scanMs || 10;
  $('#ldBody').innerHTML = chalHTML() + (prog.map((r, ri) => `<div class="rung" data-r="${ri}"><div class="rnum">${ri}</div><div class="rail"></div>
    <div class="rbody">
      ${r.cols.map((col, ci) => `<div class="col ${col.length > 1 ? 'par' : ''}">${col.map((ct, ii) => ctHTML(ct, ci, ii)).join('')}<button class="or" data-a="addOr" data-c="${ci}">+ OR</button></div>`).join('')}
      <button class="ser" data-a="addSer">+ 접점</button><div class="grow"></div>${coilHTML(r)}
    </div><div class="rail"></div>
    <div class="rctl"><button data-a="up" title="위로">↑</button><button data-a="down" title="아래로">↓</button><button data-a="dupR" title="렁 복제">⧉</button><button data-a="delR" title="렁 삭제">🗑</button></div></div>`).join('')
    || '<p class="muted">프로그램이 비어 있습니다. 아래 “+ 렁 추가”를 누르세요.</p>');
  devSig = '';
  updateLadderMon();
}
/* ---------- 챌린지 (요구사항 자동 채점) ---------- */
function chalHTML() {
  const ch = CHALLENGES.find(x => x.id === chalId);
  if (!ch) return '';
  const io = ch.io.map(([d, t]) => `<span class="iochip"><b>${esc(d)}</b> ${esc(t)}</span>`).join('');
  const res = chalRes ? `<div class="chres ${chalRes.ok ? 'pass' : 'fail'}"><b>${chalRes.ok ? '✅ 모든 요구사항 통과!' : `❌ ${chalRes.res.filter(r => !r.ok).length}개 항목 실패`}</b>
    <ol>${chalRes.res.map(r => `<li class="${r.ok ? 'ok' : 'ng'}">${r.ok ? '✔' : '✘'} ${esc(r.note)}${r.ok ? '' : ` — <span>${esc(r.why)}</span>`}</li>`).join('')}</ol></div>` : '';
  return `<div class="chal"><div class="chhead"><b>🎯 ${esc(ch.t)}</b><span class="lv">${esc(ch.lv)}</span>
    <button class="pri" data-a="chRun">요구사항 확인</button><button data-a="chSol">정답 불러오기</button><button data-a="chIO">코멘트 채우기</button><button data-a="chClose">✕</button></div>
    <p>${esc(ch.goal)}</p><div>${io}</div>${res}</div>`;
}
function runChal() {
  const c = byId[ladderId], ch = CHALLENGES.find(x => x.id === chalId); if (!c || !ch) return;
  chalRes = runChallenge(c.props.prog, ch, clamp(+c.props.scanMs || 10, 1, 200));
  log(`채점 ${ch.t}: ${chalRes.ok ? '통과' : '실패 ' + chalRes.res.filter(r => !r.ok).length + '항목'}`, !chalRes.ok);
  if (chalRes.ok) { const done = loadDone(); done[ch.id] = 1; try { localStorage.setItem(DONE_KEY, JSON.stringify(done)); } catch (e) {} fillChalSel(); }
  renderLadder();
}
const DONE_KEY = 'plcChallengeDone';
const loadDone = () => { try { return JSON.parse(localStorage.getItem(DONE_KEY)) || {}; } catch (e) { return {}; } };
function fillChalSel() {
  const done = loadDone();
  $('#ldChal').innerHTML = `<option value="">🎯 채점 과제 선택 (${Object.keys(done).length}/${CHALLENGES.length} 통과)</option>` +
    CHALLENGES.map(ch => `<option value="${ch.id}" ${ch.id === chalId ? 'selected' : ''}>${done[ch.id] ? '✅ ' : ''}${esc(ch.t)}</option>`).join('');
}
/* ---------- 니모닉 보기 ---------- */
function showIL() {
  const c = byId[ladderId]; if (!c) return;
  $('#ilText').value = toIL(c.props.prog);
  $('#ilBox').classList.add('open');
}
function updateLadderMon() {
  const c = byId[ladderId]; if (!c || (c.type !== 'plc' && !isExtPlc(c))) return closeLadder();
  const ext = isExtPlc(c);
  const s = c.st, mon = s.mon;
  $('#ldBody').querySelectorAll('.rung').forEach(el => {
    const m = mon && mon[+el.dataset.r];
    el.querySelectorAll('.ct').forEach(ct => { const col = m && m.cm[+ct.dataset.c]; ct.classList.toggle('on', !!(col && col[+ct.dataset.i])); });
    el.querySelector('.coil').classList.toggle('on', !!(m && m.pwr));
    el.querySelector('.rbody').classList.toggle('on', !!(m && m.pwr));
  });
  const live = ext ? s.src === 'ladder' : s.run;
  const stat = !s.pw ? '⚠ 전원 없음 (+24V/0V 단자 연결 필요)' : !running ? '시뮬레이션 정지됨'
    : !ext ? (s.run ? (s.pause ? '⏸ 일시정지 — [1스캔] 으로 한 스캔씩 실행' : '● RUN — 실행 중') : '■ STOP')
    : c.props.offline !== 'ladder' ? '⚠ 이 모듈의 "브리지가 없을 때" 설정이 [내장 래더로 대신 운전] 이 아닙니다'
    : s.src === 'ladder' ? (s.pause ? '⏸ 내장 래더 일시정지' : '● 브리지 없음 → 내장 래더 실행 중') : s.src === 'plc' ? '실제 PLC 가 제어 중 (브리지 연결됨) — 내장 래더는 대기' : '대기 (브리지 연결 시도 중)';
  const fz = s.force || {};
  const chips = (pre, arr, cls, forceable) => arr.map((v, i) => {
    const k = pre + i, f = k in fz;
    return `<span class="dev ${cls} ${v ? 'on' : ''} ${f ? 'forced' : ''} ${forceable ? 'fx' : ''}" ${forceable ? `data-force="${k}"` : ''} title="${esc(cmtOf(k) || k)}${forceable ? ' — 클릭: 강제 ON → 강제 OFF → 해제' : ''}">${k}${f ? (fz[k] ? '⇧' : '⇩') : ''}</span>`;
  }).join('');
  const used = new Set(c.props.prog.flatMap(r => [r.coil.d, r.coil.s, r.coil.s2, ...r.cols.flat().flatMap(x => [x.d, x.a, x.b])]).filter(Boolean).map(d => String(d).toUpperCase()));
  const mUsed = (s.m || []).map((v, i) => [v, i]).filter(([, i]) => used.has('M' + i));
  const spUsed = Object.keys(SPECIAL_M).filter(n => used.has('M' + n));
  const dUsed = (s.d || []).map((v, i) => [v, i]).filter(([v, i]) => v || used.has('D' + i));
  const html = `<div><b>입력 X</b> <span class="muted">(클릭 = 강제)</span><br>${chips('X', s.x, '', true)}</div><div style="margin-top:6px"><b>출력 Y</b><br>${chips('Y', s.y, 'devY')}</div>
    ${mUsed.length || spUsed.length ? `<div style="margin-top:6px"><b>내부 릴레이 M</b><br>${mUsed.map(([v, i]) => `<span class="dev ${v ? 'on' : ''}" title="${esc(cmtOf('M' + i))}">M${i}</span>`).join('')}${spUsed.map(n => `<span class="dev sp" title="${SPECIAL_M[n]}">M${n}</span>`).join('')}</div>` : ''}
    ${Object.keys(s.tm).length ? `<div style="margin-top:6px"><b>타이머</b><br>${Object.entries(s.tm).map(([n, t]) => `<span class="dev ${t.done ? 'on' : ''}">T${n} ${(t.acc / 10).toFixed(1)}/${(t.k / 10).toFixed(1)}s</span>`).join('')}</div>` : ''}
    ${Object.keys(s.cn).length ? `<div style="margin-top:6px"><b>카운터</b><br>${Object.entries(s.cn).map(([n, q]) => `<span class="dev ${q.done ? 'on' : ''}">C${n} ${q.n}/${q.k}</span>`).join('')}</div>` : ''}
    ${dUsed.length ? `<div style="margin-top:6px"><b>데이터 D</b><br>${dUsed.map(([v, i]) => `<span class="dev dw" title="${esc(cmtOf('D' + i))}">D${i}=${v}</span>`).join('')}</div>` : ''}
    <div style="margin-top:8px" class="muted">스캔 ${s.scans || 0}회 · ${s.scanMs != null ? s.scanMs.toFixed(3) + ' ms/스캔' : '-'}</div>`;
  const sig = stat + html + c.props.run + !!s.pause;
  if (sig === devSig) return;
  devSig = sig;
  $('#ldStat').textContent = stat;
  $('#ldDev').innerHTML = html;
  const rb = $('#ldRun'); rb.style.display = ext ? 'none' : '';
  rb.textContent = c.props.run ? 'RUN → STOP' : 'STOP → RUN'; rb.className = c.props.run ? 'on' : 'off';
  const pb = $('#ldPause'); pb.textContent = s.pause ? '▶ 계속' : '⏸ 일시정지'; pb.classList.toggle('on', !!s.pause);
  $('#ldStep').disabled = !(s.pause && live);
}
function renderCmt() {
  const c = byId[ladderId]; if (!c) return;
  const cmt = c.props.cmt || {};
  const used = [...new Set(c.props.prog.flatMap(r => [r.coil.d, r.coil.s, r.coil.s2, ...r.cols.flat().flatMap(x => [x.d, x.a, x.b])])
    .filter(Boolean).map(d => String(d).toUpperCase()).filter(d => parseDev(d, ldLim()) && !parseDev(d, ldLim()).sp))];
  const order = d => 'XYMTCD'.indexOf(d[0]) * 1e5 + +d.slice(1);
  used.sort((a, b) => order(a) - order(b));
  $('#ldCmt').innerHTML = used.length ? used.map(d => `<div class="cmrow"><code>${d}</code><input data-cmt="${d}" value="${esc(cmt[d] || '')}" placeholder="설명" maxlength="16"></div>`).join('')
    : '<p class="muted">래더에 사용한 디바이스가 여기에 표시됩니다.</p>';
}
function initLadder() {
  $('#ldClose').onclick = closeLadder;
  $('#ldRun').onclick = () => { const c = byId[ladderId]; if (c) { c.props.run = !c.props.run; log(`${c.props.name} ${c.props.run ? 'RUN' : 'STOP'}`); save(); } };
  $('#ldPause').onclick = () => { const c = byId[ladderId]; if (c) { c.st.pause = !c.st.pause; c.st.acc = 0; log(`${c.props.name} ${c.st.pause ? '일시정지 (1스캔 실행 가능)' : '연속 실행'}`); } };
  $('#ldStep').onclick = () => { const c = byId[ladderId]; if (c) c.st.stepReq = (c.st.stepReq || 0) + 1; };
  $('#ldScan').onchange = e => { const c = byId[ladderId]; if (c) { c.props.scanMs = clamp(Math.round(+e.target.value) || 10, 1, 200); e.target.value = c.props.scanMs; save(); } };
  $('#ldIL').onclick = showIL;
  $('#ilClose').onclick = () => $('#ilBox').classList.remove('open');
  $('#ilCopy').onclick = () => { const t = $('#ilText'); t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand('copy'); } toast('니모닉을 복사했습니다'); };
  $('#ldRef').onclick = () => openGuide('ref');
  $('#ldCmtBtn').onclick = () => { const p = $('#ldCmtPane'); p.classList.toggle('hide'); if (!p.classList.contains('hide')) renderCmt(); };
  $('#ldCmt').addEventListener('change', e => {
    const c = byId[ladderId], k = e.target.dataset.cmt; if (!c || !k) return;
    c.props.cmt = c.props.cmt || {};
    if (e.target.value.trim()) c.props.cmt[k] = e.target.value.trim(); else delete c.props.cmt[k];
    renderLadder(); save();
  });
  $('#ldDev').addEventListener('click', e => {
    const el = e.target.closest('[data-force]'), c = byId[ladderId]; if (!el || !c) return;
    const k = el.dataset.force, f = c.st.force = c.st.force || {};
    if (!(k in f)) f[k] = true; else if (f[k]) f[k] = false; else delete f[k];
    log(`${c.props.name} ${k} ${k in f ? (f[k] ? '강제 ON' : '강제 OFF') : '강제 해제'}`);
    devSig = ''; updateLadderMon();
  });
  fillChalSel();
  $('#ldChal').onchange = e => { chalId = e.target.value; chalRes = null; renderLadder(); $('#ldBody').scrollTop = 0; };
  $('#ldAdd').onclick = () => { const c = byId[ladderId]; if (!c) return; c.props.prog.push({cols: [[{t: 'NO', d: 'X0'}]], coil: {op: 'OUT', d: 'Y0', k: 10}}); renderLadder(); save(); $('#ldBody').scrollTop = 1e6; };
  $('#ldClear').onclick = () => { const c = byId[ladderId]; if (c && confirm('래더 프로그램을 모두 지울까요?')) { c.props.prog = []; renderLadder(); save(); } };
  $('#ldBody').addEventListener('change', e => {
    const f = e.target.dataset.f, c = byId[ladderId]; if (!f || !c) return;
    const rEl = e.target.closest('.rung'); if (!rEl) return;
    const r = c.props.prog[+rEl.dataset.r], ctEl = e.target.closest('.ct'), v = e.target.value, up = String(v).trim().toUpperCase();
    if (ctEl) {
      const o = r.cols[+ctEl.dataset.c][+ctEl.dataset.i];
      if (f === 't') { o.t = v; if (v === 'CMP') { o.op = o.op || '>='; o.a = o.a || 'D0'; o.b = o.b || 'K10'; } else if (!o.d) o.d = 'X0'; }
      if (f === 'd') o.d = up;
      if (f === 'a' || f === 'b') o[f] = up;
      if (f === 'op') o.op = v;
    } else {
      if (f === 'op') {
        r.coil.op = v;
        const def = COIL_OPS[v];
        if (!def.bit && !/^D\d/.test(r.coil.d || '')) r.coil.d = 'D0';
        if (def.bit && /^D/.test(r.coil.d || '') && v !== 'RST') r.coil.d = 'Y0';
        if (def.args.includes('s') && !r.coil.s) r.coil.s = 'K1';
        if (def.args.includes('s2') && !r.coil.s2) r.coil.s2 = 'K1';
      }
      if (f === 'cd') r.coil.d = up;
      if (f === 's' || f === 's2') r.coil[f] = up;
      if (f === 'k') r.coil.k = clamp(Math.round(+v) || 1, 1, 32767);
    }
    chalRes = null;
    renderLadder(); save();
    if (!$('#ldCmtPane').classList.contains('hide')) renderCmt();
  });
  $('#ldBody').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'), c = byId[ladderId]; if (!b || !c) return;
    const a = b.dataset.a;
    if (a.startsWith('ch')) {
      const ch = CHALLENGES.find(x => x.id === chalId);
      if (a === 'chRun') return runChal();
      if (a === 'chClose') { chalId = ''; chalRes = null; fillChalSel(); return renderLadder(); }
      if (a === 'chSol' && ch && (!c.props.prog.length || confirm('현재 래더를 정답 프로그램으로 바꿀까요?'))) { c.props.prog = JSON.parse(JSON.stringify(ch.sol)); chalRes = null; log(`정답 불러오기: ${ch.t}`); }
      if (a === 'chIO' && ch) {
        c.props.cmt = c.props.cmt || {};
        for (const [d, t] of ch.io) { const m = /^([A-Z])(\d+)~[A-Z]?(\d+)$/.exec(d); if (m) for (let i = +m[2]; i <= +m[3]; i++) c.props.cmt[m[1] + i] = t; else c.props.cmt[d] = t; }
        toast('과제의 입출력 설명을 디바이스 코멘트로 넣었습니다');
      }
      renderLadder(); save(); return;
    }
    const prog = c.props.prog, ri = +b.closest('.rung').dataset.r, r = prog[ri];
    switch (a) {
      case 'addOr': r.cols[+b.dataset.c].push({t: 'NO', d: 'X0'}); break;
      case 'addSer': r.cols.push([{t: 'NO', d: 'X0'}]); break;
      case 'delCt': { const ct = b.closest('.ct'), ci = +ct.dataset.c; r.cols[ci].splice(+ct.dataset.i, 1); if (!r.cols[ci].length) r.cols.splice(ci, 1); break; }
      case 'up': if (ri > 0) [prog[ri - 1], prog[ri]] = [prog[ri], prog[ri - 1]]; break;
      case 'down': if (ri < prog.length - 1) [prog[ri + 1], prog[ri]] = [prog[ri], prog[ri + 1]]; break;
      case 'dupR': prog.splice(ri + 1, 0, JSON.parse(JSON.stringify(r))); break;
      case 'delR': prog.splice(ri, 1); break;
    }
    chalRes = null;
    renderLadder(); save();
    if (!$('#ldCmtPane').classList.contains('hide')) renderCmt();
  });
}

/* =========================================================
   실습 과제
   ========================================================= */
const BASE = [['su', 'service', 40, 230], ['di', 'dist', 40, 430], ['cy', 'cyl', 330, 60, {name: 'A'}], ['pw', 'power', 760, 40]];
const AIR_S = [['su.out', 'di.p0'], ['di.p1', 'v.P'], ['v.A', 'cy.A'], ['v.B', 'cy.B']];
const LS2 = [['l0', 'ls', 480, -80], ['l1', 'ls', 580, 170]];
const EXS = [
  {
    cat: '전기 공압', t: '1. 직접 제어 (편측 솔레노이드)',
    goal: 'PB1을 누르고 있는 동안 실린더 A가 전진하고, 손을 떼면 후진하도록 구성하세요.',
    steps: ['서비스 유닛 OUT → 분배기 → 밸브 P', '밸브 A → 실린더 A, 밸브 B → 실린더 B', '+24V → PB1 a접점 → 솔레노이드 Y → 0V'],
    comps: [...BASE, ['v', 'v52s', 360, 230], ['pb', 'pb', 920, 40]],
    links: [...AIR_S, ['pw.p0', 'pb.b1no1'], ['pb.b1no2', 'v.ya'], ['v.yb', 'pw.n0']]
  },
  {
    cat: '전기 공압', t: '2. 자기유지 회로 (릴레이)',
    goal: 'PB1(시작)을 한 번 누르면 전진 상태를 유지하고, PB2(정지)를 누르면 후진하도록 구성하세요. 동작 중에는 램프가 켜집니다.',
    steps: ['+24V → PB2 b접점 → PB1 a접점 → K1 코일 A1, A2 → 0V', 'PB2 b접점 출구 → K1 COM1, K1 NO1 → K1 A1 (자기유지)', '+24V → K1 COM2 → NO2 → 솔레노이드 Y 및 램프 → 0V'],
    comps: [...BASE, ['v', 'v52s', 360, 230], ['pb', 'pb', 920, 40], ['k1', 'relay', 760, 240, {name: 'K1'}], ['lp', 'lamp', 1000, 240, {color: 'green'}]],
    links: [...AIR_S, ['pw.p0', 'pb.b2nc1'], ['pb.b2nc2', 'pb.b1no1'], ['pb.b1no2', 'k1.a1'], ['k1.a2', 'pw.n0'],
      ['pb.b2nc2', 'k1.c1'], ['k1.no1', 'k1.a1'], ['pw.p1', 'k1.c2'], ['k1.no2', 'v.ya'], ['v.yb', 'pw.n1'], ['k1.no2', 'lp.l1'], ['lp.l2', 'pw.n2']]
  },
  {
    cat: '전기 공압', t: '3. 양측 솔레노이드 (메모리 밸브)',
    goal: 'PB1을 잠깐 누르면 전진, PB2를 잠깐 누르면 후진하도록 구성하세요. 손을 떼도 위치가 유지되는지 확인하세요.',
    steps: ['공압 배관은 과제 1과 동일 (밸브만 양측형)', '+24V → PB1 a접점 → Y1 → 0V', '+24V → PB2 a접점 → Y2 → 0V'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40]],
    links: [...AIR_S, ['pw.p0', 'pb.b1no1'], ['pb.b1no2', 'v.y1a'], ['v.y1b', 'pw.n0'], ['pw.p1', 'pb.b2no1'], ['pb.b2no2', 'v.y2a'], ['v.y2b', 'pw.n1']]
  },
  {
    cat: '전기 공압', t: '4. 리미트 스위치 1사이클 + 속도 제어',
    goal: '후진단(A0)에서 PB1을 누르면 전진하고, 전진단(A1)에 닿으면 자동 후진하도록 구성하세요. 스피드 컨트롤러로 속도를 조절해 보세요. 리미트 스위치는 실린더 로드 옆에 놓으면 위치를 감지합니다.',
    steps: ['밸브 B → 스피드 컨트롤러 → 실린더 B', '+24V → PB1 a접점 → LS A0 (COM→NO) → Y1 → 0V', '+24V → LS A1 (COM→NO) → Y2 → 0V'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['sc', 'speed', 600, 330, {pct: 30}], ...LS2],
    links: [['su.out', 'di.p0'], ['di.p1', 'v.P'], ['v.A', 'cy.A'], ['v.B', 'sc.in'], ['sc.out', 'cy.B'],
      ['pw.p0', 'pb.b1no1'], ['pb.b1no2', 'l0.com'], ['l0.no', 'v.y1a'], ['v.y1b', 'pw.n0'], ['pw.p1', 'l1.com'], ['l1.no', 'v.y2a'], ['v.y2b', 'pw.n1']]
  },
  {
    cat: '전기 공압', t: '5. 타이머 지연 후진',
    goal: 'PB1을 누르면 전진하고, 전진단(A1)에서 2초 머문 뒤 자동으로 후진하도록 구성하세요.',
    steps: ['+24V → PB1 a접점 → LS A0 → Y1 → 0V', '+24V → LS A1 → 타이머 T1 코일 → 0V', '+24V → T1 COM → NO → Y2 → 0V'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['t1', 'timer', 760, 240, {name: 'T1', sec: 2}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'pb.b1no1'], ['pb.b1no2', 'l0.com'], ['l0.no', 'v.y1a'], ['v.y1b', 'pw.n0'],
      ['pw.p1', 'l1.com'], ['l1.no', 't1.a1'], ['t1.a2', 'pw.n1'], ['pw.p2', 't1.com'], ['t1.no', 'v.y2a'], ['v.y2b', 'pw.n2']]
  },
  {
    cat: '전기 공압', t: '6. 연속 왕복 + 동작 표시등',
    goal: '유지형 스위치를 ON 하는 동안 계속 왕복하고, OFF 하면 후진단에서 멈추도록 구성하세요. ON 중에는 램프가 켜집니다.',
    steps: ['+24V → SW COM → NO → LS A0 → Y1 → 0V', '+24V → LS A1 → Y2 → 0V', 'SW NO → 램프 → 0V'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['sw', 'tog', 920, 40], ['lp', 'lamp', 760, 240, {color: 'yellow'}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'sw.com'], ['sw.no', 'l0.com'], ['l0.no', 'v.y1a'], ['v.y1b', 'pw.n0'],
      ['pw.p1', 'l1.com'], ['l1.no', 'v.y2a'], ['v.y2b', 'pw.n1'], ['sw.no', 'lp.l1'], ['lp.l2', 'pw.n2']]
  },
  {
    cat: '전기 공압', t: '7. 카운터로 3회 왕복 후 정지',
    goal: '스위치를 ON 하면 3회 왕복한 뒤 자동으로 멈추고 부저가 울리도록 구성하세요. PB1을 누르면 카운터가 리셋됩니다.',
    steps: ['+24V → SW COM → NO → C1 COM → NC → LS A0 → Y1 → 0V', '+24V → LS A1 → Y2 → 0V,  LS A1 NO → C1 CNT → 0V',
      'C1 NO → 릴레이 K1 코일 → 0V,  +24V → K1 COM1 → NO1 → 부저 → 0V', '+24V → PB1 a접점 → C1 RST → 0V'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['sw', 'tog', 920, 40], ['pb', 'pb', 1050, 40], ['c1', 'counter', 760, 240, {name: 'C1', preset: 3}],
      ['k1', 'relay', 970, 240, {name: 'K1'}], ['lp', 'lamp', 760, 440, {color: 'red'}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'sw.com'], ['sw.no', 'c1.com'], ['c1.nc', 'l0.com'], ['l0.no', 'v.y1a'], ['v.y1b', 'pw.n0'],
      ['pw.p1', 'l1.com'], ['l1.no', 'v.y2a'], ['v.y2b', 'pw.n1'], ['l1.no', 'c1.ca'], ['c1.cb', 'pw.n1'],
      ['c1.no', 'k1.a1'], ['k1.a2', 'pw.n3'], ['pw.p3', 'k1.c1'], ['k1.no1', 'lp.z1'], ['lp.z2', 'pw.n3'],
      ['pw.p2', 'pb.b1no1'], ['pb.b1no2', 'c1.ra'], ['c1.rb', 'pw.n2']]
  },
  {
    cat: 'PLC', t: '8. PLC 래더 – 연속 왕복 제어',
    goal: 'PB1(시작)을 누르면 연속 왕복하고, 전진단에서 1초 머문 뒤 후진합니다. PB2(정지)를 누르면 후진단에서 멈춥니다. 결선 후 “래더 편집”에서 프로그램을 작성하세요.',
    steps: ['+24V → PLC +24V, 0V → PLC 0V, +24V → PLC 출력 COM', '입력: PB1 → X0, PB2 → X1, LS A0 → X2, LS A1 → X3 (공통단 +24V)',
      '출력: Y0 → Y1(전진), Y1 → Y2(후진), 솔레노이드 반대쪽 → 0V', '렁0: [X0 OR M0] AND [X1 b접점] → OUT M0', '렁1: [M0] AND [X2] → OUT Y0',
      '렁2: [X3] → OUT T0 K10', '렁3: [T0] → OUT Y1'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['plc', 'plc', 760, 240, {prog: []}], ...LS2],
    sol: {plc: {prog: [
      {cols: [[{t: 'NO', d: 'X0'}, {t: 'NO', d: 'M0'}], [{t: 'NC', d: 'X1'}]], coil: {op: 'OUT', d: 'M0', k: 10}},
      {cols: [[{t: 'NO', d: 'M0'}], [{t: 'NO', d: 'X2'}]], coil: {op: 'OUT', d: 'Y0', k: 10}},
      {cols: [[{t: 'NO', d: 'X3'}]], coil: {op: 'OUT', d: 'T0', k: 10}},
      {cols: [[{t: 'NO', d: 'T0'}]], coil: {op: 'OUT', d: 'Y1', k: 10}}]}},
    links: [...AIR_S, ['pw.p0', 'plc.pv'], ['pw.n0', 'plc.pg'], ['pw.p3', 'plc.com'],
      ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b1no2', 'plc.x0'], ['pb.b2no2', 'plc.x1'],
      ['pw.p2', 'l0.com'], ['l0.com', 'l1.com'], ['l0.no', 'plc.x2'], ['l1.no', 'plc.x3'],
      ['plc.y0', 'v.y1a'], ['v.y1b', 'pw.n1'], ['plc.y1', 'v.y2a'], ['v.y2b', 'pw.n2']]
  },
  {
    cat: 'PLC', t: '9. PLC 컨베이어 불량 분류 (센서·푸셔·카운트)',
    goal: 'PB1(시작)으로 컨베이어를 돌리고 PB2(정지)로 멈춥니다. 푸셔 위치(S2)에 불량 B(S3)가 오면 푸셔를 0.5초 내밀어 불량함으로 보내고, 입구 센서(S1)로 투입 수량을 D0 에 셉니다. 래더 편집기의 🎯 채점 과제 “11. 컨베이어 불량 분류” 로 프로그램을 먼저 검사해 볼 수 있습니다.',
    steps: ['+24V → PLC +24V, 0V → PLC 0V, +24V → PLC 출력 COM', '입력: PB1 → X0, PB2 → X1 (공통 +24V)',
      '센서: +24V → S1·S2·S3 한쪽 단자, 다른 쪽 → X2(S1) · X3(S2) · X4(S3)', '출력: Y0 → 컨베이어 M+, Y1 → 푸셔+, M−·푸셔− → 0V',
      '렁: [X0 OR M0] AND [X1 b] → M0 / M0 → Y0', '[X3 AND X4] → M2 / [M2 OR M1] AND [T1 b] → M1 / M1 → OUT T1 K5 / M1 → Y1', '[X2 ↑] → INCP D0 (투입 수량)'],
    comps: [['pw', 'power', 40, 40], ['pb', 'pb', 220, 40], ['plc', 'plc', 520, 40, {prog: [], bc: 'CV1'}], ['cv', 'conv', 160, 300]],
    sol: {plc: {prog: CHALLENGES.find(x => x.id === 'conveyor').sol, cmt: {X0: '시작', X1: '정지', X2: 'S1 입구', X3: 'S2 위치', X4: 'S3 불량', Y0: '컨베이어', Y1: '푸셔', M0: '운전 중', M1: '푸셔 동작', M2: '불량 도착', T1: '푸셔 시간', D0: '투입 수량'}}},
    links: [['pw.p0', 'plc.pv'], ['pw.n0', 'plc.pg'], ['pw.p3', 'plc.com'],
      ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b1no2', 'plc.x0'], ['pb.b2no2', 'plc.x1'],
      ['pw.p2', 'cv.s1a'], ['cv.s1a', 'cv.s2a'], ['cv.s2a', 'cv.s3a'], ['cv.s1b', 'plc.x2'], ['cv.s2b', 'plc.x3'], ['cv.s3b', 'plc.x4'],
      ['plc.y0', 'cv.ma'], ['cv.mb', 'pw.n1'], ['plc.y1', 'cv.pa'], ['cv.pb', 'pw.n2']]
  },
  {
    cat: 'PLC', t: '10. PLC 수위 제어 (스위치 + 아날로그)',
    goal: '탱크의 L 스위치가 켜지면 펌프를 돌리고 H 스위치가 켜지면 멈춰 수위를 20~80% 로 유지합니다. 아날로그 수위 D60 이 3800(95%) 이상이면 Y1 경보를 켭니다. 래더 편집기의 🎯 “12. 수위 ON/OFF”, “13. 아날로그 수위” 과제로 연습해 보세요.',
    steps: ['+24V → PLC +24V, 0V → PLC 0V, +24V → PLC 출력 COM', '+24V → 탱크 L·H 한쪽 단자, 다른 쪽 → X0(L) · X1(H)', 'Y0 → 탱크 펌프+, 펌프− → 0V',
      'PLC 속성 → 아날로그 입력 D60 ← TK1 선택', '렁: [X0 OR Y0] AND [X1 b] → Y0', '[D60 >= K3800] → Y1 (모니터의 데이터 D 에서 D60 확인)'],
    comps: [['pw', 'power', 40, 40], ['plc', 'plc', 240, 40, {prog: [], ai: 'TK1'}], ['tk', 'tank', 600, 40, {use: 4, lv0: 50}]],
    sol: {plc: {prog: [...CHALLENGES.find(x => x.id === 'level-onoff').sol, {cols: [[{t: 'CMP', op: '>=', a: 'D60', b: 'K3800', d: ''}]], coil: {op: 'OUT', d: 'Y1', k: 10}}],
      cmt: {X0: 'L 하한', X1: 'H 상한', Y0: '급수 펌프', Y1: '고수위 경보', D60: '수위 AI'}}},
    links: [['pw.p0', 'plc.pv'], ['pw.n0', 'plc.pg'], ['pw.p3', 'plc.com'], ['pw.p1', 'tk.la'], ['tk.la', 'tk.ha'], ['tk.lb', 'plc.x0'], ['tk.hb', 'plc.x1'],
      ['plc.y0', 'tk.pa'], ['tk.pb', 'pw.n1']]
  },
  {
    cat: 'PLC', t: '11. PLC 자동 창고 (입고·출고 시퀀스)',
    goal: '입고대에 제품이 오면 스태커 크레인이 집어서 첫 빈 칸(D103)에 넣고 돌아옵니다. 출고 버튼 PB1 을 누르면 첫 재고 칸(D104)에서 꺼내 출고대에 내려놓습니다. D20 에 공정 단계 번호를 두고 비교 접점과 MOV 로 순서를 넘기는 “단계 번호 방식” 래더입니다.',
    steps: ['+24V → PLC +24V, 0V → PLC 0V, +24V → PLC 출력 COM', '+24V → 창고 입고·준비·적재 한쪽 단자, 다른 쪽 → X0(입고) · X1(준비) · X2(적재)',
      '+24V → PB1, PB1 → X3 (출고 요청)', 'Y0 → 창고 이동+, Y1 → 창고 포크+, 창고 COM− → 0V', 'PLC 속성 → 자동 창고 ← WH1 선택',
      '입고: [D20=K0]·X0·X1·/X2·[D101=K0]·[D103>K0] → MOV K1 D20, 이후 1 집기 → 2 이동(MOV D103 D100) → 3 놓기 → 4 복귀(MOV K0 D100)',
      '출고: X3 → SET M20, 12 이동(MOV D104 D100) → 13 집기 → 14 복귀 → 15 내려놓기 → RST M20',
      'Y0 = [D20=2·4·12·14] (이동), Y1 = [D20=1·3·13·15] (포크) — 정답 회로의 래더와 니모닉을 열어 확인해 보세요'],
    comps: [['pw', 'power', 40, 40], ['pb', 'pb', 220, 40], ['plc', 'plc', 520, 40, {prog: [], wh: 'WH1'}], ['wh', 'wh', 200, 300, {gap: 8}]],
    sol: {plc: {prog: WH_SOL, cmt: {X0: '입고품 있음', X1: '크레인 준비', X2: '크레인 적재', X3: '출고 요청', Y0: '크레인 이동', Y1: '포크', M20: '출고 요청중', D20: '공정 단계', D100: '목표 칸', D101: '현재 칸', D103: '첫 빈 칸', D104: '첫 재고 칸'}}},
    links: [['pw.p0', 'plc.pv'], ['pw.n0', 'plc.pg'], ['pw.p3', 'plc.com'], ['pw.p1', 'wh.ina'], ['wh.ina', 'wh.rda'], ['wh.rda', 'wh.lda'],
      ['wh.inb', 'plc.x0'], ['wh.rdb', 'plc.x1'], ['wh.ldb', 'plc.x2'], ['pw.p2', 'pb.b1no1'], ['pb.b1no2', 'plc.x3'],
      ['plc.y0', 'wh.go'], ['plc.y1', 'wh.fk'], ['wh.com', 'pw.n1']]
  },
  {
    cat: 'PLC', t: '12. 미쓰비시 실제 PLC 연동 – 연속 왕복',
    goal: '과제 8과 같은 동작을 실제 미쓰비시 PLC(또는 가상 PLC)로 제어합니다. 먼저 bridge 폴더의 사용법대로 브리지를 실행하고, PLC에 예제 래더를 작성하세요. 시뮬레이터의 버튼·센서 신호는 M100~M103 으로, PLC 의 M200·M201 은 솔레노이드로 연결됩니다.',
    steps: ['+24V → 연동 모듈 +24V, 0V → 0V, +24V → 출력 COM', 'PB1 → IN0(M100), PB2 → IN1(M101), LS A0 → IN2(M102), LS A1 → IN3(M103)',
      'OUT0(M200) → 솔레노이드 Y1, OUT1(M201) → Y2, 반대쪽 → 0V',
      'PLC 래더: LD M100 / OR M0 / ANI M101 / OUT M0', 'LD M0 / AND M102 / OUT M200', 'LD M103 / OUT T0 K10 (FX5: 100ms 타이머 → 1초)', 'LD T0 / OUT M201'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['mel', 'mplc', 760, 240, {name: 'MEL1'}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'mel.pv'], ['pw.n0', 'mel.pg'], ['pw.p3', 'mel.com'],
      ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b1no2', 'mel.x0'], ['pb.b2no2', 'mel.x1'],
      ['pw.p2', 'l0.com'], ['l0.com', 'l1.com'], ['l0.no', 'mel.x2'], ['l1.no', 'mel.x3'],
      ['mel.y0', 'v.y1a'], ['v.y1b', 'pw.n1'], ['mel.y1', 'v.y2a'], ['v.y2b', 'pw.n2']]
  },
  {
    cat: 'PLC', t: '13. 지멘스 실제 PLC 연동 – 연속 왕복',
    goal: '과제 8과 같은 동작을 지멘스 S7-1200/1500(또는 가상 PLC)으로 제어합니다. TIA Portal 에서 PUT/GET 을 허용하고 예제 프로그램을 작성한 뒤 브리지를 실행하세요. 시뮬레이터 신호는 M10.0~M10.3 으로, PLC 의 M20.0·M20.1 은 솔레노이드로 연결됩니다.',
    steps: ['+24V → 연동 모듈 +24V, 0V → 0V, +24V → 출력 COM', 'PB1 → IN0(M10.0), PB2 → IN1(M10.1), LS A0 → IN2(M10.2), LS A1 → IN3(M10.3)',
      'OUT0(M20.0) → 솔레노이드 Y1, OUT1(M20.1) → Y2, 반대쪽 → 0V',
      'TIA(SCL): "Run" := ("PB1" OR "Run") AND NOT "PB2";   (Run = M1.0)', '"Fwd" := "Run" AND "LS_A0";   (Fwd = M20.0)',
      '"Wait"(IN := "LS_A1", PT := T#1S);   (TON 타이머)', '"Bwd" := "Wait".Q;   (Bwd = M20.1)'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['sie', 'splc', 760, 240, {name: 'S7-1'}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'sie.pv'], ['pw.n0', 'sie.pg'], ['pw.p3', 'sie.com'],
      ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b1no2', 'sie.x0'], ['pb.b2no2', 'sie.x1'],
      ['pw.p2', 'l0.com'], ['l0.com', 'l1.com'], ['l0.no', 'sie.x2'], ['l1.no', 'sie.x3'],
      ['sie.y0', 'v.y1a'], ['v.y1b', 'pw.n1'], ['sie.y1', 'v.y2a'], ['v.y2b', 'pw.n2']]
  },
  {
    cat: 'PLC', t: '14. 옴론 실제 PLC 연동 – 연속 왕복',
    goal: '과제 8과 같은 동작을 옴론 PLC(CP1·CJ2·NJ 또는 가상 PLC)로 제어합니다. CX-Programmer 에 예제 래더를 작성하고 브리지를 실행하세요. 시뮬레이터 신호는 W10.00~W10.03 으로, PLC 의 W20.00·W20.01 은 솔레노이드로 연결됩니다.',
    steps: ['+24V → 연동 모듈 +24V, 0V → 0V, +24V → 출력 COM', 'PB1 → IN0(W10.00), PB2 → IN1(W10.01), LS A0 → IN2(W10.02), LS A1 → IN3(W10.03)',
      'OUT0(W20.00) → 솔레노이드 Y1, OUT1(W20.01) → Y2, 반대쪽 → 0V',
      'CX-Programmer: LD W10.00 / OR W0.00 / ANDNOT W10.01 / OUT W0.00', 'LD W0.00 / AND W10.02 / OUT W20.00',
      'LD W10.03 / TIM 0000 #10 (100ms 단위 → 1초)', 'LD T0000 / OUT W20.01'],
    comps: [...BASE, ['v', 'v52d', 360, 230], ['pb', 'pb', 920, 40], ['omr', 'oplc', 760, 240, {name: 'OMR1'}], ...LS2],
    links: [...AIR_S, ['pw.p0', 'omr.pv'], ['pw.n0', 'omr.pg'], ['pw.p3', 'omr.com'],
      ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b1no2', 'omr.x0'], ['pb.b2no2', 'omr.x1'],
      ['pw.p2', 'l0.com'], ['l0.com', 'l1.com'], ['l0.no', 'omr.x2'], ['l1.no', 'omr.x3'],
      ['omr.y0', 'v.y1a'], ['v.y1b', 'pw.n1'], ['omr.y1', 'v.y2a'], ['v.y2b', 'pw.n2']]
  },
  {
    cat: '모터 제어', t: '15. DC 모터 정역 운전 (릴레이 인터록)',
    goal: 'PB1을 누르면 정회전, PB3을 누르면 역회전을 유지하고 PB2로 정지합니다. 정회전 중에는 역회전 릴레이가 동작하지 않도록 인터록을 넣으세요. (두 릴레이가 동시에 켜지면 단락됩니다!)',
    steps: ['+24V → PB2 b접점 → (S)', '(S) → PB1 a접점 → K2 NC2·COM2(인터록) → K1 A1,  K1 COM1·NO1 을 PB1에 병렬(자기유지)',
      '(S) → PB3 a접점 → K1 NC2·COM2(인터록) → K2 A1,  K2 COM1·NO1 을 PB3에 병렬',
      '동력: +24V → K1 COM3·NO3 → M+,  0V → K1 COM4·NO4 → M−', '역전: +24V → K2 COM3·NO3 → M−,  0V → K2 COM4·NO4 → M+'],
    comps: [['pw', 'power', 40, 40], ['pb', 'pb', 220, 40], ['k1', 'relay', 40, 260, {name: 'K1'}], ['k2', 'relay', 290, 260, {name: 'K2'}], ['dm', 'dcm', 560, 260, {name: 'DM1'}]],
    links: [['pw.p0', 'pb.b2nc1'], ['pb.b2nc2', 'pb.b1no1'], ['pb.b1no2', 'k2.nc2'], ['k2.c2', 'k1.a1'], ['k1.a2', 'pw.n0'], ['pb.b2nc2', 'k1.c1'], ['k1.no1', 'pb.b1no2'],
      ['pb.b2nc2', 'pb.b3no1'], ['pb.b3no2', 'k1.nc2'], ['k1.c2', 'k2.a1'], ['k2.a2', 'pw.n0'], ['pb.b2nc2', 'k2.c1'], ['k2.no1', 'pb.b3no2'],
      ['pw.p1', 'k1.c3'], ['k1.no3', 'dm.mp'], ['pw.n1', 'k1.c4'], ['k1.no4', 'dm.mn'],
      ['pw.p2', 'k2.c3'], ['k2.no3', 'dm.mn'], ['pw.n2', 'k2.c4'], ['k2.no4', 'dm.mp']]
  },
  {
    cat: '모터 제어', t: '16. 3상 유도전동기 정역 운전',
    goal: 'PB1 정회전, PB3 역회전, PB2 정지. MCF·MCR 은 서로 인터록하고, 열동계전기(THR)가 트립되면 정지하며 부저가 울립니다. 정회전 중 램프가 켜집니다.',
    steps: ['주회로: R·S·T → MCF L1·L2·L3,  T·S·R(두 상 교차) → MCR L1·L2·L3', 'MCF·MCR 의 T1~T3 → THR L1~L3 → 전동기 U·V·W',
      '조작: +24V → THR 95–96 → PB2 b접점 → (S)', '(S) → PB1 a → MCR 21–22(b) → MCF 코일,  MCF 13–14 를 PB1에 병렬',
      '(S) → PB3 a → MCF 21–22(b) → MCR 코일,  MCR 13–14 를 PB3에 병렬', '+24V → THR 97–98 → 부저,  +24V → MCF 43–44 → 램프'],
    comps: [['ac', 'ac3', 40, 40], ['pw', 'power', 40, 240], ['pb', 'pb', 220, 240], ['mc1', 'mc', 520, 40, {name: 'MCF'}], ['mc2', 'mc', 780, 40, {name: 'MCR'}],
      ['thr', 'thr', 520, 280, {name: 'THR'}], ['m', 'im3', 780, 300, {name: 'M1'}], ['lp', 'lamp', 1020, 300, {color: 'green'}]],
    links: [['ac.r1', 'mc1.l1'], ['ac.s1', 'mc1.l2'], ['ac.t1', 'mc1.l3'], ['ac.t2', 'mc2.l1'], ['ac.s2', 'mc2.l2'], ['ac.r2', 'mc2.l3'],
      ['mc1.t1', 'thr.l1'], ['mc1.t2', 'thr.l2'], ['mc1.t3', 'thr.l3'], ['mc2.t1', 'thr.l1'], ['mc2.t2', 'thr.l2'], ['mc2.t3', 'thr.l3'],
      ['thr.t1', 'm.u'], ['thr.t2', 'm.v'], ['thr.t3', 'm.w'],
      ['pw.p0', 'thr.c95'], ['thr.c96', 'pb.b2nc1'], ['pb.b2nc2', 'pb.b1no1'], ['pb.b1no2', 'mc2.b21'], ['mc2.b22', 'mc1.a1'], ['mc1.a2', 'pw.n0'],
      ['pb.b2nc2', 'mc1.n13'], ['mc1.n14', 'pb.b1no2'], ['pb.b2nc2', 'pb.b3no1'], ['pb.b3no2', 'mc1.b21'], ['mc1.b22', 'mc2.a1'], ['mc2.a2', 'pw.n0'],
      ['pb.b2nc2', 'mc2.n13'], ['mc2.n14', 'pb.b3no2'], ['pw.p1', 'thr.c97'], ['thr.c98', 'lp.z1'], ['lp.z2', 'pw.n1'],
      ['pw.p2', 'mc1.n43'], ['mc1.n44', 'lp.l1'], ['lp.l2', 'pw.n2']]
  },
  {
    cat: '모터 제어', t: '17. Y-Δ 기동 회로',
    goal: 'PB1을 누르면 MCM과 MCY가 동작해 Y 결선으로 기동하고, 타이머 3초 후 MCY가 꺼지고 MCD가 동작해 Δ 운전으로 전환됩니다. PB2로 정지합니다. MCY와 MCD는 인터록하세요.',
    steps: ['주회로: R·S·T → MCM → THR → 전동기 U1·V1·W1', 'THR T1·T2·T3 → MCD L1·L2·L3,  MCD T1→W2, T2→U2, T3→V2 (Δ)',
      'U2·V2·W2 → MCY L1·L2·L3,  MCY T1–T2–T3 서로 연결 (Y 중성점)', '조작: +24V → THR 95–96 → PB2 b → PB1 a → MCM 코일, MCM 13–14 자기유지',
      'MCM 출구(M) → 타이머 T1 코일,  M → T1 COM → NC → MCD 21–22(b) → MCY 코일', 'T1 NO → MCY 21–22(b) → MCD 코일'],
    comps: [['ac', 'ac3', 40, 40], ['pw', 'power', 40, 240], ['pb', 'pb', 220, 240], ['mcm', 'mc', 520, 40, {name: 'MCM'}], ['mcy', 'mc', 780, 40, {name: 'MCY'}],
      ['mcd', 'mc', 1040, 40, {name: 'MCD'}], ['thr', 'thr', 520, 280, {name: 'THR'}], ['t1', 'timer', 780, 280, {name: 'T1', sec: 3}], ['m', 'im6', 1000, 300, {name: 'M1'}]],
    links: [['ac.r1', 'mcm.l1'], ['ac.s1', 'mcm.l2'], ['ac.t1', 'mcm.l3'], ['mcm.t1', 'thr.l1'], ['mcm.t2', 'thr.l2'], ['mcm.t3', 'thr.l3'],
      ['thr.t1', 'm.u1'], ['thr.t2', 'm.v1'], ['thr.t3', 'm.w1'], ['thr.t1', 'mcd.l1'], ['thr.t2', 'mcd.l2'], ['thr.t3', 'mcd.l3'],
      ['mcd.t1', 'm.w2'], ['mcd.t2', 'm.u2'], ['mcd.t3', 'm.v2'], ['m.u2', 'mcy.l1'], ['m.v2', 'mcy.l2'], ['m.w2', 'mcy.l3'], ['mcy.t1', 'mcy.t2'], ['mcy.t2', 'mcy.t3'],
      ['pw.p0', 'thr.c95'], ['thr.c96', 'pb.b2nc1'], ['pb.b2nc2', 'pb.b1no1'], ['pb.b1no2', 'mcm.a1'], ['mcm.a2', 'pw.n0'], ['pb.b2nc2', 'mcm.n13'], ['mcm.n14', 'mcm.a1'],
      ['mcm.a1', 't1.a1'], ['t1.a2', 'pw.n0'], ['mcm.a1', 't1.com'], ['t1.nc', 'mcd.b21'], ['mcd.b22', 'mcy.a1'], ['mcy.a2', 'pw.n1'],
      ['t1.no', 'mcy.b21'], ['mcy.b22', 'mcd.a1'], ['mcd.a2', 'pw.n1']]
  },
  {
    cat: '모터 제어', t: '18. 서보 축 원점복귀 · 포인트 이동',
    goal: 'PB1로 원점복귀, PB2로 P1(100mm), PB3으로 P2(250mm) 위치로 이동하도록 구성하세요. 위치결정이 끝나면 램프가 켜집니다. 원점복귀 전에는 이동하지 않는 것도 확인하세요.',
    steps: ['+24V → 축 +24V, 0V → 축 0V', '+24V → PB1·PB2·PB3 a접점 공통', 'PB1 → HOME,  PB2 → P1,  PB3 → P2', '축 INP 출력 → 램프 → 0V'],
    comps: [['pw', 'power', 40, 40], ['pb', 'pb', 220, 40], ['ax', 'axis', 40, 260, {name: 'AX1'}], ['lp', 'lamp', 560, 260, {color: 'green'}]],
    links: [['pw.p0', 'ax.pv'], ['pw.n0', 'ax.pg'], ['pw.p1', 'pb.b1no1'], ['pb.b1no1', 'pb.b2no1'], ['pb.b2no1', 'pb.b3no1'],
      ['pb.b1no2', 'ax.hm'], ['pb.b2no2', 'ax.p1'], ['pb.b3no2', 'ax.p2'], ['ax.oi', 'lp.l1'], ['lp.l2', 'pw.n1']]
  }
];

/* 실제 PLC 연동 과제(12~14): 정답 회로는 브리지가 없어도 내장 래더로 같은 동작을 하도록 설정 */
const EXT_DEMO_PROG = [
  {cols: [[{t: 'NO', d: 'X0'}, {t: 'NO', d: 'M0'}], [{t: 'NC', d: 'X1'}]], coil: {op: 'OUT', d: 'M0', k: 10}},
  {cols: [[{t: 'NO', d: 'M0'}], [{t: 'NO', d: 'X2'}]], coil: {op: 'OUT', d: 'Y0', k: 10}},
  {cols: [[{t: 'NO', d: 'X3'}]], coil: {op: 'OUT', d: 'T0', k: 10}},
  {cols: [[{t: 'NO', d: 'T0'}]], coil: {op: 'OUT', d: 'Y1', k: 10}}];
for (const ex of EXS) {
  const ext = ex.comps.find(k => ['mplc', 'splc', 'oplc'].includes(k[1]));
  if (!ext) continue;
  ex.sol = {...(ex.sol || {}), [ext[0]]: {offline: 'ladder', prog: EXT_DEMO_PROG}};
  ex.goal += ' (정답 회로는 브리지가 없으면 내장 래더로 대신 동작하므로, 먼저 동작을 확인해 볼 수 있습니다.)';
}
function exColor(a, b) {
  const ph = s => { const m = /^(\w+)\.([rst])\d$/.exec(s); return m ? m[2] : null; };
  const pa = /^ac\./.test(a) ? ph(a) : /^ac\./.test(b) ? ph(b) : null;
  const PH = {r: '#8b5a2b', s: '#111827', t: '#9ca3af'};
  if (pa) return PH[pa];
  const main = s => /^(mc\w*|thr)\.[lt]([123])$/.exec(s) || /^m\.([uvw])1?$/.exec(s);
  const m = main(a) || main(b);
  if (m) { const k = m[2] || m[1]; return PH[{1: 'r', 2: 's', 3: 't', u: 'r', v: 's', w: 't'}[k]] || '#8b5a2b'; }
  if (/^m\.[uvw]2$/.test(a) || /^m\.[uvw]2$/.test(b) || /^mc\w*\.t\d$/.test(a)) return '#6b7280';
  if (a.startsWith('pw.n') || b.startsWith('pw.n')) return '#111827';
  if (a.startsWith('pw.p') || b.startsWith('pw.p')) return '#dc2626';
  return '#2563eb';
}
function loadExercise(i, withLinks, force) {
  if (comps.length && !force && !confirm('현재 작업대의 내용이 지워집니다. 계속할까요?')) return;
  const ex = EXS[i];
  closeLadder();
  comps = []; links = []; nextId = 1; selSet = new Set(); selLink = null; reindex();
  for (const [id, type, x, y, props] of ex.comps) {
    const pr = JSON.parse(JSON.stringify({...(props || {}), ...((withLinks && ex.sol && ex.sol[id]) || {})}));
    addComp(type, x, y, pr, id);
  }
  nextId = 100;
  if (withLinks) for (const [a, b] of ex.links) {
    const [ac, ap] = a.split('.'), [bc, bp] = b.split('.');
    tryLink({c: ac, p: ap}, {c: bc, p: bp}, exColor(a, b));
  }
  running = true; updateRunBtn();
  rebuildAll(); fitView(); onSelChange(); save();
  log(`과제 불러오기: ${ex.t}${withLinks ? ' (정답 회로)' : ' (부품만)'}`);
  if (!withLinks) toast('부품이 배치되었습니다. 튜브와 전선을 직접 연결해 보세요!');
}
function initExercises() {
  let cat = '';
  $('#ex').innerHTML = '<p class="muted" style="margin-top:0">각 과제의 <b>부품만 배치</b>로 직접 결선을 연습하고, 막히면 <b>정답 회로</b>로 확인하세요.</p>' +
    EXS.map((ex, i) => {
      const head = ex.cat !== cat ? `<h3 class="exCat">${(cat = ex.cat)}</h3>` : '';
      return head + `<div class="ex"><h4>${ex.t}</h4><p>${ex.goal}</p><details><summary class="muted">결선 힌트 보기</summary><ol>${ex.steps.map(s => `<li>${s}</li>`).join('')}</ol></details>
      <div class="btns"><button class="pri" data-ex="${i}" data-w="0">부품만 배치</button><button data-ex="${i}" data-w="1">정답 회로</button></div></div>`;
    }).join('');
  $('#ex').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) loadExercise(+b.dataset.ex, b.dataset.w === '1'); });
}

/* =========================================================
   상단 도구 · 탭 · 로그 · 저장
   ========================================================= */
const WIRE_COLORS = ['#dc2626', '#111827', '#2563eb', '#eab308', '#16a34a', '#8b5a2b', '#9ca3af', '#f8fafc'];
function updateRunBtn() { const b = $('#runBtn'); b.textContent = running ? '■ 정지' : '▶ 시작'; b.className = running ? 'on' : 'off'; }
function updateStatus() {
  const parts = [running ? '🟢 동작 중' : '🔴 정지됨'];
  for (const c of comps) {
    if (c.type === 'cyl') parts.push(`실린더 ${esc(c.props.name)}: ${c.st.pos >= 1 ? '전진단' : c.st.pos <= 0 ? '후진단' : Math.round(c.st.pos * 100) + '%'}`);
    if (c.type === 'im3' || c.type === 'im6' || c.type === 'dcm') parts.push(`${esc(c.props.name)}: ${esc(c.st.mode)}`);
    if (c.type === 'axis') parts.push(`${esc(c.props.name)}: ${c.st.pos.toFixed(0)}mm`);
  }
  parts.push(`부품 ${comps.length} · 연결 ${links.length}`);
  const html = parts.join(' &nbsp;|&nbsp; ');
  if ($('#status').innerHTML !== html) $('#status').innerHTML = html;
}
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function log(m, warn) {
  const ts = new Date().toTimeString().slice(0, 8), el = document.createElement('div');
  if (warn) el.className = 'w';
  el.innerHTML = `<span class="t">${ts}</span>${esc(m)}`;
  $('#log').prepend(el);
}
const KEY = 'pneu-sim-3d-v1';
function serialize() {
  return {v: 2, nextId, links, comps: comps.map(c => ({id: c.id, type: c.type, x: c.x, y: c.y, rot: c.rot || 0, flip: !!c.flip, props: c.props,
    st: c.type === 'cyl' ? {pos: c.st.pos} : c.type === 'v52d' ? {pos: c.st.pos} : c.type === 'axis' ? {pos: c.st.pos} : undefined}))};
}
function deserialize(o) {
  comps = []; links = []; selSet = new Set(); selLink = null;
  for (const c of o.comps || []) if (DEFS[c.type]) {
    const d = DEFS[c.type];
    comps.push({id: c.id, type: c.type, x: c.x, y: c.y, rot: c.rot || 0, flip: !!c.flip, props: {...d.init(), ...c.props}, st: {...(d.st ? d.st() : {}), ...(c.st || {})}});
  }
  reindex();
  links = (o.links || []).filter(l => portDef(l.a) && portDef(l.b));
  nextId = Math.max(o.nextId || 1, 100);
}
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(serialize())); } catch (e) {} }, 400); }

function initHeader() {
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('cur', x === b));
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('cur', p.id === b.dataset.tab));
  });
  $('#swatches').innerHTML = WIRE_COLORS.map(c => `<span class="sw ${c === wireColor ? 'cur' : ''}" data-c="${c}" style="background:${c}" title="새 전선 색"></span>`).join('');
  $('#swatches').onclick = e => {
    const s = e.target.closest('[data-c]'); if (!s) return;
    wireColor = s.dataset.c; $('#swatches').querySelectorAll('.sw').forEach(x => x.classList.toggle('cur', x === s));
  };
  $('#runBtn').onclick = () => { running = !running; updateRunBtn(); log(running ? '시뮬레이션 시작' : '시뮬레이션 정지'); };
  $('#delSel').onclick = deleteSel;
  $('#delLinks').onclick = () => { if (links.length && confirm('연결된 모든 튜브와 전선을 제거할까요?')) { links.forEach(l => disposeLink(l.id)); links = []; selLink = null; onSelChange(); save(); log('모든 연결 해제'); } };
  $('#clearAll').onclick = () => { if (comps.length && confirm('모든 작업을 지우고 새로 시작할까요?')) { closeLadder(); comps = []; links = []; selSet = new Set(); selLink = null; rebuildAll(); onSelChange(); save(); log('새로 시작'); } };
  $('#vTop').onclick = () => setView('top'); $('#vIso1').onclick = () => setView('iso1'); $('#vIso2').onclick = () => setView('iso2');
  $('#fitBtn').onclick = fitView;
  $('#gridBtn').onclick = () => { gridHelper.visible = !gridHelper.visible; $('#gridBtn').classList.toggle('active', gridHelper.visible); };
  $('#mapBtn').onclick = () => { const m = $('#minimap'); m.style.display = m.style.display === 'none' ? 'block' : 'none'; $('#mapBtn').classList.toggle('active', m.style.display !== 'none'); };
  $('#minimap').addEventListener('pointerdown', minimapClick);
  $('#saveBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(serialize(), null, 1)], {type: 'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '실습회로.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#loadBtn').onclick = () => $('#fileIn').click();
  $('#fileIn').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { closeLadder(); deserialize(JSON.parse(await f.text())); rebuildAll(); fitView(); onSelChange(); save(); log('파일 열기: ' + f.name); }
    catch (err) { toast('파일을 읽을 수 없습니다.'); }
    e.target.value = '';
  };
}

/* =========================================================
   데모 바로 실행 — 처음 방문하면 컨베이어 데모가 돌아가고, ?demo=tank 처럼 골라 열 수 있습니다
   ========================================================= */
const DEMOS = {conveyor: '컨베이어', tank: '수위', warehouse: '자동 창고', ladder: '연속 왕복'};
function startDemo(key) {
  const i = EXS.findIndex(e => e.t.includes(DEMOS[key]));
  if (i < 0) return;
  loadExercise(i, true);
  const plc = comps.find(c => c.type === 'plc');
  const main = comps.find(c => ['conv', 'tank', 'wh'].includes(c.type));
  if (main && matchMedia('(max-width: 760px)').matches) {
    const f = footprint(main), asp = camera.aspect, span = Math.max(f.x1 - f.x0, (f.y1 - f.y0) * asp);
    cam.tx = (f.x0 + f.x1) / 2; cam.tz = (f.y0 + f.y1) / 2 + 30;
    cam.r = clamp(span / asp / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.3, 300, 9000); updateCam();
  }
  if (key === 'conveyor' && plc) { plc.st.force = {X0: true}; setTimeout(() => { plc.st.force = {}; }, 400); }
  toast(matchMedia('(max-width: 760px)').matches ? '데모 실행 중 · 한 손가락 이동, 두 손가락 확대·회전' : '데모 실행 중 · 오른쪽 실습 과제에서 다른 공정을 골라 보세요');
}

/* =========================================================
   시작
   ========================================================= */
window.addEventListener('DOMContentLoaded', () => {
  if (!window.THREE) {
    $('#empty').innerHTML = '<div><b>3D 엔진(Three.js)을 불러오지 못했습니다.</b><br>js 폴더에 three.min.js 파일이 있는지 확인하거나, 2D 버전(index_2d.html)을 사용하세요.</div>';
    return;
  }
  initView(); initPalette(); initHeader(); initLadder(); initExercises(); initGuide(); initLessons();
  $('#ldHelp').onclick = () => openGuide(ladderId && isExtPlc(byId[ladderId]) ? 'builtin' : 'patterns');
  let loaded = false;
  try { const s = localStorage.getItem(KEY); if (s) { deserialize(JSON.parse(s)); loaded = comps.length > 0; } } catch (e) {}
  rebuildAll(); updateRunBtn(); renderProps();
  if (loaded) fitView(); else { updateCam(); document.querySelector('.tabs [data-tab="ex"]').click(); $('#lessonBtn').click(); }
  let demo = '';
  try { demo = new URLSearchParams(location.search).get('demo') || ''; } catch (e) {}
  if (DEMOS[demo] || !loaded) startDemo(DEMOS[demo] ? demo : 'conveyor');
  log('시뮬레이터 준비 완료');
  requestAnimationFrame(t => { lastT = t; frame(t); });
});
