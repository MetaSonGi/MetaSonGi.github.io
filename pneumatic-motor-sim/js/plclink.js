'use strict';
/* =========================================================
   외부 PLC 연동 (브리지 프로그램과 HTTP 통신)
   - 시뮬레이터 입력(IN0~15) → PLC 비트 디바이스에 쓰기
   - PLC 비트 디바이스 → 시뮬레이터 출력(OUT0~15)
   ========================================================= */
const LINK_PERIOD = 50;          // ms (초당 약 20회)
const LINK_TIMEOUT = 1500;
const OFFLINE_RETRY = 1000;     // 브리지·PLC 가 없을 때 다시 시도하는 간격 (ms)

function setLink(c, link, err = '') {
  const s = c.st;
  if (s.link === link && s.err === err) return;
  const prev = s.link;
  s.link = link; s.err = err;
  const name = c.props.name;
  if (link === 'ok' && prev !== 'ok') log(`${name}: PLC 연결됨 (${s.info ? s.info.ip + ':' + s.info.port : ''})`);
  else if (link === 'nobridge' && prev !== 'nobridge') log(`${name}: 브리지 프로그램에 연결할 수 없습니다 (${c.props.url}). bridge 폴더의 실행 방법을 확인하세요.`, true);
  else if (link === 'err' && (prev !== 'err' || err !== '')) log(`${name}: ${err}`, true);
}

/* 이번 주기에 보낸 통신이 모두 끝나면 완료되는 Promise 를 돌려줍니다 */
function plcLinkTick(now) {
  const jobs = [];
  for (const c of comps) {
    if (!isExtPlc(c)) continue;
    const s = c.st;
    if (!running || !s.pw) {
      if (s.link !== 'off') { s.yPlc = s.yPlc.map(() => false); setLink(c, 'off'); }
      continue;
    }
    const down = s.link === 'nobridge' || s.link === 'err';
    if (s._busy || now - (s._last || 0) < (down ? OFFLINE_RETRY : LINK_PERIOD)) continue;
    s._busy = true; s._last = now;
    if (s.link === 'off') setLink(c, 'wait');
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), LINK_TIMEOUT);
    // text/plain 으로 보내 CORS 사전요청 없이 동작
    jobs.push(fetch(c.props.url.replace(/\/+$/, '') + '/exchange', {
      method: 'POST', headers: {'Content-Type': 'text/plain'}, signal: ctl.signal,
      body: JSON.stringify({write: {dev: c.props.inDev, bits: s.x.map(v => v ? 1 : 0)}, read: {dev: c.props.outDev, n: 16}})
    }).then(r => r.json()).then(j => {
      if (!byId[c.id]) return;
      s.info = j.plc || s.info;
      if (j.ok && Array.isArray(j.bits)) { s.yPlc = j.bits.slice(0, 16).map(Boolean); s.yHold = s.yPlc.slice(); setLink(c, 'ok'); }
      else { s.yPlc = s.yPlc.map(() => false); setLink(c, 'err', j.error || '알 수 없는 오류'); }
    }).catch(() => {
      if (!byId[c.id]) return;
      s.yPlc = s.yPlc.map(() => false); setLink(c, 'nobridge');
    }).finally(() => { clearTimeout(to); s._busy = false; }));
  }
  return Promise.all(jobs);
}
