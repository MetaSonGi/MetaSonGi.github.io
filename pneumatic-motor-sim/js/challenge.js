'use strict';
/* =========================================================
   래더 챌린지 — 요구사항 자동 채점 · 니모닉(IL) 변환
   배선 없이 래더 프로그램만 가상 PLC 에서 실행해 요구사항을 검사합니다.
   ========================================================= */

/* ---------- 프로그램 작성 도우미 ---------- */
const LA = d => ({t: 'NO', d}), LB = d => ({t: 'NC', d}), LP = d => ({t: 'P', d}), LF = d => ({t: 'F', d});
const LCMP = (op, a, b) => ({t: 'CMP', op, a, b, d: ''});
const RUNG = (cols, coil) => ({cols: cols.map(c => Array.isArray(c) ? c : [c]), coil: Object.assign({op: 'OUT', d: 'Y0', k: 10}, coil)});

/* ---------- 채점 시나리오 ----------
   step: {x: 입력 설정, dset: D 입력값(아날로그·바코드), t: 진행 시간(초), y/m/d: 끝난 뒤 기대값, rise: {Y0: [최소, 최대]} 구간 중 상승 횟수, note: 설명}
   never: 매 스캔 검사 (위반 시 메시지 반환) */
const pulse = (dev, note, expect = {}) => [{x: {[dev]: 1}, t: 0.15}, Object.assign({x: {[dev]: 0}, t: 0.2, note}, expect)];
const CHALLENGES = [
  {
    id: 'selfhold', t: '1. 자기유지 (시작·정지)', lv: '기초',
    goal: '시작 버튼 X0 를 한 번 누르면 램프 Y0 가 계속 켜져 있고, 정지 버튼 X1 을 누르면 꺼집니다. 두 버튼을 함께 누르면 정지가 우선입니다.',
    io: [['X0', '시작 PB (a)'], ['X1', '정지 PB (a)'], ['Y0', '운전 램프']],
    steps: [{t: 0.2, y: {Y0: 0}, note: '처음에는 꺼져 있음'}, {x: {X0: 1}, t: 0.2, y: {Y0: 1}, note: 'X0 누르면 Y0 ON'},
      {x: {X0: 0}, t: 0.3, y: {Y0: 1}, note: '손을 떼도 Y0 유지'}, ...pulse('X1', 'X1 누르면 Y0 OFF', {y: {Y0: 0}}),
      {x: {X0: 1, X1: 1}, t: 0.2, y: {Y0: 0}, note: '동시에 누르면 정지 우선'}],
    sol: [RUNG([[LA('X0'), LA('Y0')], LB('X1')], {d: 'Y0'})]
  },
  {
    id: 'interlock', t: '2. 정·역 인터록', lv: '기초',
    goal: 'X0 를 누르면 정회전 Y0, X1 을 누르면 역회전 Y1 이 유지됩니다. 한쪽이 돌고 있으면 반대쪽은 켜지지 않아야 하며(인터록), X2 로 정지합니다.',
    io: [['X0', '정회전 PB'], ['X1', '역회전 PB'], ['X2', '정지 PB'], ['Y0', '정회전 MC'], ['Y1', '역회전 MC']],
    never: s => s.y[0] && s.y[1] ? 'Y0 와 Y1 이 동시에 켜졌습니다 (인터록 없음)' : '',
    steps: [...pulse('X0', '정회전 시작 → Y0 ON', {y: {Y0: 1, Y1: 0}}), ...pulse('X1', '정회전 중 역회전 버튼 → 무시', {y: {Y0: 1, Y1: 0}}),
      ...pulse('X2', '정지 → 모두 OFF', {y: {Y0: 0, Y1: 0}}), ...pulse('X1', '역회전 시작 → Y1 ON', {y: {Y0: 0, Y1: 1}}),
      ...pulse('X0', '역회전 중 정회전 버튼 → 무시', {y: {Y0: 0, Y1: 1}}), ...pulse('X2', '정지', {y: {Y1: 0}})],
    sol: [RUNG([[LA('X0'), LA('Y0')], LB('X2'), LB('Y1')], {d: 'Y0'}), RUNG([[LA('X1'), LA('Y1')], LB('X2'), LB('Y0')], {d: 'Y1'})]
  },
  {
    id: 'ondelay', t: '3. ON 딜레이 타이머', lv: '타이머',
    goal: 'X0 를 누르고 있으면 3초 뒤에 Y0 가 켜집니다. 손을 떼면 바로 꺼집니다.',
    io: [['X0', '스위치'], ['Y0', '부저']],
    steps: [{x: {X0: 1}, t: 2.6, y: {Y0: 0}, note: '3초 전에는 OFF'}, {t: 0.6, y: {Y0: 1}, note: '3초가 지나면 ON'},
      {x: {X0: 0}, t: 0.2, y: {Y0: 0}, note: '스위치를 놓으면 OFF'}],
    sol: [RUNG([LA('X0')], {d: 'T0', k: 30}), RUNG([LA('T0')], {d: 'Y0'})]
  },
  {
    id: 'offdelay', t: '4. OFF 딜레이 (계단등)', lv: '타이머',
    goal: 'X0 를 한 번 누르면 Y0 가 즉시 켜지고, 5초 뒤에 자동으로 꺼집니다.',
    io: [['X0', '계단 스위치'], ['Y0', '계단 조명']],
    steps: [...pulse('X0', '누르면 즉시 ON', {y: {Y0: 1}}), {t: 4.0, y: {Y0: 1}, note: '4초 뒤에도 켜져 있음'},
      {t: 1.3, y: {Y0: 0}, note: '5초가 지나면 OFF'}, {t: 1.0, y: {Y0: 0}, note: '다시 켜지지 않음'}],
    sol: [RUNG([[LA('X0'), LA('Y0')], LB('T0')], {d: 'Y0'}), RUNG([LA('Y0')], {d: 'T0', k: 50})]
  },
  {
    id: 'counter', t: '5. 카운터 (5개 도착)', lv: '카운터',
    goal: '센서 X0 가 5번 감지되면 완료 램프 Y0 가 켜집니다. X1 을 누르면 개수를 0으로 되돌리고 Y0 도 꺼집니다.',
    io: [['X0', '제품 센서'], ['X1', '리셋 PB'], ['Y0', '완료 램프']],
    steps: [...pulse('X0', ''), ...pulse('X0', ''), ...pulse('X0', ''), ...pulse('X0', '4개 감지 → 아직 OFF', {y: {Y0: 0}}),
      ...pulse('X0', '5개 감지 → Y0 ON', {y: {Y0: 1}}), ...pulse('X1', '리셋 → OFF', {y: {Y0: 0}}),
      ...pulse('X0', '리셋 후 1개 → OFF', {y: {Y0: 0}})],
    sol: [RUNG([LA('X0')], {d: 'C0', k: 5}), RUNG([LA('C0')], {d: 'Y0'}), RUNG([LA('X1')], {op: 'RST', d: 'C0'})]
  },
  {
    id: 'flicker', t: '6. 플리커 (점멸)', lv: '타이머',
    goal: 'X0 가 켜져 있는 동안 Y0 가 0.5초 켜짐 / 0.5초 꺼짐을 반복합니다. X0 를 끄면 Y0 도 꺼집니다.',
    io: [['X0', '경보 스위치'], ['Y0', '경광등']],
    steps: [{x: {X0: 1}, t: 3.05, rise: {Y0: [3, 4]}, note: '3초 동안 3~4번 켜짐 (1초 주기)'},
      {x: {X0: 0}, t: 0.2, y: {Y0: 0}, note: '스위치 OFF → 소등'}, {t: 1.5, rise: {Y0: [0, 0]}, note: '꺼진 뒤에는 점멸하지 않음'}],
    sol: [RUNG([LA('X0'), LB('T1')], {d: 'T0', k: 5}), RUNG([LA('T0')], {d: 'T1', k: 5}), RUNG([LA('X0'), LB('T0')], {d: 'Y0'})]
  },
  {
    id: 'sequence', t: '7. 순차 점등 (2초 간격)', lv: '타이머',
    goal: 'X0 를 한 번 누르면 Y0 → Y1 → Y2 순서로 2초씩 하나만 켜지고, 마지막이 끝나면 모두 꺼집니다.',
    io: [['X0', '시작 PB'], ['Y0', '1단계'], ['Y1', '2단계'], ['Y2', '3단계']],
    steps: [...pulse('X0', ''), {t: 0.8, y: {Y0: 1, Y1: 0, Y2: 0}, note: '1초: Y0 만 ON'}, {t: 2.0, y: {Y0: 0, Y1: 1, Y2: 0}, note: '3초: Y1 만 ON'},
      {t: 2.0, y: {Y0: 0, Y1: 0, Y2: 1}, note: '5초: Y2 만 ON'}, {t: 2.0, y: {Y0: 0, Y1: 0, Y2: 0}, note: '7초: 모두 OFF'}],
    sol: [RUNG([[LA('X0'), LA('M0')], LB('T2')], {d: 'M0'}), RUNG([LA('M0')], {d: 'T0', k: 20}), RUNG([LA('M0')], {d: 'T1', k: 40}),
      RUNG([LA('M0')], {d: 'T2', k: 60}), RUNG([LA('M0'), LB('T0')], {d: 'Y0'}), RUNG([LA('T0'), LB('T1')], {d: 'Y1'}), RUNG([LA('T1'), LB('T2')], {d: 'Y2'})]
  },
  {
    id: 'toggle', t: '8. 원버튼 ON/OFF (토글)', lv: '펄스',
    goal: '버튼 X0 하나로 누를 때마다 Y0 가 켜짐 ↔ 꺼짐을 바꿉니다. 상승 펄스 접점(↑) 이나 PLS 를 써 보세요.',
    io: [['X0', '토글 PB'], ['Y0', '조명']],
    steps: [...pulse('X0', '1번 누름 → ON', {y: {Y0: 1}}), {x: {X0: 1}, t: 0.6, y: {Y0: 0}, note: '2번째로 누르고 있는 동안 → OFF (깜빡이지 않음)'},
      {x: {X0: 0}, t: 0.2, y: {Y0: 0}, note: '손 떼도 OFF'}, ...pulse('X0', '3번 누름 → ON', {y: {Y0: 1}})],
    sol: [RUNG([LP('X0')], {op: 'PLS', d: 'M0'}), RUNG([[LA('M0'), LA('Y0')], [LB('M0'), LB('Y0')]], {d: 'Y0'})]
  },
  {
    id: 'quiz', t: '9. 선입력 우선 (퀴즈 버저)', lv: '응용',
    goal: '세 참가자 버튼 X0·X1·X2 중 먼저 누른 사람의 램프(Y0·Y1·Y2)만 켜지고 나머지는 무시됩니다. 사회자 X3 으로 초기화합니다.',
    io: [['X0~X2', '참가자 PB'], ['X3', '사회자 리셋'], ['Y0~Y2', '참가자 램프']],
    steps: [...pulse('X1', 'X1 먼저 → Y1 ON', {y: {Y0: 0, Y1: 1, Y2: 0}}), ...pulse('X0', '늦게 누른 X0 무시', {y: {Y0: 0, Y1: 1}}),
      ...pulse('X3', '리셋 → 모두 OFF', {y: {Y0: 0, Y1: 0, Y2: 0}}), ...pulse('X2', 'X2 먼저 → Y2 ON', {y: {Y0: 0, Y1: 0, Y2: 1}})],
    sol: [0, 1, 2].map(i => RUNG([[LA('X' + i), LA('Y' + i)], LB('X3'), ...[0, 1, 2].filter(j => j !== i).map(j => LB('Y' + j))], {d: 'Y' + i}))
  },
  {
    id: 'count-data', t: '10. 생산 수량 (D 레지스터·비교)', lv: '데이터',
    goal: '센서 X0 가 켜질 때마다 D0 에 1 을 더합니다. D0 가 5 이상이면 Y0(목표 달성)를 켜고, X1 을 누르면 D0 를 0 으로 되돌립니다.',
    io: [['X0', '제품 센서'], ['X1', '리셋 PB'], ['Y0', '목표 달성'], ['D0', '생산 수량']],
    steps: [...pulse('X0', ''), ...pulse('X0', '', {d: {D0: 2}}), {x: {X0: 1}, t: 0.6, d: {D0: 3}, note: '누르고 있어도 한 번만 증가'},
      {x: {X0: 0}, t: 0.2}, ...pulse('X0', '4개 → Y0 OFF', {y: {Y0: 0}, d: {D0: 4}}), ...pulse('X0', '5개 → Y0 ON', {y: {Y0: 1}, d: {D0: 5}}),
      ...pulse('X1', '리셋 → D0=0, Y0 OFF', {y: {Y0: 0}, d: {D0: 0}})],
    sol: [RUNG([LA('X0')], {op: 'INCP', d: 'D0'}), RUNG([LCMP('>=', 'D0', 'K5')], {d: 'Y0'}), RUNG([LA('X1')], {op: 'MOV', s: 'K0', d: 'D0'})]
  },
  {
    id: 'conveyor', t: '11. 컨베이어 불량 분류', lv: '공정',
    goal: 'X0(시작)로 컨베이어 모터 Y0 를 돌리고 X1(정지)로 멈춥니다. 푸셔 위치 센서 X3 과 불량 판별 센서 X4 가 함께 켜지면 푸셔 Y1 을 0.5초 동안 내밀고, 입구 센서 X2 가 켜질 때마다 투입 수량 D0 를 1 증가합니다. 양품(X4 OFF)은 밀어내면 안 됩니다.',
    io: [['X0', '시작 PB'], ['X1', '정지 PB'], ['X2', 'S1 입구 센서'], ['X3', 'S2 푸셔 위치'], ['X4', 'S3 불량 판별'], ['Y0', '컨베이어 모터'], ['Y1', '푸셔 SOL'], ['D0', '투입 수량']],
    steps: [...pulse('X0', '시작 → 모터 ON', {y: {Y0: 1, Y1: 0}}), {x: {X3: 1}, t: 0.3, y: {Y1: 0}, note: '양품 도착 → 푸셔 동작 안 함'},
      {x: {X3: 0}, t: 0.2}, {x: {X3: 1, X4: 1}, t: 0.1, y: {Y1: 1}, note: '불량 도착 → 푸셔 ON'}, {x: {X3: 0, X4: 0}, t: 0.2, y: {Y1: 1}, note: '센서가 꺼져도 푸셔 유지'},
      {t: 0.5, y: {Y1: 0}, note: '0.5초 뒤 푸셔 복귀'}, ...pulse('X2', ''), ...pulse('X2', '입구 센서 2회 → D0=2', {d: {D0: 2}}),
      ...pulse('X1', '정지 → 모터 OFF', {y: {Y0: 0}})],
    sol: [RUNG([[LA('X0'), LA('M0')], LB('X1')], {d: 'M0'}), RUNG([LA('M0')], {d: 'Y0'}), RUNG([LA('X3'), LA('X4')], {d: 'M2'}),
      RUNG([[LA('M2'), LA('M1')], LB('T1')], {d: 'M1'}), RUNG([LA('M1')], {d: 'T1', k: 5}), RUNG([LA('M1')], {d: 'Y1'}),
      RUNG([LA('X2')], {op: 'INCP', d: 'D0'})]
  },
  {
    id: 'level-onoff', t: '12. 수위 ON/OFF 제어 (히스테리시스)', lv: '공정',
    goal: '하한 스위치 X0(L) 가 켜지면 펌프 Y0 를 돌리고, 상한 스위치 X1(H) 가 켜지면 멈춥니다. 그 사이 수위에서는 직전 상태를 유지합니다. 상한 경보 X1 이 켜진 동안에는 절대 펌프가 돌면 안 됩니다.',
    io: [['X0', 'L 하한 스위치 (≤20%)'], ['X1', 'H 상한 스위치 (≥80%)'], ['Y0', '급수 펌프']],
    never: s => s.x[1] && s.y[0] ? 'H 가 켜졌는데 펌프가 돌고 있습니다' : '',
    steps: [{x: {X0: 1}, t: 0.2, y: {Y0: 1}, note: '하한 도달 → 펌프 ON'}, {x: {X0: 0}, t: 0.5, y: {Y0: 1}, note: '수위가 올라가 L 이 꺼져도 계속 급수'},
      {x: {X1: 1}, t: 0.2, y: {Y0: 0}, note: '상한 도달 → 펌프 OFF'}, {x: {X1: 0}, t: 0.5, y: {Y0: 0}, note: '수위가 내려가 H 가 꺼져도 정지 유지'},
      {x: {X0: 1}, t: 0.2, y: {Y0: 1}, note: '다시 하한 → 펌프 ON'}],
    sol: [RUNG([[LA('X0'), LA('Y0')], LB('X1')], {d: 'Y0'})]
  },
  {
    id: 'level-analog', t: '13. 아날로그 수위 제어 (D60·D61)', lv: '아날로그',
    goal: '수위 센서 값 D60(0~4000 = 0~100%)으로 제어합니다. D60 이 1600(40%) 미만이면 펌프 Y0 ON, 2400(60%) 초과면 OFF, 그 사이는 유지합니다. D60 이 3800 이상이면 경보 Y1 을 켭니다. 또한 펌프 아날로그 출력 D61 에 4000 − D60 을 넣어 수위가 낮을수록 세게 돌게 하세요.',
    io: [['D60', '수위 AI (0~4000)'], ['D61', '펌프 AO (0~4000)'], ['Y0', '펌프 운전'], ['Y1', '고수위 경보']],
    steps: [{dset: {D60: 1000}, t: 0.1, y: {Y0: 1, Y1: 0}, d: {D61: 3000}, note: '25% → 펌프 ON, D61=3000'},
      {dset: {D60: 2000}, t: 0.1, y: {Y0: 1}, d: {D61: 2000}, note: '50% (상승 중) → 펌프 유지'},
      {dset: {D60: 2500}, t: 0.1, y: {Y0: 0}, note: '62.5% → 펌프 OFF'},
      {dset: {D60: 2000}, t: 0.1, y: {Y0: 0}, note: '50% (하강 중) → 정지 유지'},
      {dset: {D60: 3900}, t: 0.1, y: {Y1: 1}, note: '97.5% → 고수위 경보 ON'},
      {dset: {D60: 1500}, t: 0.1, y: {Y0: 1, Y1: 0}, d: {D61: 2500}, note: '37.5% → 경보 OFF, 펌프 다시 ON'}],
    sol: [RUNG([LCMP('<', 'D60', 'K1600')], {op: 'SET', d: 'Y0'}), RUNG([LCMP('>', 'D60', 'K2400')], {op: 'RST', d: 'Y0'}),
      RUNG([LCMP('>=', 'D60', 'K3800')], {d: 'Y1'}), RUNG([LA('M8000')], {op: 'SUB', s: 'K4000', s2: 'D60', d: 'D61'})]
  },
  {
    id: 'barcode', t: '14. 바코드 분류 (D62)', lv: '데이터',
    goal: '컨베이어 Y0 는 X0(시작)/X1(정지)로 운전합니다. 푸셔 위치 센서 X3 이 켜졌을 때 바코드 값 D62 가 2(불량 코드)이면 푸셔 Y1 을 0.5초 내밉니다. 코드 1(양품)은 통과시키고, 밀어낸 불량 수를 D10 에 셉니다.',
    io: [['X0', '시작 PB'], ['X1', '정지 PB'], ['X3', 'S2 푸셔 위치'], ['D62', '바코드 (1 양품, 2 불량)'], ['Y0', '컨베이어'], ['Y1', '푸셔'], ['D10', '불량 배출 수']],
    steps: [...pulse('X0', '시작 → 모터 ON', {y: {Y0: 1}}), {x: {X3: 1}, dset: {D62: 1}, t: 0.3, y: {Y1: 0}, note: '코드 1 → 푸셔 동작 안 함'},
      {x: {X3: 0}, dset: {D62: 0}, t: 0.2}, {x: {X3: 1}, dset: {D62: 2}, t: 0.1, y: {Y1: 1}, note: '코드 2 → 푸셔 ON'},
      {x: {X3: 0}, dset: {D62: 0}, t: 0.2, y: {Y1: 1}, note: '센서가 꺼져도 푸셔 유지'}, {t: 0.5, y: {Y1: 0}, d: {D10: 1}, note: '0.5초 뒤 복귀, D10=1'},
      {x: {X3: 1}, dset: {D62: 2}, t: 0.3}, {x: {X3: 0}, dset: {D62: 0}, t: 0.8, d: {D10: 2}, note: '두 번째 불량 → D10=2'},
      ...pulse('X1', '정지 → 모터 OFF', {y: {Y0: 0}})],
    sol: [RUNG([[LA('X0'), LA('M0')], LB('X1')], {d: 'M0'}), RUNG([LA('M0')], {d: 'Y0'}), RUNG([LA('X3'), LCMP('=', 'D62', 'K2')], {d: 'M2'}),
      RUNG([[LA('M2'), LA('M1')], LB('T1')], {d: 'M1'}), RUNG([LA('M1')], {d: 'T1', k: 5}), RUNG([LA('M1')], {d: 'Y1'}),
      RUNG([LA('M1')], {op: 'INCP', d: 'D10'})]
  }
];

/* ---------- 채점 실행 ---------- */
function runChallenge(prog, ch, scanMs = 10) {
  const s = newPlcState(8, 8), dt = scanMs / 1000, res = [];
  let neverMsg = '', tAll = 0;
  const get = (k) => {
    const d = parseDev(k);
    if (!d) return null;
    return d.t === 'Y' ? +!!s.y[d.n] : d.t === 'M' ? +!!s.m[d.n] : d.t === 'D' ? s.d[d.n] : null;
  };
  for (const st of ch.steps) {
    if (st.x) for (const k in st.x) { const d = parseDev(k); if (d && d.t === 'X') s.x[d.n] = !!st.x[k]; }
    if (st.dset) for (const k in st.dset) { const d = parseDev(k); if (d && d.t === 'D') s.d[d.n] = st.dset[k]; }
    const rises = {}, prev = {};
    if (st.rise) for (const k in st.rise) { rises[k] = 0; prev[k] = get(k); }
    const n = Math.max(1, Math.round((st.t || 0) / dt));
    for (let i = 0; i < n; i++) {
      ladderScan(s, prog, dt, DEV_LIM); tAll += dt;
      if (ch.never && !neverMsg) { const m = ch.never(s); if (m) neverMsg = `${m} (${tAll.toFixed(2)}초)`; }
      if (st.rise) for (const k in st.rise) { const v = get(k); if (v && !prev[k]) rises[k]++; prev[k] = v; }
    }
    if (!st.note) continue;
    const bad = [];
    for (const grp of ['y', 'm', 'd']) if (st[grp]) for (const k in st[grp]) {
      const v = get(k), want = grp === 'd' ? st[grp][k] : +!!st[grp][k];
      if (v !== want) bad.push(grp === 'd' ? `${k}=${v} (기대 ${want})` : `${k} ${v ? 'ON' : 'OFF'} (기대 ${want ? 'ON' : 'OFF'})`);
    }
    if (st.rise) for (const k in st.rise) { const [a, b] = st.rise[k]; if (rises[k] < a || rises[k] > b) bad.push(`${k} 켜진 횟수 ${rises[k]}회 (기대 ${a === b ? a : a + '~' + b}회)`); }
    res.push({note: st.note, ok: !bad.length, why: bad.join(', ')});
  }
  if (ch.never) res.push({note: '전체 구간 안전 조건', ok: !neverMsg, why: neverMsg});
  return {ok: res.every(r => r.ok), res};
}

/* ---------- 니모닉(IL, 미쓰비시 표기) 변환 ---------- */
function ctIL(ct, head) {
  if (ct.t === 'CMP') return `${head === 'LD' ? 'LD' : head === 'OR' ? 'OR' : 'AND'}${ct.op || '='} ${ct.a} ${ct.b}`;
  const suf = {NO: '', NC: 'I', P: 'P', F: 'F'}[ct.t] || '';
  const base = head === 'AND' ? (suf === 'I' ? 'ANI' : 'AND' + suf) : head + suf;
  return `${base} ${ct.d}`;
}
function coilIL(coil) {
  const op = coil.op || 'OUT', args = (COIL_OPS[op] || {args: ['d']}).args.map(a => coil[a]);
  if (op === 'OUT' && /^[TC]/i.test(coil.d)) args.push('K' + (coil.k || 10));
  return `${op} ${args.join(' ')}`;
}
function toIL(prog) {
  const out = [];
  prog.forEach((r, ri) => {
    out.push(`; 렁 ${ri}`);
    r.cols.forEach((col, ci) => {
      if (!col.length) return;
      if (ci === 0) { out.push(ctIL(col[0], 'LD')); col.slice(1).forEach(ct => out.push(ctIL(ct, 'OR'))); }
      else if (col.length === 1) out.push(ctIL(col[0], 'AND'));
      else { out.push(ctIL(col[0], 'LD')); col.slice(1).forEach(ct => out.push(ctIL(ct, 'OR'))); out.push('ANB'); }
    });
    out.push(coilIL(r.coil));
  });
  out.push('END');
  return out.join('\n');
}

/* ---------- 자동 창고 예제 래더 (D20 = 공정 단계 번호) ----------
   입고: 1 입고품 집기 → 2 빈 칸으로 이동 → 3 칸에 놓기 → 4 입출고대 복귀
   출고: 12 재고 칸으로 이동 → 13 집기 → 14 입출고대 복귀 → 15 출고대에 내려놓기 */
const STEP = n => LCMP('=', 'D20', 'K' + n);
const WH_SOL = [
  RUNG([LA('X3')], {op: 'SET', d: 'M20'}),
  RUNG([STEP(0), LA('X0'), LA('X1'), LB('X2'), LCMP('=', 'D101', 'K0'), LCMP('>', 'D103', 'K0')], {op: 'MOV', s: 'K1', d: 'D20'}),
  RUNG([STEP(0), LA('M20'), LA('X1'), LB('X2'), LCMP('=', 'D101', 'K0'), LCMP('>', 'D104', 'K0')], {op: 'MOV', s: 'K12', d: 'D20'}),
  RUNG([STEP(1), LA('X2'), LA('X1')], {op: 'MOV', s: 'K2', d: 'D20'}),
  RUNG([STEP(2)], {op: 'MOV', s: 'D103', d: 'D100'}),
  RUNG([STEP(2), LA('X1'), LCMP('=', 'D101', 'D100')], {op: 'MOV', s: 'K3', d: 'D20'}),
  RUNG([STEP(3), LB('X2'), LA('X1')], {op: 'MOV', s: 'K4', d: 'D20'}),
  RUNG([[STEP(4), STEP(14)]], {op: 'MOV', s: 'K0', d: 'D100'}),
  RUNG([STEP(4), LA('X1'), LCMP('=', 'D101', 'K0')], {op: 'MOV', s: 'K0', d: 'D20'}),
  RUNG([STEP(12)], {op: 'MOV', s: 'D104', d: 'D100'}),
  RUNG([STEP(12), LA('X1'), LCMP('=', 'D101', 'D100')], {op: 'MOV', s: 'K13', d: 'D20'}),
  RUNG([STEP(13), LA('X2'), LA('X1')], {op: 'MOV', s: 'K14', d: 'D20'}),
  RUNG([STEP(14), LA('X1'), LCMP('=', 'D101', 'K0')], {op: 'MOV', s: 'K15', d: 'D20'}),
  RUNG([STEP(15), LB('X2'), LA('X1')], {op: 'RST', d: 'M20'}),
  RUNG([STEP(15), LB('X2'), LA('X1')], {op: 'MOV', s: 'K0', d: 'D20'}),
  RUNG([[STEP(2), STEP(4), STEP(12), STEP(14)]], {d: 'Y0'}),
  RUNG([[STEP(1), STEP(3), STEP(13), STEP(15)]], {d: 'Y1'})
];
