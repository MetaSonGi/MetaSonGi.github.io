'use strict';
/* =========================================================
   PLC 가이드 (래더 기초 · 브랜드별 설정법 · 래더 작성법)
   ========================================================= */

/* ---------- 래더도 그리기 (SVG) ----------
   rung = {note, cols: [[{t:'NO'|'NC', d, c}], ...], coil: {op:'OUT'|'SET'|'RST'|'BOX', d, c, k, lines}} */
function ladderSVG(rungs) {
  const CW = 100, RH = 62, X0 = 22, COILW = 150;
  const ncol = Math.max(1, ...rungs.map(r => r.cols.length));
  const XC = X0 + ncol * CW, XR = XC + COILW, W = XR + 14;
  let y0 = 6, out = '';
  const e = s => esc(s == null ? '' : s);
  for (const r of rungs) {
    const par = Math.max(1, ...r.cols.map(c => c.length));
    if (r.note) { out += `<text x="${X0 + 4}" y="${y0 + 12}" class="gN">${e(r.note)}</text>`; y0 += 18; }
    const base = y0 + 30, h = (par - 1) * RH + 56;
    r.cols.forEach((col, ci) => {
      const x = X0 + ci * CW;
      col.forEach((ct, j) => {
        const y = base + j * RH, cx = x + CW / 2;
        out += `<path d="M${x} ${y}H${cx - 8}M${cx + 8} ${y}H${x + CW}" class="gW"/>
          <path d="M${cx - 8} ${y - 12}V${y + 12}M${cx + 8} ${y - 12}V${y + 12}" class="gC"/>
          ${ct.t === 'NC' ? `<path d="M${cx - 11} ${y + 12}L${cx + 11} ${y - 12}" class="gC"/>` : ''}
          <text x="${cx}" y="${y - 17}" class="gD">${e(ct.d)}</text>${ct.c ? `<text x="${cx}" y="${y + 27}" class="gM">${e(ct.c)}</text>` : ''}`;
      });
      if (col.length > 1) {
        const yl = base + (col.length - 1) * RH;
        out += `<path d="M${x} ${base}V${yl}M${x + CW} ${base}V${yl}" class="gW"/>`;
      }
    });
    // 접점 열이 가장 긴 렁보다 짧으면 마지막 접점에서 코일까지 선을 이어 줌
    if (r.cols.length < ncol) out += `<path d="M${X0 + r.cols.length * CW} ${base}H${XC}" class="gW"/>`;
    const c = r.coil, cx = XC + COILW / 2;
    if (c.op === 'BOX') {
      const lines = c.lines || [c.d], bh = lines.length * 15 + 10, bw = 112;
      out += `<path d="M${XC} ${base}H${cx - bw / 2}" class="gW"/><rect x="${cx - bw / 2}" y="${base - bh / 2}" width="${bw}" height="${bh}" class="gB"/>
        ${lines.map((t, i) => `<text x="${cx}" y="${base - bh / 2 + 17 + i * 15}" class="${i ? 'gBt2' : 'gBt'}">${e(t)}</text>`).join('')}
        <path d="M${cx + bw / 2} ${base}H${XR}" class="gW"/>${c.c ? `<text x="${cx}" y="${base + bh / 2 + 13}" class="gM">${e(c.c)}</text>` : ''}`;
    } else {
      const L = {SET: 'S', RST: 'R'}[c.op] || '';
      out += `<path d="M${XC} ${base}H${cx - 12}M${cx + 12} ${base}H${XR}" class="gW"/>
        <path d="M${cx - 6} ${base - 13}Q${cx - 16} ${base} ${cx - 6} ${base + 13}M${cx + 6} ${base - 13}Q${cx + 16} ${base} ${cx + 6} ${base + 13}" class="gC"/>
        ${L ? `<text x="${cx}" y="${base + 5}" class="gBt">${L}</text>` : ''}
        <text x="${cx}" y="${base - 18}" class="gD">${e(c.d)}${c.k ? '  ' + e(c.k) : ''}</text>${c.c ? `<text x="${cx}" y="${base + 28}" class="gM">${e(c.c)}</text>` : ''}`;
    }
    out += `<path d="M${X0} ${y0}V${y0 + h}M${XR} ${y0}V${y0 + h}" class="gR"/>`;
    y0 += h + 10;
  }
  return `<div class="gLad"><svg viewBox="0 0 ${W} ${y0}" width="${W}" height="${y0}">${out}</svg></div>`;
}
const NO = (d, c) => ({t: 'NO', d, c}), NC = (d, c) => ({t: 'NC', d, c});
const OUT = (d, c, k) => ({op: 'OUT', d, c, k}), BOX = (lines, c) => ({op: 'BOX', lines, c});

/* ---------- 실습 과제 예제 (브랜드별 주소) ---------- */
function exampleRungs(a) {
  return [
    {note: '렁 0 — 운전 자기유지 (시작 PB1 / 정지 PB2)', cols: [[NO(a.pb1, 'PB1 시작'), NO(a.run, '운전 중')], [NC(a.pb2, 'PB2 정지')]], coil: OUT(a.run, '운전 중')},
    {note: '렁 1 — 후진단(A0)에 있으면 전진', cols: [[NO(a.run, '운전 중')], [NO(a.a0, 'LS A0')]], coil: OUT(a.fwd, '전진 → Y1')},
    {note: '렁 2 — 전진단(A1)에서 1초 대기', cols: [[NO(a.a1, 'LS A1')]], coil: a.timer},
    {note: '렁 3 — 1초 지나면 후진', cols: [[NO(a.tq, '타이머 완료')]], coil: OUT(a.bwd, '후진 → Y2')},
  ];
}
function mapTable(rows) {
  return `<table class="gT"><tr><th>시뮬레이터</th><th>PLC 주소</th><th>의미</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td><code>${r[1]}</code></td><td>${r[2]}</td></tr>`).join('')}</table>`;
}

/* ---------- 내용 ---------- */
const GUIDE = [
  {id: 'basics', t: '래더 기초', html: () => `
<h2>래더 다이어그램이란?</h2>
<p>릴레이 회로도를 옆으로 눕힌 모양의 PLC 프로그램입니다. <b>왼쪽 세로선(모선)에서 전기가 흘러</b> 접점을 지나 <b>오른쪽 코일</b>에 닿으면 그 코일이 ON 됩니다.
한 줄을 <b>렁(rung)</b> 이라고 합니다.</p>
${ladderSVG([{cols: [[NO('X0', '푸시버튼')]], coil: OUT('Y0', '램프')}])}
<p>위 렁은 "X0 이 ON 이면 Y0 을 ON" 이라는 뜻입니다.</p>

<h3>기본 기호</h3>
<table class="gT">
<tr><th>기호</th><th>이름</th><th>뜻</th></tr>
<tr><td><code>─┤ ├─</code></td><td>a접점 (NO, 평상시 열림)</td><td>디바이스가 <b>ON</b> 이면 통전</td></tr>
<tr><td><code>─┤/├─</code></td><td>b접점 (NC, 평상시 닫힘)</td><td>디바이스가 <b>OFF</b> 이면 통전</td></tr>
<tr><td><code>─( )─</code></td><td>출력 코일 (OUT)</td><td>렁이 통전되는 동안 ON</td></tr>
<tr><td><code>─(S)─</code> / <code>─(R)─</code></td><td>SET / RST</td><td>한 번 통전되면 ON 유지 / OFF 로 되돌림</td></tr>
</table>

<h3>직렬(AND) 과 병렬(OR)</h3>
${ladderSVG([{note: '직렬 = AND : X0 그리고 X1 이 모두 ON', cols: [[NO('X0')], [NO('X1')]], coil: OUT('Y0')},
  {note: '병렬 = OR : X0 또는 X1 중 하나라도 ON', cols: [[NO('X0'), NO('X1')]], coil: OUT('Y1')}])}

<h3>디바이스(주소) 종류</h3>
<table class="gT">
<tr><th>종류</th><th>미쓰비시</th><th>지멘스</th><th>옴론</th><th>설명</th></tr>
<tr><td>입력</td><td>X0</td><td>%I0.0</td><td>0.00</td><td>실제 입력 단자 (버튼·센서)</td></tr>
<tr><td>출력</td><td>Y0</td><td>%Q0.0</td><td>100.00</td><td>실제 출력 단자 (솔레노이드·램프)</td></tr>
<tr><td>내부 릴레이</td><td>M0</td><td>%M0.0</td><td>W0.00</td><td>프로그램 안에서만 쓰는 비트</td></tr>
<tr><td>타이머</td><td>T0</td><td>TON (IEC)</td><td>TIM 0000</td><td>시간 지연</td></tr>
<tr><td>카운터</td><td>C0</td><td>CTU (IEC)</td><td>CNT 0000</td><td>횟수 세기</td></tr>
</table>

<h3>PLC 는 이렇게 동작합니다 (스캔)</h3>
<ol><li>입력 단자 상태를 한꺼번에 읽고</li><li>렁 0 부터 <b>위에서 아래로, 왼쪽에서 오른쪽으로</b> 차례대로 계산한 뒤</li><li>결과를 출력 단자로 내보냅니다.</li></ol>
<p>이 과정을 수 ms 마다 반복합니다. 그래서 <b>같은 코일을 두 렁에서 OUT 하면(이중 코일)</b> 아래쪽 렁의 결과만 남습니다. 한 코일은 한 번만 쓰세요.</p>
`},
  {id: 'patterns', t: '자주 쓰는 회로 6가지', html: () => `
<p>실습 과제 대부분은 아래 6가지 패턴의 조합입니다. (주소는 이 시뮬레이터 내장 PLC 기준 — 각 브랜드 주소로 바꿔 쓰면 됩니다)</p>
<h3>① 직접 출력</h3>
${ladderSVG([{cols: [[NO('X0', 'PB1')]], coil: OUT('Y0', '솔레노이드')}])}
<p>버튼을 누르고 있는 동안만 출력. 손을 떼면 꺼집니다. (실습 과제 1)</p>

<h3>② 자기유지 — 시작/정지</h3>
${ladderSVG([{cols: [[NO('X0', 'PB1 시작'), NO('Y0', '자기유지')], [NC('X1', 'PB2 정지')]], coil: OUT('Y0', '운전')}])}
<p>PB1 을 잠깐 누르면 Y0 이 켜지고, Y0 자신의 a접점이 PB1 과 병렬로 들어가 <b>손을 떼도 계속 ON</b> 입니다. 정지 버튼(b접점)을 누르면 끊어집니다.
<b>정지가 시작보다 우선</b> 하도록 정지 접점을 직렬로 둡니다. (실습 과제 2)</p>

<h3>③ 인터록 — 동시에 켜지면 안 될 때</h3>
${ladderSVG([{note: '정회전', cols: [[NO('X0', 'PB 정'), NO('Y0')], [NC('X2', '정지')], [NC('Y1', '역회전 중 아님')]], coil: OUT('Y0', '정회전')},
  {note: '역회전', cols: [[NO('X1', 'PB 역'), NO('Y1')], [NC('X2', '정지')], [NC('Y0', '정회전 중 아님')]], coil: OUT('Y1', '역회전')}])}
<p>서로의 <b>b접점</b>을 상대 회로에 넣어, 한쪽이 켜져 있으면 다른 쪽이 켜지지 못하게 합니다. 모터 정·역 운전의 기본입니다. (실습 과제 12·13)</p>

<h3>④ 타이머 — ON 딜레이</h3>
${ladderSVG([{cols: [[NO('X3', 'LS A1')]], coil: OUT('T0', '1초 타이머', 'K10')}, {cols: [[NO('T0', '시간 경과')]], coil: OUT('Y1', '후진')}])}
<p>입력이 ON 인 동안 시간을 재고, 설정 시간이 지나면 T0 접점이 ON 됩니다. 입력이 꺼지면 처음부터 다시 잽니다.
K10 = 1초 (100ms 단위). (실습 과제 5)</p>

<h3>⑤ 카운터 — 횟수 세기</h3>
${ladderSVG([{note: '세기', cols: [[NO('X3', 'LS A1')]], coil: OUT('C0', '3회', 'K3')}, {note: '리셋', cols: [[NO('X4', '리셋 버튼')]], coil: {op: 'RST', d: 'C0'}},
  {note: '도달', cols: [[NO('C0', '3회 도달')]], coil: OUT('Y2', '부저')}])}
<p>입력이 OFF→ON 될 때마다 1씩 셉니다. 설정값에 도달하면 C0 접점이 ON. <b>RST</b> 로 0 으로 되돌립니다. (실습 과제 7)</p>

<h3>⑥ SET / RST — 유지 출력</h3>
${ladderSVG([{cols: [[NO('X0', '시작')]], coil: {op: 'SET', d: 'M0', c: '운전 ON 유지'}}, {cols: [[NO('X1', '정지')]], coil: {op: 'RST', d: 'M0', c: '운전 OFF'}}])}
<p>자기유지와 같은 효과를 명령 두 개로 만듭니다. 순서 제어(공정 단계)에서 자주 씁니다.</p>
`},
  {id: 'builtin', t: '내장 래더 편집기', html: () => `
<p>이 시뮬레이터 안에서 바로 래더를 작성해 볼 수 있습니다. 실제 PLC 없이 연습할 때 사용하세요.</p>
<h3>어디서 여나요?</h3>
<ul><li><b>PLC (래더)</b> 모듈의 <b>래더 편집</b> 버튼 (실습 과제 8)</li>
<li>실제 PLC 연동 모듈에서 "브리지가 없을 때" 를 <b>내장 래더로 대신 운전</b> 으로 바꾸면 나오는 <b>내장 래더 편집</b> 버튼</li></ul>
<h3>작성 방법</h3>
<table class="gT">
<tr><th>할 일</th><th>방법</th></tr>
<tr><td>렁 추가</td><td>아래 <b>+ 렁 추가</b></td></tr>
<tr><td>직렬(AND) 접점 추가</td><td>렁 안의 <b>+ 접점</b></td></tr>
<tr><td>병렬(OR) 접점 추가</td><td>접점 아래의 <b>+ OR</b></td></tr>
<tr><td>a / b 접점 바꾸기</td><td>접점의 a / b 선택</td></tr>
<tr><td>디바이스 입력</td><td>칸에 <code>X0</code>, <code>M3</code>, <code>T0</code> 처럼 입력 (잘못되면 빨간색)</td></tr>
<tr><td>출력 명령</td><td>오른쪽 코일에서 <b>OUT / SET / RST / PLS / PLF</b> 또는 데이터 명령(MOV·ADD·INC 등) 선택</td></tr>
<tr><td>펄스·비교 접점</td><td>접점 종류에서 <b>↑</b>(상승) <b>↓</b>(하강) <b>비교</b> 선택 — 비교는 <code>D0 &gt;= K10</code> 처럼 입력</td></tr>
<tr><td>실행 제어</td><td>상단 <b>⏸ 일시정지</b> → <b>1스캔</b> 으로 한 스캔씩 실행, <b>스캔</b> 칸에서 주기(ms) 변경</td></tr>
<tr><td>강제 입력</td><td>디바이스 모니터의 X 를 클릭 → 강제 ON → 강제 OFF → 해제 (배선 없이 시험)</td></tr>
<tr><td>자동 채점</td><td>상단 <b>🎯 채점 과제</b> 선택 → 래더 작성 → <b>요구사항 확인</b></td></tr>
<tr><td>코멘트 · 니모닉</td><td>아래 <b>🏷 코멘트</b> 로 디바이스 설명 입력, <b>니모닉 보기</b> 로 LD/AND/OUT 목록 확인·복사</td></tr>
<tr><td>타이머·카운터</td><td>코일에 <code>T0</code> 또는 <code>C0</code> 입력 → K 값 입력 (타이머 K10 = 1초)</td></tr>
<tr><td>삭제 · 순서</td><td>접점에 마우스를 올리면 ×, 렁 오른쪽 ↑ ↓ 🗑</td></tr>
</table>
<h3>모니터</h3>
<p>시뮬레이션이 동작하면 <b>통전 중인 접점은 초록색</b>, <b>켜진 코일은 빨간색</b>으로 바뀝니다. 오른쪽 디바이스 모니터에서 X·Y·M·타이머·카운터 값을 볼 수 있습니다.</p>
<table class="gT"><tr><th>모듈</th><th>입력</th><th>출력</th><th>그 외</th></tr>
<tr><td>PLC (래더)</td><td>X0~X7</td><td>Y0~Y7</td><td rowspan="2">M0~M63, T0~T15, C0~C15, D0~D127<br>특수 M8000·M8002·M8012·M8013</td></tr>
<tr><td>실제 PLC 연동 모듈의 내장 래더</td><td>X0~X15 (=IN0~15)</td><td>Y0~Y15 (=OUT0~15)</td></tr></table>
`},
  {id: 'ref', t: '명령어 참조', html: () => `
<p>내장 래더 편집기에서 쓸 수 있는 명령어입니다. 표기는 미쓰비시(GX Works) 기준이며, <b>니모닉 보기</b> 로 같은 표기의 목록을 얻을 수 있습니다.</p>
<h2>접점 (조건)</h2>
<table class="gT"><tr><th>편집기</th><th>니모닉</th><th>동작</th><th>예</th></tr>
<tr><td>a</td><td><code>LD · AND · OR</code></td><td>디바이스가 ON 이면 통전</td><td><code>LD X0</code></td></tr>
<tr><td>b</td><td><code>LDI · ANI · ORI</code></td><td>디바이스가 OFF 이면 통전</td><td><code>ANI X1</code> (정지 버튼)</td></tr>
<tr><td>↑</td><td><code>LDP · ANDP · ORP</code></td><td>OFF→ON 바뀐 그 스캔만 통전</td><td><code>LDP X0</code> (버튼 1번 = 1회)</td></tr>
<tr><td>↓</td><td><code>LDF · ANDF · ORF</code></td><td>ON→OFF 바뀐 그 스캔만 통전</td><td><code>LDF X0</code> (손을 뗄 때)</td></tr>
<tr><td>비교</td><td><code>LD= · LD&lt;&gt; · LD&gt; · LD&lt; · LD&gt;= · LD&lt;=</code></td><td>두 값을 비교해 참이면 통전</td><td><code>LD&gt;= D0 K10</code></td></tr></table>
<h2>출력 · 데이터 명령</h2>
<table class="gT"><tr><th>명령</th><th>피연산자</th><th>동작</th></tr>
${Object.entries(COIL_OPS).map(([k, d]) => `<tr><td><code>${k}</code></td><td>${d.args.map(a => ({s: 'S', s2: 'S2', d: 'D'})[a]).join(', ')}${k === 'OUT' ? ' (T·C 는 K)' : ''}</td><td>${d.desc}</td></tr>`).join('')}</table>
<div class="gNote"><b>P 가 붙은 명령</b>(MOVP·ADDP·INCP 등)은 조건이 켜지는 순간 1번만 실행됩니다. P 가 없는 INC 를 버튼에 그대로 연결하면 누르고 있는 동안 <b>매 스캔마다</b> 증가하니 주의하세요.</div>
<h2>디바이스</h2>
<table class="gT"><tr><th>디바이스</th><th>범위</th><th>설명</th></tr>
<tr><td>X</td><td>X0~X7 (연동 모듈 X0~X15)</td><td>입력 단자</td></tr>
<tr><td>Y</td><td>Y0~Y7 (연동 모듈 Y0~Y15)</td><td>출력 단자</td></tr>
<tr><td>M</td><td>M0~M63</td><td>내부 릴레이 (비트)</td></tr>
<tr><td>T</td><td>T0~T15</td><td>100ms 타이머 — 접점: 완료 여부, 비교: 현재값 (K10 = 1초)</td></tr>
<tr><td>C</td><td>C0~C15</td><td>카운터 — 접점: 완료 여부, 비교: 현재 카운트</td></tr>
<tr><td>D</td><td>D0~D127</td><td>데이터 레지스터 (16비트 정수 −32768~32767)</td></tr>
<tr><td>K</td><td>K-32768~K32767</td><td>10진 상수</td></tr>
<tr><td>D60</td><td>아날로그 입력</td><td>PLC 속성에서 고른 탱크의 수위 (0~4000 = 0~100%), 매 스캔 갱신</td></tr>
<tr><td>D61</td><td>아날로그 출력</td><td>PLC 속성에서 고른 탱크의 펌프 세기 (0~4000)</td></tr>
<tr><td>D62</td><td>바코드 입력</td><td>고른 컨베이어의 푸셔 위치 부품 코드 (0 없음 · 1 양품 · 2 불량)</td></tr>
<tr><td>D100</td><td>창고 목표 칸 (PLC → 창고)</td><td>0 = 입출고대, 1~9 = 칸 번호. 이동+ 가 켜지는 순간 읽음</td></tr>
<tr><td>D101</td><td>창고 현재 칸</td><td>멈춰 있는 칸 번호 (이동·포크 동작 중 −1)</td></tr>
<tr><td>D102 · D103 · D104</td><td>창고 상태</td><td>재고 수 · 첫 빈 칸 번호 · 첫 재고 칸 번호 (없으면 0)</td></tr>
${Object.entries(SPECIAL_M).map(([n, t]) => `<tr><td>M${n}</td><td>특수 릴레이</td><td>${t}</td></tr>`).join('')}</table>
<h2>스캔</h2>
<p>PLC 는 <b>입력 읽기 → 렁 0 부터 순서대로 실행 → 출력 쓰기</b> 를 반복합니다(스캔). 같은 디바이스를 두 렁에서 OUT 하면 <b>아래 렁이 이깁니다</b>(이중 코일). 편집기의 <b>⏸ 일시정지 → 1스캔</b> 으로 한 스캔씩 실행하며 상승 펄스가 1스캔만 켜지는 모습을 확인해 보세요.</p>
`},
  {id: 'mitsubishi', t: '미쓰비시 (GX Works3)', html: () => `
<p class="gNote">FX5U(iQ-F) + GX Works3 기준입니다. 메뉴 이름은 소프트웨어 버전·언어 설정에 따라 조금 다를 수 있습니다.</p>
<h2>1. PLC 통신 설정</h2>
<ol>
<li><b>프로젝트 → 신규</b> : 시리즈 <b>FX5CPU</b>, 기종 <b>FX5U</b>, 프로그램 언어 <b>래더</b></li>
<li>왼쪽 내비게이션 <b>파라미터 → FX5UCPU → 모듈 파라미터 → 이더넷 포트</b></li>
<li><b>자국 노드 설정</b>: IP 어드레스 <code>192.168.3.250</code>, 서브넷 마스크 <code>255.255.255.0</code></li>
<li><b>외부 기기 접속 구성 → 상세 설정</b> 을 열고, 오른쪽 목록의 <b>SLMP 접속 기기</b> 를 표로 끌어다 놓기<br>
  → 프로토콜 <b>TCP</b>, 포트 번호 <b>5000</b> → <b>반영 후 닫기</b></li>
<li><b>통신 데이터 코드</b> 가 <b>바이너리</b> 인지 확인 → <b>적용</b></li>
<li>PC 의 이더넷 IP 를 같은 대역으로 설정 (예: <code>192.168.3.10</code>)</li>
<li><b>온라인 → 현재 연결 대상</b> → 직결 설정에서 <b>이더넷</b> 선택 → 통신 테스트</li>
<li><b>온라인 → PLC 쓰기</b> 로 파라미터 + 프로그램 쓰기 → <b>PLC 리셋(또는 전원 재투입)</b> → RUN</li>
</ol>
<h2>2. 래더 작성</h2>
<table class="gT">
<tr><th>키</th><th>입력되는 것</th><th>예</th></tr>
<tr><td><kbd>F5</kbd></td><td>a접점</td><td><code>M100</code></td></tr>
<tr><td><kbd>F6</kbd></td><td>b접점</td><td><code>M101</code></td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F5</kbd> / <kbd>Shift</kbd>+<kbd>F6</kbd></td><td>병렬(OR) a / b 접점</td><td><code>M0</code></td></tr>
<tr><td><kbd>F7</kbd></td><td>출력 코일</td><td><code>M200</code>, 타이머는 <code>T0 K10</code></td></tr>
<tr><td><kbd>F8</kbd></td><td>응용 명령</td><td><code>SET M0</code>, <code>RST C0</code></td></tr>
<tr><td><kbd>F4</kbd></td><td>변환 (작성한 렁 확정)</td><td>회색 → 흰색이 되면 완료</td></tr>
<tr><td><kbd>F3</kbd></td><td>모니터 시작</td><td>ON 인 접점이 파랗게 표시</td></tr>
</table>
<ul><li><b>타이머</b>: <code>OUT T0 K10</code> — FX5 기본 타이머는 100ms 단위 → K10 = 1초 (설정에서 변경 가능)</li>
<li><b>카운터</b>: <code>OUT C0 K3</code> 로 세고, <code>RST C0</code> 로 리셋</li>
<li>디바이스 번호: <b>X·Y 는 8진수</b> (X0~X7, X10~X17 …), M·D 는 10진수 — Q/iQ-R 은 X·Y 가 16진수</li></ul>
<h2>3. 실습 과제 9 예제</h2>
${mapTable([['IN0 (PB1)', 'M100', '시작'], ['IN1 (PB2)', 'M101', '정지'], ['IN2 (LS A0)', 'M102', '후진단'], ['IN3 (LS A1)', 'M103', '전진단'], ['OUT0', 'M200', '전진 → 솔레노이드 Y1'], ['OUT1', 'M201', '후진 → 솔레노이드 Y2']])}
${ladderSVG(exampleRungs({pb1: 'M100', pb2: 'M101', a0: 'M102', a1: 'M103', run: 'M0', fwd: 'M200', bwd: 'M201', tq: 'T0', timer: OUT('T0', '1초', 'K10')}))}
<p>니모닉으로는 <code>LD M100 / OR M0 / ANI M101 / OUT M0 / LD M0 / AND M102 / OUT M200 / LD M103 / OUT T0 K10 / LD T0 / OUT M201</code> 입니다.</p>
<p class="gNote">실제 입력 X 는 PLC 가 입력 단자로 계속 덮어쓰므로, 시뮬레이터 신호는 <b>M100~</b> 으로 받습니다. 브리지 실행은 <b>bridge/사용법_미쓰비시.md</b> 참고.</p>
`},
  {id: 'gxworks2', t: '미쓰비시 (GX Works2)', html: () => `
<p class="gNote">Q·L·FX3 시리즈용 GX Works2 기준입니다. 메뉴 이름은 버전·언어 설정에 따라 조금 다를 수 있습니다.<br>
<b>연동 가능 기종</b>: Q(QnUDE 내장 이더넷, QJ71E71), L 시리즈 — 브리지가 쓰는 MC 프로토콜 3E 프레임 지원.
FX3U-ENET / FX3GE 는 1E 프레임만 지원하여 현재 브리지로는 연결되지 않습니다.<br>
GX Works2 내장 시뮬레이터(GX Simulator2)는 외부 프로그램과 통신할 수 없으므로, 래더 연습은 가능하지만 시뮬레이터 연동에는 실물 PLC 가 필요합니다.</p>
<h2>1. 새 프로젝트</h2>
<ol>
<li><b>프로젝트 → 새로 작성</b> : 프로젝트 종류 <b>심플 프로젝트</b>, PLC 시리즈 <b>QCPU(Q 모드)</b> 또는 <b>LCPU</b>, PLC 타입 (예: Q03UDE), 프로그램 언어 <b>래더</b></li>
<li>왼쪽 <b>프로젝트 → 프로그램 설정 → MAIN</b> 을 열면 래더 편집 화면이 나옵니다.</li>
</ol>
<h2>2. 래더 작성 (단축키는 GX Works3 와 같습니다)</h2>
<table class="gT">
<tr><th>키</th><th>입력되는 것</th><th>예</th></tr>
<tr><td><kbd>F5</kbd> / <kbd>F6</kbd></td><td>a접점 / b접점</td><td><code>M100</code>, <code>M101</code></td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F5</kbd> / <kbd>Shift</kbd>+<kbd>F6</kbd></td><td>병렬(OR) a / b 접점</td><td><code>M0</code></td></tr>
<tr><td><kbd>F7</kbd></td><td>출력 코일</td><td><code>M200</code>, 타이머 <code>T0 K10</code></td></tr>
<tr><td><kbd>F8</kbd></td><td>응용 명령</td><td><code>SET M0</code>, <code>RST C0</code></td></tr>
<tr><td><kbd>F4</kbd></td><td>변환 (회색 렁 확정)</td><td>모든 렁 변환 후 저장</td></tr>
<tr><td><kbd>F3</kbd></td><td>모니터 모드</td><td>PLC 연결 시 통전 상태 표시</td></tr>
</table>
<p>칸을 선택하고 <b>바로 입력해도</b> 됩니다: <code>LD M100</code> 처럼 니모닉을 치고 Enter 를 누르면 해당 기호가 들어갑니다.</p>
<ul><li><b>타이머</b>: Q·L 의 T0~ 는 기본 100ms 단위 → <code>T0 K10</code> = 1초. FX3 는 T0~T199 가 100ms.</li>
<li><b>카운터</b>: <code>OUT C0 K3</code>, 리셋은 <code>RST C0</code></li>
<li><b>X·Y 번호</b>: Q·L 은 16진수 (X0~XF, X10~), FX3 는 8진수</li></ul>
<h2>3. 예제 래더 (실습 과제 9 와 같은 동작)</h2>
${ladderSVG(exampleRungs({pb1: 'M100', pb2: 'M101', a0: 'M102', a1: 'M103', run: 'M0', fwd: 'M200', bwd: 'M201', tq: 'T0', timer: OUT('T0', '1초', 'K10')}))}
<pre class="gCode">LD   M100
OR   M0
ANI  M101
OUT  M0
LD   M0
AND  M102
OUT  M200
LD   M103
OUT  T0 K10
LD   T0
OUT  M201
END</pre>
<h2>4. Q 시리즈 내장 이더넷 설정 (실물 PLC 가 있을 때)</h2>
<ol>
<li><b>파라미터 → PLC 파라미터 → 내장 이더넷 포트 설정</b></li>
<li>IP 어드레스 (예: <code>192.168.3.39</code>), <b>통신 데이터 코드: 바이너리</b>, ☑ <b>RUN 중 쓰기 허용 (FTP, MC 프로토콜)</b></li>
<li><b>오픈 설정</b>: 프로토콜 <b>TCP</b>, 오픈 방식 <b>MC 프로토콜</b>, 자국 포트 번호 <code>1388</code>
  — GX Works2 의 포트 번호는 <b>16진수</b>로 입력합니다 (1388h = 5000)</li>
<li><b>온라인 → PLC 쓰기</b> (파라미터 + 프로그램) → PLC 리셋 → RUN</li>
<li>브리지: <code>run_mitsubishi_bridge.bat</code> 에서 <code>SERIES=q</code>, <code>PLC_PORT=5000</code></li>
</ol>
`},
  {id: 'siemens', t: '지멘스 (TIA Portal)', html: () => `
<p class="gNote">S7-1200 + TIA Portal 기준입니다. 메뉴 이름은 버전·언어 설정에 따라 조금 다를 수 있습니다.</p>
<h2>1. PLC 통신 설정</h2>
<ol>
<li><b>새 프로젝트 생성 → 장치 및 네트워크 → 새 장치 추가</b> : 실제 CPU 와 같은 주문번호 선택 (예: CPU 1214C DC/DC/DC)</li>
<li>장치 보기에서 CPU 클릭 → <b>속성 → 일반 → PROFINET 인터페이스 → 이더넷 주소</b> : IP <code>192.168.0.1</code></li>
<li><b>속성 → 보호 및 보안 → 연결 메커니즘</b> : ☑ <b>원격 파트너(PLC, HMI, OPC 등)의 PUT/GET 통신을 통한 액세스 허용</b></li>
<li><b>보호 및 보안 → 액세스 레벨</b> : <b>전체 액세스(보호 없음)</b></li>
<li>PC 의 이더넷 IP 를 같은 대역으로 설정 (예: <code>192.168.0.10</code>)</li>
<li><b>온라인 → 장치로 다운로드</b> : PG/PC 인터페이스(PC 의 랜카드) 선택 → 검색 → 로드 → <b>모듈 시작(RUN)</b></li>
</ol>
<h2>2. 태그 만들기</h2>
<p>프로젝트 트리 <b>PLC 태그 → 기본 태그 테이블</b> 에 이름과 주소를 적어 두면 래더에서 이름으로 쓸 수 있습니다.</p>
${mapTable([['IN0 (PB1)', '%M10.0', 'PB1 시작'], ['IN1 (PB2)', '%M10.1', 'PB2 정지'], ['IN2 (LS A0)', '%M10.2', 'LS_A0 후진단'], ['IN3 (LS A1)', '%M10.3', 'LS_A1 전진단'], ['—', '%M1.0', 'Run 운전 중'], ['OUT0', '%M20.0', 'Fwd 전진 → Y1'], ['OUT1', '%M20.1', 'Bwd 후진 → Y2']])}
<h2>3. 래더(LAD) 작성 — Main [OB1]</h2>
<table class="gT">
<tr><th>키 / 위치</th><th>입력되는 것</th></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F2</kbd></td><td>a접점 ─| |─</td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F3</kbd></td><td>b접점 ─|/|─</td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F7</kbd></td><td>코일 ─( )─</td></tr>
<tr><td><kbd>Shift</kbd>+<kbd>F8</kbd> / <kbd>Shift</kbd>+<kbd>F9</kbd></td><td>분기 열기 / 닫기 (병렬 OR)</td></tr>
<tr><td>오른쪽 <b>지침 → 기본 지침 → 타이머 연산 → TON</b></td><td>ON 딜레이 타이머 (끌어다 놓으면 인스턴스 DB 생성)</td></tr>
<tr><td><b>카운터 연산 → CTU</b></td><td>업 카운터 (CU 세기, R 리셋, PV 설정값)</td></tr>
</table>
<p>키보드 대신 편집기 위쪽 즐겨찾기 막대의 아이콘을 끌어다 놓아도 됩니다. 접점 위의 <code>&lt;??.?&gt;</code> 를 클릭하고 태그 이름을 입력합니다.</p>
<h2>4. 실습 과제 10 예제</h2>
${ladderSVG(exampleRungs({pb1: '"PB1"', pb2: '"PB2"', a0: '"LS_A0"', a1: '"LS_A1"', run: '"Run"', fwd: '"Fwd"', bwd: '"Bwd"', tq: '"Wait".Q',
    timer: BOX(['TON  "Wait"', 'PT = T#1S'], 'IEC 타이머 (Q → "Wait".Q)')}))}
<p>SCL 로 쓰면 다음과 같습니다.</p>
<pre class="gCode">"Run" := ("PB1" OR "Run") AND NOT "PB2";
"Fwd" := "Run" AND "LS_A0";
"Wait"(IN := "LS_A1", PT := T#1S);
"Bwd" := "Wait".Q;</pre>
<ul><li>저장 후 <b>컴파일</b> → <b>장치로 다운로드</b> → 안경 모양 <b>모니터링 켜기</b> 로 통전 상태 확인</li>
<li>S7-300/400 (Step7 Classic): 같은 LAD 를 쓰고, 타이머는 S_ODT 또는 TON(FB) 사용. 랙/슬롯은 0/2.</li></ul>
<p class="gNote">%I 는 실제 입력, %Q 는 프로그램이 덮어쓰므로 시뮬레이터 신호는 <b>%M10.0~</b> 으로 받습니다. 브리지 실행은 <b>bridge/사용법_지멘스.md</b> 참고.</p>
`},
  {id: 'omron', t: '옴론 (CX-Programmer)', html: () => `
<p class="gNote">CP1L-E + CX-Programmer 기준입니다. 메뉴 이름은 버전·언어 설정에 따라 조금 다를 수 있습니다. NJ/NX 는 아래 별도 설명.</p>
<h2>1. PLC 통신 설정</h2>
<ol>
<li><b>파일 → 새로 만들기</b> : 장치 형식 <b>CP1L</b> (설정에서 CPU 형식 <b>EL/EM</b>), 네트워크 형식 <b>Ethernet</b>(처음엔 USB 로 연결해도 됨)</li>
<li>프로젝트 트리의 <b>설정(PLC 설정)</b> 더블클릭 → <b>내장 이더넷</b> 탭 : IP <code>192.168.250.1</code>, 서브넷 <code>255.255.255.0</code></li>
<li>FINS/UDP 포트 <b>9600</b> (기본값), FINS 노드 번호는 IP 마지막 숫자(1)와 같게</li>
<li>PC 의 이더넷 IP 를 같은 대역으로 설정 (예: <code>192.168.250.10</code>)</li>
<li><b>PLC → 온라인 작업</b> (<kbd>Ctrl</kbd>+<kbd>W</kbd>) → <b>PLC → 전송 → PLC 로</b> (<kbd>Ctrl</kbd>+<kbd>T</kbd>) 로 설정 + 프로그램 전송</li>
<li>PLC 설정을 바꿨다면 <b>전원 재투입</b> → <b>PLC → 운전 모드 → 모니터 또는 운전</b></li>
</ol>
<h2>2. 래더 작성</h2>
<table class="gT">
<tr><th>키</th><th>입력되는 것</th><th>예</th></tr>
<tr><td><kbd>C</kbd></td><td>a접점</td><td><code>W10.00</code></td></tr>
<tr><td><kbd>/</kbd></td><td>b접점</td><td><code>W10.01</code></td></tr>
<tr><td><kbd>W</kbd> / <kbd>X</kbd></td><td>병렬(OR) a / b 접점</td><td><code>W0.00</code></td></tr>
<tr><td><kbd>O</kbd></td><td>출력 코일</td><td><code>W20.00</code></td></tr>
<tr><td><kbd>I</kbd></td><td>명령 입력</td><td><code>TIM 0000 #10</code>, <code>SET W0.00</code>, <code>RSET W0.00</code></td></tr>
</table>
<ul><li><b>타이머</b>: <code>TIM 0000 #10</code> — 100ms 단위, 설정값은 BCD(#) → #10 = 1초. 완료 접점은 <code>T0000</code></li>
<li><b>카운터</b>: <code>CNT 0000 #3</code> — 렁 하나에 <b>카운트 입력(LD)</b> 과 <b>리셋 입력(LD)</b> 을 차례로 넣습니다. 완료 접점은 <code>C0000</code></li>
<li>비트 주소는 <b>워드.비트</b> (00~15) — 예: W10.00 ~ W10.15. CP1L 의 입력은 0.00~, 출력은 100.00~</li>
<li>CP1E 는 W 영역이 W0~W99 까지만 있습니다.</li></ul>
<h2>3. 실습 과제 11 예제</h2>
${mapTable([['IN0 (PB1)', 'W10.00', '시작'], ['IN1 (PB2)', 'W10.01', '정지'], ['IN2 (LS A0)', 'W10.02', '후진단'], ['IN3 (LS A1)', 'W10.03', '전진단'], ['OUT0', 'W20.00', '전진 → Y1'], ['OUT1', 'W20.01', '후진 → Y2']])}
${ladderSVG(exampleRungs({pb1: 'W10.00', pb2: 'W10.01', a0: 'W10.02', a1: 'W10.03', run: 'W0.00', fwd: 'W20.00', bwd: 'W20.01', tq: 'T0000',
    timer: BOX(['TIM', '0000', '#10'], '100ms × 10 = 1초')}))}
<p>니모닉: <code>LD W10.00 / OR W0.00 / ANDNOT W10.01 / OUT W0.00 / LD W0.00 / AND W10.02 / OUT W20.00 / LD W10.03 / TIM 0000 #10 / LD T0000 / OUT W20.01</code></p>
<h2>4. NJ / NX (Sysmac Studio)</h2>
<ol><li><b>컨트롤러 설정 → 내장 EtherNet/IP 포트 설정</b> 에서 IP 설정 (FINS/UDP 는 기본 사용)</li>
<li><b>전역 변수</b>에 AT 지정 변수 생성: 예) <code>PB1 : BOOL AT %W10.00</code>, <code>Fwd : BOOL AT %W20.00</code></li>
<li>래더 또는 ST 로 작성 — 타이머는 <code>TON</code> 인스턴스 (<code>PT := T#1s</code>)</li></ol>
<pre class="gCode">Run := (PB1 OR Run) AND NOT PB2;
Fwd := Run AND LS_A0;
WaitTon(In := LS_A1, PT := T#1s);
Bwd := WaitTon.Q;</pre>
<p class="gNote">CIO 0.00~ 는 실제 입력이 덮어쓰므로 시뮬레이터 신호는 <b>W10.00~</b> 으로 받습니다. 브리지 실행은 <b>bridge/사용법_옴론.md</b> 참고.</p>
`},
  {id: 'flow', t: '연동 실습 순서 · 문제 해결', html: () => `
<h2>실제 PLC 연동 실습 순서</h2>
<ol>
<li><b>먼저 내장 래더로 동작 이해</b> — 실습 과제 9~11 의 <b>정답 회로</b> 를 열면 브리지 없이도 동작합니다.</li>
<li><b>PLC 통신 설정</b> — 각 브랜드 페이지의 "1. PLC 통신 설정"</li>
<li><b>PLC 에 예제 래더 작성 · 다운로드 · RUN</b></li>
<li><b>브리지 실행</b> — <code>bridge</code> 폴더의 <code>run_&lt;브랜드&gt;_bridge.bat</code> 을 메모장으로 열어 IP 수정 후 더블클릭 → <code>PLC 통신 확인 OK</code></li>
<li><b>시뮬레이터에서 확인</b> — 연동 모듈 속성의 <b>연결 테스트</b> → 모듈 상태가 초록 <b>연결됨</b></li>
<li>PB1 / PB2 를 눌러 실린더가 PLC 프로그램대로 움직이는지 확인 — PLC 소프트웨어의 모니터 화면도 함께 보세요.</li>
</ol>
<p>PLC 실물 없이 통신만 시험하려면 <code>run_&lt;브랜드&gt;_virtual_test.bat</code> 을 실행하세요 (가상 PLC + 브리지).</p>
<h2>문제 해결</h2>
<table class="gT">
<tr><th>증상</th><th>확인</th></tr>
<tr><td>"브리지 프로그램이 실행되지 않음"</td><td>브리지 창이 떠 있는지, 모듈의 브리지 주소 (미쓰비시 8790 · 지멘스 8791 · 옴론 8792)</td></tr>
<tr><td>"PLC 에 연결할 수 없습니다" / "응답 없음"</td><td>PC·PLC IP 대역, 랜선, <code>ping PLC주소</code>, 방화벽</td></tr>
<tr><td>미쓰비시 "종료 코드 C059"</td><td>통신 데이터 코드 <b>바이너리</b>, SLMP 접속 기기 설정 후 전원 재투입</td></tr>
<tr><td>지멘스 "접근 거부"</td><td><b>PUT/GET 허용</b>, 액세스 레벨 전체 액세스, 다운로드 후 RUN</td></tr>
<tr><td>옴론 "응답 없음 (FINS 노드)"</td><td>FINS 노드 번호, <code>LOCAL_PORT=9600</code> 으로 브리지 재실행</td></tr>
<tr><td>연결됐는데 실린더가 안 움직임</td><td>PLC 가 RUN 인지, PLC 모니터에서 M100(W10.00·%M10.0) 이 바뀌는지, 출력 주소가 프로그램과 같은지</td></tr>
<tr><td>정지 버튼이 안 먹힘</td><td>정지 버튼을 b접점으로 프로그램했는지 (시뮬레이터는 누르면 ON 신호를 보냄)</td></tr>
</table>
<p class="gNote">실제 설비가 연결된 PLC 에는 연결하지 마세요. 실습용 PLC·네트워크에서만 사용하세요.</p>
`}
];

/* ---------- 창 ---------- */
function openGuide(id) {
  const g = $('#guide');
  g.classList.add('open');
  showGuide(id || g.dataset.cur || 'basics');
}
function closeGuide() { $('#guide').classList.remove('open'); }
function showGuide(id) {
  const sec = GUIDE.find(s => s.id === id) || GUIDE[0], g = $('#guide');
  g.dataset.cur = sec.id;
  $('#gNav').innerHTML = GUIDE.map(s => `<button data-g="${s.id}" class="${s.id === sec.id ? 'cur' : ''}">${s.t}</button>`).join('');
  $('#gBody').innerHTML = `<h1>${sec.t}</h1>` + sec.html();
  $('#gBody').scrollTop = 0;
}
function initGuide() {
  $('#guideBtn').onclick = () => openGuide();
  $('#gClose').onclick = closeGuide;
  $('#guide').addEventListener('click', e => {
    if (e.target.id === 'guide') closeGuide();
    const b = e.target.closest('[data-g]'); if (b) showGuide(b.dataset.g);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#guide').classList.contains('open')) { e.stopImmediatePropagation(); closeGuide(); } }, true);
}
