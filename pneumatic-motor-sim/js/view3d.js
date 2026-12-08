'use strict';
/* =========================================================
   3D 뷰 (Three.js)
   ========================================================= */
const TEX_SCALE = 2;
const V3 = THREE.Vector3;
let renderer, scene, camera, sun, gridHelper;
const cam = {tx: 600, tz: 260, r: 1500, th: 0, ph: 0.78};
let vis = {}, linkVis = {}, pickables = [];
let selSet = new Set(), selLink = null;
let wireColor = '#dc2626';

/* ---------- 재질 ---------- */
const STD = o => new THREE.MeshStandardMaterial(o);
const MAT = {
  sideA: STD({color: 0xc5ccd5, roughness: 0.55, metalness: 0.35}),
  sideE: STD({color: 0x22282f, roughness: 0.6, metalness: 0.25}),
  alu: STD({color: 0xd5dbe2, roughness: 0.35, metalness: 0.6}),
  aluDark: STD({color: 0x8d97a3, roughness: 0.4, metalness: 0.6}),
  steel: STD({color: 0xeef2f6, roughness: 0.12, metalness: 0.95}),
  glass: new THREE.MeshPhysicalMaterial({color: 0xcfe3ff, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0, depthWrite: false}),
  chamber: STD({color: 0xe2e8f0, roughness: 0.6}),
  chamberP: STD({color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.35, roughness: 0.5}),
  piston: STD({color: 0x334155, roughness: 0.5}),
  black: STD({color: 0x111827, roughness: 0.5}),
  motor: STD({color: 0x3d5a80, roughness: 0.45, metalness: 0.45}),
  motorDark: STD({color: 0x24364d, roughness: 0.5, metalness: 0.4}),
  orange: STD({color: 0xf59e0b, roughness: 0.4, metalness: 0.2}),
  white: STD({color: 0xf8fafc, roughness: 0.4}),
  fitting: STD({color: 0xcbd5e1, roughness: 0.3, metalness: 0.7}),
  airRing: STD({color: 0x2563eb, roughness: 0.4}),
  hole: STD({color: 0x050505, roughness: 0.9}),
  hit: new THREE.MeshBasicMaterial({visible: false}),
  hiGreen: STD({color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.7}),
  hiOrange: STD({color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.7}),
};
const JACK = {red: 0xdc2626, blk: 0x1f2937, yel: 0xeab308, blu: 0x2563eb, brn: 0x8b5a2b, gry: 0x9ca3af};
const jackMat = {};
for (const k in JACK) jackMat[k] = STD({color: JACK[k], roughness: 0.35, metalness: 0.2});
const GEO = {
  jack: new THREE.CylinderGeometry(6, 6.5, 7, 18),
  jackHole: new THREE.CylinderGeometry(2.4, 2.4, 7.4, 10),
  portHit: new THREE.CylinderGeometry(12, 12, 16, 10),
  airBase: new THREE.CylinderGeometry(9.5, 10, 5, 20),
  airRing: new THREE.TorusGeometry(6.5, 2.2, 8, 22),
  unitCyl: new THREE.CylinderGeometry(1, 1, 1, 28),
  plug: new THREE.CylinderGeometry(4.2, 4.2, 12, 12),
  box: new THREE.BoxGeometry(1, 1, 1),
};

/* 흐름 표시용 줄무늬 텍스처 */
function stripeTex(c1, c2) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8;
  const g = cv.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 64, 8); g.fillStyle = c2; g.fillRect(0, 0, 26, 8);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 1); t.encoding = THREE.sRGBEncoding;
  return t;
}
const flowTex = stripeTex('#1d4ed8', '#93c5fd'), leakTex = stripeTex('#ea580c', '#fdba74');
const TUBE = {
  idle: new THREE.MeshPhysicalMaterial({color: 0xa9cdee, roughness: 0.25, transparent: true, opacity: 0.85}),
  pres: STD({map: flowTex, roughness: 0.3, emissive: 0x1e3a8a, emissiveIntensity: 0.3}),
  leak: STD({map: leakTex, roughness: 0.3}),
  sel: STD({color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.6}),
};
const wireMats = {};
function wireMat(color, live) {
  const k = color + live;
  if (!wireMats[k]) {
    const col = new THREE.Color(color);
    wireMats[k] = STD({color: col, roughness: 0.45, metalness: 0.05, emissive: live ? col : 0x000000, emissiveIntensity: live ? 0.55 : 0});
  }
  return wireMats[k];
}

/* ---------- 초기화 ---------- */
function initView() {
  const host = $('#view');
  renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  host.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9e0e8);
  camera = new THREE.PerspectiveCamera(36, 1, 5, 30000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8c96a5, 0.78));
  sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.5;
  scene.add(sun, sun.target);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), STD({color: 0xc3c9d1, roughness: 0.92}));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);
  gridHelper = new THREE.GridHelper(14000, 700, 0xa3adba, 0xb3bcc7);
  gridHelper.position.y = 0.3; gridHelper.material.transparent = true; gridHelper.material.opacity = 0.55;
  scene.add(gridHelper);
  new ResizeObserver(resize).observe(host);
  resize();
  bindInput();
}
function resize() {
  const host = $('#view'), w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function updateCam() {
  const {tx, tz, r, th, ph} = cam;
  camera.position.set(tx + r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph), tz + r * Math.sin(ph) * Math.cos(th));
  camera.lookAt(tx, 0, tz);
  camera.updateMatrixWorld();
  const span = clamp(r * 0.9, 700, 5000), sc = sun.shadow.camera;
  if (Math.abs(sc.right - span) > 50) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 10; sc.far = 8000; sc.updateProjectionMatrix(); }
  sun.position.set(tx - 700, 2200, tz + 900); sun.target.position.set(tx, 0, tz);
}
function setView(kind) {
  if (kind === 'top') { cam.ph = 0.015; cam.th = 0; }
  else if (kind === 'iso1') { cam.ph = 0.78; cam.th = 0; }
  else if (kind === 'iso2') { cam.ph = 0.95; cam.th = 0.6; }
}

/* ---------- 부품 3D ---------- */
const mkMesh = (geo, mat, cid, parent, shadow = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  if (cid) m.userData.cid = cid;
  parent && parent.add(m);
  return m;
};
/* x축 방향 원기둥 (x0~x1) */
function xCyl(r, mat, cid, parent) { const m = mkMesh(GEO.unitCyl, mat, cid, parent); m.rotation.z = Math.PI / 2; m.scale.set(r, 1, r); return m; }
function setX(m, x0, x1, y, z) { m.scale.y = Math.max(0.01, x1 - x0); m.position.set((x0 + x1) / 2, y, z); }
function boxAt(parent, cid, mat, x, y, z, sx, sy, sz) { const m = mkMesh(GEO.box, mat, cid, parent); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; }

function buildComp(c) {
  const d = DEFS[c.type], hgt = d.hgt || 14;
  const outer = new THREE.Group(), flipG = new THREE.Group(), inner = new THREE.Group();
  outer.add(flipG); flipG.add(inner); inner.position.set(-d.w / 2, 0, -d.h / 2);
  scene.add(outer);
  const slab = mkMesh(new THREE.BoxGeometry(d.w, hgt, d.h), d.dark ? MAT.sideE : MAT.sideA, c.id, outer);
  slab.position.y = hgt / 2; slab.userData.body = true;
  const canvas = document.createElement('canvas');
  canvas.width = d.w * TEX_SCALE; canvas.height = d.h * TEX_SCALE;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = d.dark ? '#2b323c' : '#eef1f5'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const topGeo = new THREE.PlaneGeometry(d.w, d.h); topGeo.rotateX(-Math.PI / 2);
  const top = mkMesh(topGeo, STD({map: tex, roughness: 0.7, metalness: 0.05}), c.id, outer, false);
  top.position.y = hgt + 0.05; top.userData.top = true;
  const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(d.w + 10, hgt + 6, d.h + 10)), new THREE.LineBasicMaterial({color: 0xf59e0b}));
  selBox.position.y = hgt / 2; selBox.visible = false; outer.add(selBox);
  const v = {outer, flipG, inner, slab, top, tex, canvas, ctx, hgt, ports: {}, extra: null, selBox, sig: '', busy: false, pend: true, last: 0, ctlRects: []};
  vis[c.id] = v;
  for (const p of d.ports) {
    const g = new THREE.Group(); g.position.set(p.x, hgt, p.y); inner.add(g);
    let jack;
    if (p.k === 'air') {
      mkMesh(GEO.airBase, MAT.fitting, c.id, g).position.y = 2.5;
      jack = mkMesh(GEO.airRing, MAT.airRing, c.id, g); jack.rotation.x = Math.PI / 2; jack.position.y = 5.2;
    } else {
      jack = mkMesh(GEO.jack, jackMat[p.c] || jackMat.yel, c.id, g); jack.position.y = 3.5;
      mkMesh(GEO.jackHole, MAT.hole, null, g, false).position.y = 3.6;
    }
    const hit = new THREE.Mesh(GEO.portHit, MAT.hit); hit.position.y = 6; hit.userData = {cid: c.id, port: p.id}; g.add(hit);
    v.ports[p.id] = {jack, base: jack.material, k: p.k, hit};
  }
  const b = BUILD3D[c.type];
  if (b) v.extra = b(c, inner, hgt);
  outer.traverse(o => { if (o.isMesh && (o.userData.cid || o.userData.port) && !o.userData.port) pickables.push(o); });
  for (const id in v.ports) pickables.push(v.ports[id].hit);
  placeComp(c);
}
function placeComp(c) {
  const v = vis[c.id], d = DEFS[c.type];
  v.outer.position.set(c.x + d.w / 2, 0, c.y + d.h / 2);
  v.outer.rotation.y = -(c.rot || 0) * Math.PI / 2;
  v.flipG.scale.x = c.flip ? -1 : 1;
  v.outer.updateMatrixWorld(true);
}
function disposeComp(id) {
  const v = vis[id]; if (!v) return;
  scene.remove(v.outer);
  v.tex.dispose(); v.top.material.dispose();
  delete vis[id];
}

/* 부품별 입체 모형 */
const BUILD3D = {
  cyl(c, g, h) {
    const y = h + 26, z = 40, id = c.id;
    for (const x of [15, 195]) boxAt(g, id, MAT.aluDark, x, y, z, 12, 50, 50);
    for (const x of [15, 195]) boxAt(g, id, MAT.aluDark, x, (h + y - 25) / 2, z, 12, y - 25 - h, 34);
    for (const [dy, dz] of [[20, 20], [20, -20], [-20, 20], [-20, -20]]) setX(xCyl(1.6, MAT.steel, id, g), 15, 195, y + dy, z + dz);
    const chA = xCyl(16.5, MAT.chamber, id, g), chB = xCyl(16.5, MAT.chamber, id, g);
    const piston = xCyl(17.5, MAT.piston, id, g), rod = xCyl(6, MAT.steel, id, g);
    const rodEnd = boxAt(g, id, MAT.aluDark, 0, y, z, 10, 20, 20);
    const glass = xCyl(19, MAT.glass, id, g); setX(glass, 21, 189, y, z); glass.renderOrder = 5; glass.castShadow = false;
    return {update(c) {
      const pos = c.st.pos, px = 26 + pos * 100, tip = px + 176;
      setX(chA, 21, px, y, z); setX(chB, px + 10, 189, y, z);
      chA.material = c.st.pa ? MAT.chamberP : MAT.chamber; chB.material = c.st.pb ? MAT.chamberP : MAT.chamber;
      setX(piston, px, px + 10, y, z); setX(rod, px + 10, tip, y, z); rodEnd.position.x = tip + 5;
    }};
  },
  pb(c, g, h) {
    const mats = [STD({color: 0x16a34a, roughness: 0.35}), STD({color: 0xdc2626, roughness: 0.35}), STD({color: 0xeab308, roughness: 0.35})];
    const btns = [50, 130, 210].map((cx, i) => {
      const m = mkMesh(new THREE.CylinderGeometry(16, 17, 12, 28), mats[i], c.id, g);
      m.position.set(cx, h + 6, 44); m.userData.ctl = 'pb' + (i + 1); return m;
    });
    return {update(c) { btns.forEach((m, i) => m.position.y = h + (c.st['p' + (i + 1)] ? 1.5 : 7)); }};
  },
  tog(c, g, h) {
    const piv = new THREE.Group(); piv.position.set(55, h + 3, 48); g.add(piv);
    mkMesh(new THREE.SphereGeometry(9, 16, 10), MAT.aluDark, c.id, g).position.set(55, h + 2, 48);
    const lv = mkMesh(new THREE.CylinderGeometry(3, 3.6, 30, 12), MAT.steel, c.id, piv); lv.position.y = 15; lv.userData.ctl = 'tog';
    const knob = mkMesh(new THREE.SphereGeometry(5, 12, 8), MAT.black, c.id, piv); knob.position.y = 30; knob.userData.ctl = 'tog';
    return {update(c) { piv.rotation.x = c.props.on ? -0.5 : 0.5; }};
  },
  lamp(c, g, h) {
    const lm = STD({color: 0xef4444, roughness: 0.2, transparent: true, opacity: 0.92});
    const dome = mkMesh(new THREE.SphereGeometry(19, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), lm, c.id, g);
    dome.position.set(48, h, 48); dome.userData.ctl = 'lampColor';
    const bzm = STD({color: 0x2f353d, roughness: 0.5});
    const bz = mkMesh(new THREE.CylinderGeometry(16, 17, 12, 24), bzm, c.id, g); bz.position.set(122, h + 6, 48);
    const COL = {red: 0xef4444, green: 0x22c55e, yellow: 0xfacc15, white: 0xf8fafc};
    return {update(c) {
      const col = COL[c.props.color] || COL.red;
      lm.color.setHex(col); lm.emissive.setHex(c.st.lamp ? col : 0); lm.emissiveIntensity = c.st.lamp ? 1.1 : 0;
      lm.color.multiplyScalar(c.st.lamp ? 1 : 0.45);
      bzm.emissive.setHex(c.st.bz ? 0xf59e0b : 0); bzm.emissiveIntensity = c.st.bz ? 0.8 : 0;
    }};
  },
  im3: (c, g, h) => motorModel(c, g, h, {x0: 22, x1: 130, z: 58, r: 32, sh: 30, dr: 15, fins: true}),
  im6: (c, g, h) => motorModel(c, g, h, {x0: 22, x1: 145, z: 58, r: 34, sh: 30, dr: 16, fins: true}),
  dcm: (c, g, h) => motorModel(c, g, h, {x0: 22, x1: 100, z: 46, r: 22, sh: 22, dr: 11, fins: false}),
  axis(c, g, h) {
    const id = c.id, z = 48;
    boxAt(g, id, MAT.alu, 270, h + 8, z, 400, 16, 74);
    for (const dz of [-24, 24]) boxAt(g, id, MAT.steel, 270, h + 19, z + dz, 390, 6, 8);
    for (const x of [74, 466]) boxAt(g, id, MAT.aluDark, x, h + 26, z, 12, 36, 74);
    boxAt(g, id, MAT.black, 40, h + 30, z, 52, 44, 44);
    boxAt(g, id, MAT.aluDark, 40, h + 30, z, 54, 8, 46);
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 32;
    const cg = cv.getContext('2d'); cg.fillStyle = '#e2e8f0'; cg.fillRect(0, 0, 8, 32); cg.fillStyle = '#7b8594'; cg.fillRect(0, 0, 8, 12);
    const screwTex = new THREE.CanvasTexture(cv); screwTex.wrapS = screwTex.wrapT = THREE.RepeatWrapping; screwTex.repeat.set(1, 70);
    const screw = xCyl(5, STD({map: screwTex, metalness: 0.7, roughness: 0.3}), id, g); setX(screw, 68, 466, h + 32, z);
    const car = new THREE.Group(); g.add(car);
    boxAt(car, id, MAT.alu, 0, h + 36, z, 56, 26, 80);
    boxAt(car, id, MAT.orange, 0, h + 51, z, 56, 4, 80);
    return {update(c) { car.position.x = 120 + c.st.pos; screwTex.offset.y = -c.st.ang * 0.25; }};
  }
};
function motorModel(c, g, h, o) {
  const id = c.id, y = h + o.r + 6, len = o.x1 - o.x0;
  const body = xCyl(o.r, MAT.motor, id, g); setX(body, o.x0, o.x1, y, o.z);
  if (o.fins) for (let x = o.x0 + 8; x < o.x1 - 6; x += 9) setX(xCyl(o.r + 2.5, MAT.motor, id, g), x, x + 3, y, o.z);
  setX(xCyl(o.r * 0.92, MAT.motorDark, id, g), o.x0 - 10, o.x0, y, o.z);
  setX(xCyl(o.r * 0.7, MAT.motorDark, id, g), o.x1, o.x1 + 6, y, o.z);
  for (const x of [o.x0 + len * 0.2, o.x1 - len * 0.2]) boxAt(g, id, MAT.motorDark, x, (h + y - o.r * 0.6) / 2, o.z, 14, y - o.r * 0.6 - h, o.r * 1.6);
  if (o.fins) boxAt(g, id, MAT.motorDark, o.x0 + len * 0.5, y + o.r + 6, o.z, 30, 14, 28);
  setX(xCyl(4, MAT.steel, id, g), o.x1 + 6, o.x1 + o.sh, y, o.z);
  const rotor = new THREE.Group(); rotor.position.set(o.x1 + o.sh, y, o.z); g.add(rotor);
  const disk = mkMesh(GEO.unitCyl, MAT.alu, id, rotor); disk.rotation.z = Math.PI / 2; disk.scale.set(o.dr, 7, o.dr);
  boxAt(rotor, id, MAT.orange, 0, o.dr * 0.55, 0, 8, o.dr * 0.9, 5);
  boxAt(rotor, id, MAT.black, 0, -o.dr * 0.55, 0, 8, o.dr * 0.9, 5);
  return {update(c) { rotor.rotation.x = -c.st.ang; }};
}

/* ---------- 텍스처 (SVG → 캔버스) ---------- */
const measureHost = document.createElement('div');
measureHost.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none';
document.body.appendChild(measureHost);
function portDeco(p) {
  const lab = p.label ? `<text class="plbl" x="${p.x + (p.lx || 0)}" y="${p.y + (p.ly ?? 20)}">${p.label}</text>` : '';
  return `<circle cx="${p.x}" cy="${p.y}" r="${p.k === 'air' ? 11 : 9}" class="${p.k === 'air' ? 'holeA' : 'hole'}"/>${lab}`;
}
function texSVG(c, scale, withStyle) {
  const d = DEFS[c.type], w = d.w, h = d.h;
  const fl = c.flip ? ` class="flipped" transform="translate(${w} 0) scale(-1 1)"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">${withStyle ? `<style>${TEX_CSS}</style>` : ''}${TEX_DEFS}<g class="${d.dark ? 'E' : 'A'}"><g${fl}>${d.draw(c)}${d.ports.map(portDeco).join('')}</g></g></svg>`;
}
function texSig(c) {
  const s = c.st;
  let st;
  switch (c.type) {
    case 'cyl': st = 0; break;
    case 'pb': st = 0; break;
    case 'timer': st = [s.on, s.done, Math.round(s.t * 10)]; break;
    case 'plc': st = [s.x, s.y, s.run, s.pw]; break;
    case 'mplc': case 'splc': case 'oplc': st = [s.x, s.y, s.pw, s.link, s.err, s.info, s.src]; break;
    case 'im3': case 'im6': case 'dcm': st = [s.mode, s.warn, Math.round(s.spd / 50)]; break;
    case 'axis': st = [Math.round(s.pos), s.homed, s.inp, s.mode, s.pw]; break;
    case 'lamp': st = 0; break;
    default: st = s;
  }
  return JSON.stringify([st, c.props, running, c.flip]);
}
function redraw(c) {
  const v = vis[c.id]; if (!v) return;
  v.busy = true; v.pend = false; v.last = performance.now();
  const plain = texSVG(c, 1, false);
  if (plain.includes('data-ctl')) {
    measureHost.innerHTML = plain;
    const root = measureHost.firstChild.getBoundingClientRect();
    v.ctlRects = [...measureHost.querySelectorAll('[data-ctl]')].map(el => {
      const r = el.getBoundingClientRect();
      return {ctl: el.dataset.ctl, x: r.left - root.left - 2, y: r.top - root.top - 2, w: r.width + 4, h: r.height + 4};
    });
  } else v.ctlRects = [];
  const img = new Image(), d = DEFS[c.type];
  img.onload = () => {
    if (!vis[c.id]) return;
    v.ctx.fillStyle = d.dark ? '#2b323c' : '#eef1f5'; v.ctx.fillRect(0, 0, v.canvas.width, v.canvas.height);
    v.ctx.drawImage(img, 0, 0, v.canvas.width, v.canvas.height);
    v.tex.needsUpdate = true; v.busy = false;
  };
  img.onerror = () => { v.busy = false; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(texSVG(c, TEX_SCALE, true));
}
function refreshComp(c, now) {
  const v = vis[c.id]; if (!v) return;
  const sig = texSig(c);
  if (sig !== v.sig) { v.sig = sig; v.pend = true; }
  if (v.pend && !v.busy && now - v.last > 50) redraw(c);
  if (v.extra) v.extra.update(c);
  v.selBox.visible = selSet.has(c.id);
}

/* ---------- 연결선 ---------- */
function portWorld(r) {
  const c = byId[r.c], p = portDef(r), v = vis[r.c], t = localToTable(c, p.x, p.y);
  return new V3(t.x, v.hgt + (p.k === 'air' ? 6 : 8), t.y);
}
function linkCurve(a, b, isAir) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const lift = (isAir ? 10 : 14) + Math.min(isAir ? 90 : 150, d * (isAir ? 0.13 : 0.22));
  const top = Math.max(a.y, b.y) + lift;
  return new THREE.CatmullRomCurve3([a.clone(), new V3(a.x, a.y + lift * 0.55, a.z), new V3(a.x + dx * 0.5, top, a.z + dz * 0.5), new V3(b.x, b.y + lift * 0.55, b.z), b.clone()], false, 'centripetal');
}
function buildLink(l) {
  const g = new THREE.Group(); scene.add(g);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), l.k === 'air' ? TUBE.idle : wireMat(l.color, false));
  mesh.castShadow = true; mesh.userData.link = l.id; g.add(mesh);
  const plugs = l.k === 'elec' ? [0, 1].map(() => { const p = new THREE.Mesh(GEO.plug, wireMat(l.color, false)); p.castShadow = true; p.userData.link = l.id; g.add(p); return p; }) : [];
  linkVis[l.id] = {g, mesh, plugs, key: ''};
  pickables.push(mesh);
  placeLink(l);
}
function placeLink(l) {
  const v = linkVis[l.id]; if (!v) return;
  const a = portWorld(l.a), b = portWorld(l.b), isAir = l.k === 'air';
  if (!isAir) { a.y += 6; b.y += 6; }
  v.mesh.geometry.dispose();
  v.mesh.geometry = new THREE.TubeGeometry(linkCurve(a, b, isAir), 48, isAir ? 3.4 : 2.1, 8, false);
  if (v.plugs.length) { v.plugs[0].position.copy(a); v.plugs[1].position.copy(b); }
}
function disposeLink(id) {
  const v = linkVis[id]; if (!v) return;
  scene.remove(v.g); v.mesh.geometry.dispose();
  pickables = pickables.filter(o => o !== v.mesh);
  delete linkVis[id];
}
function refreshLink(l) {
  const v = linkVis[l.id]; if (!v) return;
  let key;
  if (l.k === 'air') {
    const r = air.uf.f(KR(l.a));
    key = air.src.has(r) ? (air.vent.has(r) ? 'leak' : 'pres') : 'idle';
  } else {
    const r = elec.uf.f(KR(l.a));
    key = !elec.fault && [elec.fp, elec.fr, elec.fs, elec.ft].includes(r) ? 'live' : 'dead';
  }
  if (selLink === l.id) key = 'sel';
  if (key === v.key) return;
  v.key = key;
  const m = key === 'sel' ? (l.k === 'air' ? TUBE.sel : wireMat('#f59e0b', true)) : l.k === 'air' ? TUBE[key] : wireMat(l.color, key === 'live');
  v.mesh.material = m;
  v.plugs.forEach(p => p.material = l.k === 'air' ? m : wireMat(l.color, key === 'live'));
}
function relinkComp(id) { links.forEach(l => { if (l.a.c === id || l.b.c === id) placeLink(l); }); }

/* ---------- 전체 다시 그리기 ---------- */
function rebuildAll() {
  for (const id in vis) disposeComp(id);
  for (const id in linkVis) disposeLink(id);
  vis = {}; linkVis = {}; pickables = [];
  reindex();
  comps.forEach(buildComp);
  links.forEach(buildLink);
  $('#empty').style.display = comps.length ? 'none' : 'flex';
}
function addCompVis(c) { buildComp(c); $('#empty').style.display = 'none'; }
function removeCompsVis(ids) {
  for (const id of ids) {
    const v = vis[id]; if (!v) continue;
    const objs = new Set(); v.outer.traverse(o => objs.add(o));
    pickables = pickables.filter(o => !objs.has(o));
    disposeComp(id);
  }
}

/* =========================================================
   입력 처리
   ========================================================= */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function planePoint(e, h = 0) {
  setRay(e);
  const o = ray.ray.origin, d = ray.ray.direction;
  if (Math.abs(d.y) < 1e-6) return null;
  const t = (h - o.y) / d.y;
  return t > 0 ? {x: o.x + d.x * t, y: o.z + d.z * t} : null;
}
function pick(e) {
  setRay(e);
  const hits = ray.intersectObjects(pickables, false);
  for (const h of hits) {
    const u = h.object.userData;
    if (u.port) return {kind: 'port', ref: {c: u.cid, p: u.port}};
    if (u.ctl) return {kind: 'ctl', cid: u.cid, ctl: u.ctl};
    if (u.top) {
      const d = DEFS[byId[u.cid].type], v = vis[u.cid];
      const tx = h.uv.x * d.w, ty = (1 - h.uv.y) * d.h;
      const r = v.ctlRects.find(q => tx >= q.x && tx <= q.x + q.w && ty >= q.y && ty <= q.y + q.h);
      return r ? {kind: 'ctl', cid: u.cid, ctl: r.ctl} : {kind: 'comp', cid: u.cid};
    }
    if (u.cid) return {kind: 'comp', cid: u.cid};
    if (u.link) return {kind: 'link', id: u.link};
  }
  return null;
}

let drag = null, pendingLink = null, hoverPort = null;
const tempLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), new THREE.LineDashedMaterial({color: 0xf59e0b, dashSize: 8, gapSize: 5}));
tempLine.visible = false; tempLine.frustumCulled = false;

function setPortHighlight(from) {
  const k = from ? portDef(from).k : null;
  for (const id in vis) for (const pid in vis[id].ports) {
    const pv = vis[id].ports[pid];
    let m = pv.base;
    if (from) { if (from.c === id && from.p === pid) m = MAT.hiOrange; else if (pv.k === k) m = MAT.hiGreen; }
    pv.jack.material = m;
  }
}
function endLinking() { pendingLink = null; tempLine.visible = false; setPortHighlight(null); }
function showTemp(from, e) {
  const a = portWorld(from), p = planePoint(e, a.y);
  if (!p) return;
  const pos = tempLine.geometry.attributes.position;
  pos.setXYZ(0, a.x, a.y + 4, a.z); pos.setXYZ(1, p.x, a.y + 4, p.y); pos.needsUpdate = true;
  tempLine.computeLineDistances(); tempLine.visible = true;
}

function bindInput() {
  scene.add(tempLine);
  const el = renderer.domElement;
  el.addEventListener('contextmenu', e => e.preventDefault());
  /* 터치: 두 손가락 = 확대·축소(벌리기) + 회전(좌우)·기울기(상하) */
  const tp = new Map();
  const two = () => { const [a, b] = [...tp.values()]; return {d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2}; };
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      tp.set(e.pointerId, {x: e.clientX, y: e.clientY});
      if (tp.size === 2) {
        if (drag && drag.mode === 'move') for (const o of drag.orig) { o.c.x = o.x; o.c.y = o.y; placeComp(o.c); relinkComp(o.c.id); }
        if (drag && drag.mode === 'link') endLinking();
        const t = two(); drag = {mode: 'pinch', d0: t.d, r0: cam.r, mx: t.mx, my: t.my, th: cam.th, ph: cam.ph};
        return;
      }
      if (tp.size > 2) return;
    }
  }, true);
  el.addEventListener('pointermove', e => {
    if (!tp.has(e.pointerId)) return;
    tp.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (drag && drag.mode === 'pinch' && tp.size === 2) {
      const t = two();
      cam.r = clamp(drag.r0 * drag.d0 / Math.max(20, t.d), 150, 9000);
      cam.th = drag.th - (t.mx - drag.mx) * 0.006;
      cam.ph = clamp(drag.ph - (t.my - drag.my) * 0.005, 0.015, 1.45);
      updateCam();
      e.stopImmediatePropagation();
    }
  }, true);
  const tEnd = e => { if (!tp.delete(e.pointerId)) return; if (drag && drag.mode === 'pinch') { drag = tp.size ? {mode: 'none'} : null; e.stopImmediatePropagation(); } };
  el.addEventListener('pointerup', tEnd, true);
  el.addEventListener('pointercancel', tEnd, true);
  el.addEventListener('pointerdown', e => {
    if (drag && (drag.mode === 'pinch' || drag.mode === 'none')) return;
    el.setPointerCapture(e.pointerId);
    if (e.button === 2) { drag = {mode: 'orbit', sx: e.clientX, sy: e.clientY, th: cam.th, ph: cam.ph}; return; }
    if (e.button === 1) { drag = {mode: 'pan', start: planePoint(e)}; return; }
    const hit = pick(e);
    if (hit && hit.kind === 'port') {
      if (pendingLink) { const l = tryLink(pendingLink, hit.ref); endLinking(); if (l) { buildLink(l); save(); } return; }
      drag = {mode: 'link', from: hit.ref, sx: e.clientX, sy: e.clientY, moved: false};
      setPortHighlight(hit.ref); showTemp(hit.ref, e);
      return;
    }
    if (pendingLink) endLinking();
    if (hit && hit.kind === 'ctl') {
      const c = byId[hit.cid];
      ctlDown(c, hit.ctl); drag = {mode: 'ctl', c, ctl: hit.ctl};
      return;
    }
    if (hit && hit.kind === 'comp') {
      const id = hit.cid;
      if (e.ctrlKey || e.shiftKey) { selSet.has(id) ? selSet.delete(id) : selSet.add(id); selLink = null; onSelChange(); return; }
      if (!selSet.has(id)) { selSet = new Set([id]); selLink = null; onSelChange(); }
      const p0 = planePoint(e);
      drag = {mode: 'move', p0, moved: false, orig: [...selSet].map(i => ({c: byId[i], x: byId[i].x, y: byId[i].y}))};
      return;
    }
    if (hit && hit.kind === 'link') { selSet = new Set(); selLink = hit.id; onSelChange(); return; }
    if (e.shiftKey) { drag = {mode: 'box', sx: e.clientX, sy: e.clientY}; return; }
    drag = {mode: 'pan', start: planePoint(e), sx: e.clientX, sy: e.clientY, click: true};
  });
  el.addEventListener('pointermove', e => {
    if (pendingLink) showTemp(pendingLink, e);
    if (!drag) { hoverCursor(e); return; }
    if (drag.mode === 'orbit') {
      cam.th = drag.th - (e.clientX - drag.sx) * 0.006;
      cam.ph = clamp(drag.ph - (e.clientY - drag.sy) * 0.005, 0.015, 1.45);
    } else if (drag.mode === 'pan' && drag.start) {
      if (drag.click && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.click = false;
      const p = planePoint(e);
      if (p) { cam.tx += drag.start.x - p.x; cam.tz += drag.start.y - p.y; updateCam(); }
    } else if (drag.mode === 'move') {
      const p = planePoint(e); if (!p || !drag.p0) return;
      const dx = snap(p.x - drag.p0.x), dy = snap(p.y - drag.p0.y);
      for (const o of drag.orig) {
        const nx = o.x + dx, ny = o.y + dy;
        if (nx !== o.c.x || ny !== o.c.y) { o.c.x = nx; o.c.y = ny; placeComp(o.c); relinkComp(o.c.id); drag.moved = true; }
      }
    } else if (drag.mode === 'link') {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
      showTemp(drag.from, e);
    } else if (drag.mode === 'box') {
      const b = $('#boxsel'), r = el.getBoundingClientRect();
      const x0 = Math.min(drag.sx, e.clientX) - r.left, y0 = Math.min(drag.sy, e.clientY) - r.top;
      Object.assign(b.style, {display: 'block', left: x0 + 'px', top: y0 + 'px', width: Math.abs(e.clientX - drag.sx) + 'px', height: Math.abs(e.clientY - drag.sy) + 'px'});
    }
  });
  el.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d) return;
    if (d.mode === 'ctl') ctlUp(d.c, d.ctl);
    else if (d.mode === 'move' && d.moved) { save(); if (selSet.size === 1) renderProps(); }
    else if (d.mode === 'pan' && d.click) { if (selSet.size || selLink) { selSet = new Set(); selLink = null; onSelChange(); } }
    else if (d.mode === 'link') {
      const hit = pick(e);
      if (hit && hit.kind === 'port' && !sameRef(hit.ref, d.from)) {
        const l = tryLink(d.from, hit.ref); endLinking();
        if (l) { buildLink(l); save(); }
      } else if (!d.moved) { pendingLink = d.from; toast('연결할 다른 단자를 클릭하세요. (취소: Esc)'); }
      else endLinking();
    } else if (d.mode === 'box') {
      $('#boxsel').style.display = 'none';
      const r = el.getBoundingClientRect();
      const x0 = Math.min(d.sx, e.clientX), x1 = Math.max(d.sx, e.clientX), y0 = Math.min(d.sy, e.clientY), y1 = Math.max(d.sy, e.clientY);
      for (const c of comps) {
        const f = footprint(c), p = new V3(f.cx, 10, f.cy).project(camera);
        const sx = r.left + (p.x + 1) / 2 * r.width, sy = r.top + (1 - p.y) / 2 * r.height;
        if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) selSet.add(c.id);
      }
      selLink = null; onSelChange();
    }
  });
  el.addEventListener('wheel', e => {
    e.preventDefault();
    const before = planePoint(e);
    cam.r = clamp(cam.r * (e.deltaY < 0 ? 0.9 : 1.1), 150, 9000);
    updateCam();
    const after = planePoint(e);
    if (before && after) { cam.tx += before.x - after.x; cam.tz += before.y - after.y; updateCam(); }
  }, {passive: false});
}
function hoverCursor(e) {
  const hit = pick(e), el = renderer.domElement;
  const hp = hit && hit.kind === 'port' ? hit.ref : null;
  if (!pendingLink) {
    if (hoverPort && (!hp || !sameRef(hp, hoverPort))) { const pv = vis[hoverPort.c] && vis[hoverPort.c].ports[hoverPort.p]; if (pv) pv.jack.material = pv.base; }
    if (hp) { const pv = vis[hp.c].ports[hp.p]; pv.jack.material = MAT.hiOrange; }
  }
  hoverPort = hp;
  el.style.cursor = !hit ? 'default' : hit.kind === 'port' ? 'crosshair' : hit.kind === 'ctl' ? 'pointer' : hit.kind === 'comp' ? 'move' : 'pointer';
}

/* ---------- 화면 맞춤 · 미니맵 ---------- */
function bounds() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of comps) { const f = footprint(c); x0 = Math.min(x0, f.x0); y0 = Math.min(y0, f.y0); x1 = Math.max(x1, f.x1); y1 = Math.max(y1, f.y1); }
  return comps.length ? {x0, y0, x1, y1} : {x0: 0, y0: 0, x1: 1200, y1: 700};
}
function fitView() {
  const b = bounds();
  cam.tx = (b.x0 + b.x1) / 2; cam.tz = (b.y0 + b.y1) / 2 + 40;
  const span = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * camera.aspect, 400);
  cam.r = clamp(span / camera.aspect / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.25 / Math.max(0.6, Math.cos(cam.ph) * 0.6 + 0.4), 300, 9000);
  updateCam();
}
function drawMinimap() {
  const cv = $('#minimap'); if (!cv || cv.style.display === 'none') return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const b = bounds(), pad = 300;
  const bx0 = Math.min(b.x0, cam.tx) - pad, bx1 = Math.max(b.x1, cam.tx) + pad, by0 = Math.min(b.y0, cam.tz) - pad, by1 = Math.max(b.y1, cam.tz) + pad;
  const s = Math.min(W / (bx1 - bx0), H / (by1 - by0));
  const ox = (W - (bx1 - bx0) * s) / 2, oy = (H - (by1 - by0) * s) / 2;
  const mx = x => ox + (x - bx0) * s, my = y => oy + (y - by0) * s;
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, W, H);
  for (const c of comps) {
    const f = footprint(c), d = DEFS[c.type];
    g.fillStyle = selSet.has(c.id) ? '#f59e0b' : d.grp === 'air' ? '#60a5fa' : d.grp === 'motor' ? '#a78bfa' : d.grp === 'sens' ? '#34d399' : '#475569';
    g.fillRect(mx(f.x0), my(f.y0), Math.max(2, (f.x1 - f.x0) * s), Math.max(2, (f.y1 - f.y0) * s));
  }
  // 화면에 보이는 영역
  const r = renderer.domElement.getBoundingClientRect();
  const corners = [[0, 0], [r.width, 0], [r.width, r.height], [0, r.height]].map(([x, y]) => planePoint({clientX: r.left + x, clientY: r.top + y}));
  if (corners.every(Boolean)) {
    g.strokeStyle = '#dc2626'; g.lineWidth = 1.5; g.beginPath();
    corners.forEach((p, i) => i ? g.lineTo(mx(p.x), my(p.y)) : g.moveTo(mx(p.x), my(p.y)));
    g.closePath(); g.stroke();
  }
  cv._map = {bx0, by0, s, ox, oy};
}
function minimapClick(e) {
  const cv = $('#minimap'), m = cv._map; if (!m) return;
  const r = cv.getBoundingClientRect();
  cam.tx = (e.clientX - r.left - m.ox) / m.s + m.bx0; cam.tz = (e.clientY - r.top - m.oy) / m.s + m.by0; updateCam();
}

/* ---------- 렌더 루프 ---------- */
let lastT = performance.now(), mmTick = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  tick(dt);
  plcLinkTick(now);
  for (const c of comps) refreshComp(c, now);
  for (const l of links) refreshLink(l);
  flowTex.offset.x -= dt * 2.2; leakTex.offset.x -= dt * 4;
  updateCam();
  renderer.render(scene, camera);
  if (ladderId) updateLadderMon();
  if (++mmTick % 6 === 0) { drawMinimap(); updateStatus(); }
  requestAnimationFrame(frame);
}
