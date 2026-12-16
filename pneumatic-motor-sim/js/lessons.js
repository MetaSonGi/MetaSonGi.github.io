'use strict';
/* =========================================================
   레슨 모드 — 켜 보기 · 고장 내 보기 · 이해하기
   실습 과제 회로를 불러와, 단계마다 할 일을 알려 주고
   시뮬레이터 상태를 보고 자동으로 다음 단계로 넘어간다.
   ========================================================= */
const LKEY = 'pneu-sim-lessons-v1';
const LPH = {on: ['켜 보기', 'on'], trip: ['고장 내 보기', 'trip'], learn: ['이해하기', 'learn']};
const LC = id => byId[id];
const refOf = r => r.c + '.' + r.p;
const findLink = (a, b) => links.find(l => { const x = refOf(l.a), y = refOf(l.b); return (x === a && y === b) || (x === b && y === a); });
function cutLink(a, b) {
  const l = findLink(a, b); if (!l) return;
  disposeLink(l.id); links = links.filter(x => x !== l);
  if (selLink === l.id) selLink = null;
  save(); log(`레슨: 연결 해제 ${a} ↔ ${b}`);
}
function joinLink(a, b) {
  if (findLink(a, b)) return;
  const [ac, ap] = a.split('.'), [bc, bp] = b.split('.');
  const l = tryLink({c: ac, p: ap}, {c: bc, p: bp}, exColor(a, b));
  if (l) { buildLink(l); save(); log(`레슨: 연결 복구 ${a} ↔ ${b}`); }
}
const pressedThenReleased = (st, id, key) => { if (LC(id).st[key]) st.pressed = true; return st.pressed && !LC(id).st[key]; };
const exIdx = key => EXS.findIndex(e => e.t.includes(key));

const LESSONS = [
  {
    ex: '직접 제어 (편측', t: '직접 제어', sub: '버튼 → 솔레노이드 → 실린더', need: ['pb', 'cy', 'su', 'v'],
    steps: [
      {ph: 'on', sel: 'pb', say: '푸시버튼 모듈의 <b>PB1</b>(맨 왼쪽 버튼)을 <b>꾹 누르고 있어</b> 보세요.', tip: '실린더 로드가 끝까지 나가면 다음 단계로 넘어가요.',
        ok: () => LC('pb').st.p1 && LC('cy').st.pos >= 0.98},
      {ph: 'on', sel: 'cy', say: '이제 버튼에서 <b>손을 떼</b> 보세요. 실린더가 어떻게 움직이나요?',
        ok: () => !LC('pb').st.p1 && LC('cy').st.pos <= 0.02},
      {ph: 'trip', sel: 'su', say: '서비스 유닛의 <b>공기 공급</b> 스위치를 눌러 <b>OFF</b> 하세요.', tip: '압축공기가 끊긴 상황을 만들어 봐요.',
        ok: () => !LC('su').props.on},
      {ph: 'trip', sel: 'v', say: '공기가 없는 채로 <b>PB1을 1초 넘게</b> 눌러 보세요. 밸브는 바뀌는데, 실린더는요?', hold: 1,
        ok: () => LC('pb').st.p1 && LC('v').st.pos === 'a'},
      {ph: 'trip', sel: 'su', say: '확인했으면 <b>공기 공급</b>을 다시 <b>ON</b> 하세요.', ok: () => LC('su').props.on},
      {ph: 'learn', say: `<p><b>전기는 명령, 공기는 힘</b>이에요. PB1을 누르면 24V가 솔레노이드(Y)에 흐르고, 밸브 안의 길이 바뀌어 공기가 실린더 A쪽으로 들어가요.</p>
        <p>손을 떼면 전기가 끊기고, <b>편측 밸브의 스프링</b>이 길을 원래대로 돌려 공기가 B쪽으로 가요. 그래서 실린더가 돌아와요.</p>
        <p>공기를 끊었을 때 밸브는 바뀌어도 실린더가 안 움직인 건, 명령(전기)은 갔지만 <b>힘(공기)</b>이 없었기 때문이에요. 현장에서 "밸브 소리는 나는데 안 움직인다"면 공압부터 확인해요.</p>`,
        quiz: {q: '편측 솔레노이드 밸브에서 PB1을 떼면 실린더가 후진하는 이유는?',
          opts: ['밸브 안의 스프링이 길을 원래대로 돌려서', '실린더 안의 스프링이 로드를 당겨서', 'DC 전원이 자동으로 꺼져서'], a: 0,
          why: '복동 실린더는 공기로 양쪽을 밀어요. 후진도 공기가 B쪽으로 들어가서 하는 것이고, 그 길을 바꾸는 게 밸브의 스프링이에요.'}}
    ]
  },
  {
    ex: '자기유지 회로', t: '자기유지', sub: '한 번 누르면 계속 동작', need: ['pb', 'cy', 'k1'],
    steps: [
      {ph: 'on', sel: 'pb', say: '<b>PB1</b>을 <b>한 번 눌렀다 떼</b> 보세요. 손을 뗐는데도 실린더가 나가 있나요?', tip: '릴레이 K1의 LED와 녹색 램프도 같이 보세요.',
        ok: st => pressedThenReleased(st, 'pb', 'p1') && LC('k1').st.on && LC('cy').st.pos >= 0.98},
      {ph: 'on', sel: 'pb', say: '이제 <b>PB2</b>(정지)를 눌러 멈춰 보세요.', ok: () => !LC('k1').st.on && LC('cy').st.pos <= 0.02},
      {ph: 'trip', sel: 'k1', say: '자기유지를 담당하는 전선(<b>K1 NO1 → K1 A1</b>)을 끊어 볼게요. 아래 버튼을 누르세요.',
        act: {label: '✂ 자기유지 전선 끊기', run: () => cutLink('k1.no1', 'k1.a1')}, ok: () => !findLink('k1.no1', 'k1.a1')},
      {ph: 'trip', sel: 'pb', say: '다시 <b>PB1을 눌렀다 떼</b> 보세요. 이번엔 어떻게 되나요?', hold: 0.6,
        ok: st => pressedThenReleased(st, 'pb', 'p1') && !LC('k1').st.on},
      {ph: 'trip', sel: 'k1', say: '끊었던 전선을 다시 연결하세요.', act: {label: '🔧 전선 다시 연결', run: () => joinLink('k1.no1', 'k1.a1')},
        ok: () => !!findLink('k1.no1', 'k1.a1')},
      {ph: 'learn', say: `<p>PB1은 <b>누르는 동안만</b> 전기를 통해요. 그런데 K1이 켜지면 K1의 <b>NO1 접점</b>이 닫히면서 PB1을 대신해 K1 코일에 전기를 계속 보내요. 자기가 자기를 붙잡는다고 해서 <b>자기유지</b>예요.</p>
        <p>그 전선을 끊으니 버튼을 뗄 때 같이 꺼졌죠. 끄는 방법은 <b>PB2(b접점)</b>로 이 길 전체를 끊는 거예요.</p>
        <p>현장의 거의 모든 <b>운전/정지 회로</b>와 PLC 래더의 첫 렁이 이 구조예요.</p>`,
        quiz: {q: 'PB1에서 손을 뗀 뒤에도 K1이 계속 켜져 있는 이유는?',
          opts: ['PB1이 기계적으로 눌린 채 걸려서', 'K1의 NO1 접점이 PB1과 병렬로 코일 전기를 이어 줘서', '타이머가 켜짐을 유지해서'], a: 1,
          why: 'K1 NO1은 PB1과 나란히(병렬) 연결돼 있어요. K1이 켜지는 순간 이 접점이 닫혀 PB1이 떨어져도 길이 남아요.'}}
    ]
  },
  {
    ex: '3상 유도전동기 정역', t: '결상과 열동계전기', sub: '3상 모터 보호', need: ['pb', 'm', 'mc1', 'mc2', 'thr', 'ac'],
    steps: [
      {ph: 'on', sel: 'pb', say: '<b>PB1</b>을 눌러 모터를 <b>정회전</b>으로 기동하세요.', tip: 'MCF가 붙고 녹색 램프가 켜져요.', hold: 0.5,
        ok: () => LC('mc1').st.on && LC('m').st.mode === '정회전'},
      {ph: 'on', sel: 'pb', say: '<b>PB2</b>를 눌러 정지하세요.', ok: () => !LC('mc1').st.on && !LC('mc2').st.on},
      {ph: 'trip', sel: 'ac', say: '전원선 하나가 빠진 <b>결상</b> 상황을 만들어 볼게요. 아래 버튼으로 <b>S상</b> 전선을 빼세요.',
        act: {label: '✂ S상 전선 빼기', run: () => cutLink('ac.s1', 'mc1.l2')}, ok: () => !findLink('ac.s1', 'mc1.l2')},
      {ph: 'trip', sel: 'thr', say: '다시 <b>PB1</b>로 기동해 보세요. <b>2초쯤</b> 지나면 무슨 일이 생기나요?', tip: '모터 상태와 열동계전기(THR), 부저를 보세요.',
        ok: () => LC('thr').st.trip},
      {ph: 'trip', sel: 'thr', say: '전선을 다시 연결하고, 열동계전기 <b>THR의 RESET</b>을 누르세요.', tip: 'RESET 버튼은 THR 본체와 오른쪽 속성 패널에 있어요.',
        act: {label: '🔧 S상 전선 다시 연결', run: () => joinLink('ac.s1', 'mc1.l2')},
        ok: () => !!findLink('ac.s1', 'mc1.l2') && !LC('thr').st.trip},
      {ph: 'learn', say: `<p>3상 모터는 세 선이 돌아가며 밀어 줘야 돌아요. 하나가 빠지면(<b>결상</b>) 남은 두 선에 전류가 몰려 코일이 뜨거워져요.</p>
        <p><b>열동계전기(THR)</b>는 이 과전류를 열로 감지해 <b>95–96 접점(b)</b>을 열어요. 조작회로가 끊기니 MC가 떨어지고 모터가 멈추죠. 동시에 <b>97–98(a)</b>이 닫혀 부저가 울려요.</p>
        <p>그래서 THR이 떨어지면 <b>원인(결상·과부하)을 먼저 찾고</b> 리셋해야 해요. 그냥 리셋만 하면 또 트립돼요.</p>`,
        quiz: {q: 'THR이 트립됐을 때 모터가 멈추는 직접적인 이유는?',
          opts: ['THR이 3상 전원을 직접 끊어서', 'THR의 95–96 b접점이 열려 MC 코일 전기가 끊겨서', 'MCCB가 같이 트립돼서'], a: 1,
          why: 'THR은 주회로를 직접 끊지 않아요. 조작회로의 95–96 접점을 열어 MC를 떨어뜨리고, MC가 주회로를 끊어요.'}}
    ]
  }
];

let L = null;                       // 진행 중인 레슨 {i, s, st, held}
let lsnDone = {};
try { lsnDone = JSON.parse(localStorage.getItem(LKEY) || '{}'); } catch (e) {}
const saveDone = () => { try { localStorage.setItem(LKEY, JSON.stringify(lsnDone)); } catch (e) {} };

function lessonMissing(ls) { return ls.need.some(id => !LC(id)); }
function renderDock() {
  const cards = LESSONS.map((ls, i) => `<button class="lcard ${L && L.i === i ? 'cur' : ''}" data-ls="${i}">
    <span class="lnum">${i + 1}</span><span class="ltxt"><b>${ls.t}</b><small>${ls.sub}</small></span>${lsnDone[i] ? '<span class="ldone" title="완료">✓</span>' : ''}</button>`).join('');
  $('#lsnCards').innerHTML = cards;
}
function renderCoach() {
  const box = $('#coach');
  if (!L) { box.classList.remove('open'); return; }
  const ls = LESSONS[L.i], step = ls.steps[L.s];
  box.classList.add('open');
  const chips = Object.keys(LPH).map(k => `<span class="chip ${LPH[k][1]} ${step.ph === k ? 'cur' : ''}">${LPH[k][0]}</span>`).join('<span class="dot">·</span>');
  const bars = ls.steps.map((s, i) => `<i class="${LPH[s.ph][1]} ${i < L.s ? 'done' : i === L.s ? 'now' : ''}"></i>`).join('');
  let body = `<div class="say">${step.say}</div>`;
  if (step.tip) body += `<div class="tip">💡 ${step.tip}</div>`;
  if (step.act) body += `<button class="act" id="lsnAct">${step.act.label}</button>`;
  if (step.hold) body += `<div class="hold"><span id="lsnHold"></span></div>`;
  if (step.quiz) {
    body += `<div class="quiz"><b>Q. ${step.quiz.q}</b>${step.quiz.opts.map((o, i) => `<button data-q="${i}">${o}</button>`).join('')}<div id="lsnFb"></div></div>`;
  }
  box.innerHTML = `<div class="chead"><span class="ctitle">레슨 ${L.i + 1}. ${ls.t}</span><button id="lsnX" title="레슨 닫기">✕</button></div>
    <div class="chips">${chips}</div><div class="bars">${bars}</div><div class="cstep">STEP ${L.s + 1} / ${ls.steps.length}</div>${body}
    <div class="cfoot"><button id="lsnPrev" ${L.s ? '' : 'disabled'}>◀ 이전</button><button id="lsnRe">↺ 처음부터</button><button id="lsnSkip">건너뛰기 ▶</button></div>`;
  $('#lsnX').onclick = stopLesson;
  $('#lsnPrev').onclick = () => gotoStep(L.s - 1);
  $('#lsnSkip').onclick = () => gotoStep(L.s + 1);
  $('#lsnRe').onclick = () => startLesson(L.i);
  if (step.act) $('#lsnAct').onclick = () => { step.act.run(); };
  if (step.quiz) box.querySelectorAll('[data-q]').forEach(b => b.onclick = () => answerQuiz(+b.dataset.q, b));
  if (step.sel && LC(step.sel)) { selLink = null; selSet = new Set([step.sel]); onSelChange(); }
}
function gotoStep(n) {
  const ls = LESSONS[L.i];
  if (n < 0) return;
  if (n >= ls.steps.length) { finishLesson(); return; }
  L.s = n; L.st = {}; L.held = 0; renderCoach();
}
function answerQuiz(i, btn) {
  const q = LESSONS[L.i].steps[L.s].quiz, fb = $('#lsnFb');
  if (i === q.a) {
    btn.classList.add('right');
    fb.innerHTML = `<p class="good">정답이에요! ${q.why}</p><button class="act" id="lsnNext">${L.i + 1 < LESSONS.length ? '다음 레슨 ▶' : '레슨 모두 완료 🎉'}</button>`;
    lsnDone[L.i] = true; saveDone(); renderDock();
    $('#lsnNext').onclick = () => (L.i + 1 < LESSONS.length ? startLesson(L.i + 1) : stopLesson());
  } else {
    btn.classList.add('wrong');
    fb.innerHTML = '<p class="bad">다시 생각해 보세요. 위 설명을 한 번 더 읽어 보세요.</p>';
  }
}
function finishLesson() { lsnDone[L.i] = true; saveDone(); toast(`레슨 ${L.i + 1} 완료!`); stopLesson(); }
function startLesson(i) {
  const ls = LESSONS[i], ex = exIdx(ls.ex);
  if (ex < 0) return;
  if (!L && comps.length && !confirm('레슨 회로를 불러오면 지금 작업대의 내용이 지워집니다. 계속할까요?')) return;
  loadExercise(ex, true, true);
  L = {i, s: 0, st: {}, held: 0};
  renderDock(); renderCoach();
  log(`레슨 시작: ${ls.t}`);
}
function stopLesson() { L = null; renderCoach(); renderDock(); }
function lessonTick(dt) {
  if (!L) return;
  const ls = LESSONS[L.i], step = ls.steps[L.s];
  if (lessonMissing(ls)) {
    const box = $('#coach');
    if (!box.querySelector('.lost')) box.innerHTML = `<div class="chead"><span class="ctitle">레슨 ${L.i + 1}. ${ls.t}</span><button id="lsnX">✕</button></div>
      <div class="lost">레슨에 쓰던 부품이 작업대에서 사라졌어요.<button class="act" id="lsnReload">↺ 레슨 회로 다시 불러오기</button></div>`;
    $('#lsnX').onclick = stopLesson; $('#lsnReload').onclick = () => startLesson(L.i);
    L.lost = true; return;
  }
  if (L.lost) { L.lost = false; renderCoach(); }
  if (!step.ok || !running) return;
  const ok = step.ok(L.st);
  L.held = ok ? L.held + dt : 0;
  const need = step.hold || 0.15;
  const hb = $('#lsnHold'); if (hb) hb.style.width = Math.min(100, L.held / need * 100) + '%';
  if (L.held >= need) { const s = L.s; setTimeout(() => { if (L && L.s === s) gotoStep(s + 1); }, 350); L.held = -99; }
}
function initLessons() {
  $('#lessonBtn').onclick = () => {
    const open = $('#stage').classList.toggle('lsn');
    $('#lessonBtn').classList.toggle('active', open);
    if (!open) stopLesson();
  };
  $('#lsnClose').onclick = () => $('#lessonBtn').click();
  $('#lsnCards').addEventListener('click', e => { const b = e.target.closest('[data-ls]'); if (b) startLesson(+b.dataset.ls); });
  renderDock();
  let last = performance.now();
  setInterval(() => { const now = performance.now(); lessonTick(Math.min(0.2, (now - last) / 1000)); last = now; }, 100);
}
