/* 좌표 계산과 성도 그리기. 모든 치수는 A4 용지 기준 mm. */
const Sky = (() => {
  const A = Astronomy, D = Math.PI / 180;
  const DIRS = [['T', '시간표', null], ['Z', '전천', null], ['N', '북', 0], ['NE', '북동', 45], ['E', '동', 90], ['SE', '남동', 135], ['S', '남', 180], ['SW', '남서', 225], ['W', '서', 270], ['NW', '북서', 315]];
  const PLANETS = [['Mercury', '수성'], ['Venus', '금성'], ['Mars', '화성'], ['Jupiter', '목성'], ['Saturn', '토성'], ['Uranus', '천왕성'], ['Neptune', '해왕성']];
  const KIND = { oc: '산개성단', gc: '구상성단', gx: '은하', nb: '성운', pn: '행성상성운', as: '성군' };
  const CORE = { M42: 6, M31: 15, M8: 15, M17: 10 }; // 중심이 특히 밝아 전체 크기로 판단하면 안 되는 천체
  // 계절 길잡이: 이름, 닫힌 도형인지, 꼭짓점 별
  const GUIDES = [['겨울철 육각형', 1, ['시리우스', '프로키온', '폴룩스', '카펠라', '알데바란', '리겔']], ['겨울철 대삼각형', 1, ['시리우스', '프로키온', '베텔게우스']], ['봄철 대삼각형', 1, ['아르크투루스', '스피카', '데네볼라']], ['봄철 대곡선', 0, ['알리오츠', '미자르', '알카이드', '아르크투루스', '스피카']], ['여름철 대삼각형', 1, ['베가', '데네브', '알타이르']], ['가을철 사각형', 1, ['알페라츠', '셰아트', '마르카브', '알게니브']]];
  let data = null;

  const vec = (ra, dec) => [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // 지평 벡터: x=북, y=서, z=천정
  const hvec = (az, alt) => [Math.cos(alt * D) * Math.cos(az * D), -Math.cos(alt * D) * Math.sin(az * D), Math.sin(alt * D)];
  const altaz = v => ({ alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / D, az: (Math.atan2(-v[1], v[0]) / D + 360) % 360 });
  const rot = (m, v) => [0, 1, 2].map(j => m[0][j] * v[0] + m[1][j] * v[1] + m[2][j] * v[2]);

  const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const unrot = (m, v) => [0, 1, 2].map(j => m[j][0] * v[0] + m[j][1] * v[1] + m[j][2] * v[2]);
  // 별자리마다 확대 지도의 중심과 크기
  function figures(sky) {
    const g = {};
    for (const [id, ls] of sky.lines) (g[id] ??= []).push(...ls.flat().map(q => vec(q[0], q[1])));
    return Object.fromEntries(Object.entries(g).map(([id, vs]) => {
      let c = unit(vs.reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]));
      for (let i = 0; i < 60; i++) { const far = vs.reduce((a, v) => dot(v, c) < dot(a, c) ? v : a); c = unit(c.map((x, j) => x + far[j] * .5 / (i + 2))); }
      const rad = Math.max(...vs.map(v => Math.acos(Math.min(1, dot(v, c))) / D));
      return [id, { c, fov: Math.min(85, Math.max(14, rad * 2.35)) }];
    }));
  }
  // 6.5~10등급 별. 확대할 때만 읽는다.
  function loadDeep(buf) {
    const n = buf.byteLength / 9, ra = new Uint32Array(buf, 0, n), de = new Int32Array(buf, n * 4, n), m = new Uint8Array(buf, n * 8, n), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const q = vec(ra[i] / 4294967295 * 360, de[i] / 2147483647 * 90); v[i * 3] = q[0]; v[i * 3 + 1] = q[1]; v[i * 3 + 2] = q[2]; }
    data.deep = { n, v, m };
  }

  // ---- 오늘 하늘에서 보이는 한계 ----
  // 보틀 등급별 대표 밝기(mag/arcsec²)
  const SQM = [0, 21.9, 21.7, 21.45, 21, 19.8, 18.9, 18.25, 17.7, 17];
  const nL = q => 34.08 * Math.exp(20.7233 - .92104 * q), toSqm = b => (20.7233 - Math.log(b / 34.08)) / .92104;
  const toNelm = q => 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - q / 5) + 1); // Schaefer 1990
  const gain = mm => Math.max(0, 5 * Math.log10(mm / 7) - .3), K = .25;
  function seeing(st, o) {
    const base = nL(o.fit ? o.fit.q : SQM[o.bortle]), off = o.fit ? o.fit.off : 0, X = v => 1 / Math.sqrt(1 - .96 * (1 - v[2] * v[2]));
    const moonUp = st.moon.v[2] > 0, al = Math.min(180, Math.abs(180 - st.moon.phase));
    const I = Math.pow(10, -.4 * (3.84 + .026 * al + 4e-9 * Math.pow(al, 4))), Xm = moonUp ? X(st.moon.v) : 0;
    const tw = st.sunAlt < -18 ? 0 : nL(st.sunAlt > -6 ? 13 - (st.sunAlt + 6) * 1.2 : 13 + (-6 - st.sunAlt) * .75);
    const sky = v => {
      let b = base + tw;
      if (moonUp) { // Krisciunas & Schaefer 1991
        const c = Math.max(-1, Math.min(1, dot(v, st.moon.v))), rho = Math.max(1, Math.acos(c) / D);
        const f = Math.pow(10, 5.36) * (1.06 + c * c) + (rho < 10 ? 6.2e7 / (rho * rho) : Math.pow(10, 6.15 - rho / 40));
        b += f * I * Math.pow(10, -.4 * K * Xm) * (1 - Math.pow(10, -.4 * K * X(v)));
      }
      return toSqm(b);
    };
    const lim = v => toNelm(sky(v)) - K * (X(v) - 1) + off;
    // 넓게 퍼진 천체는 하늘이 밝을수록 불리하다(경험식)
    const need = (m, t, dim, v) => {
      const q = sky(v), l = toNelm(q) - K * (X(v) - 1) - .5 + off, f = Math.max(0, Math.min(1.2, (22 - q) / 4)), w = 2.5 * Math.log10(Math.max(3, Math.min(60, dim || 3)) / 3);
      const e = m + f * (t === 'gx' || t === 'nb' ? 1.2 + w : t === 'gc' ? .5 + w * .5 : t === 'pn' ? .5 : 0);
      return e < l ? '맨눈' : e < l + gain(o.finderMm) ? '파인더' : e < l + gain(o.scopeMm) ? '망원경' : '';
    };
    const z = [0, 0, 1];
    return { lim, need, zenith: lim(z), dark: toNelm(toSqm(base + tw)) + off, moon: moonUp }; // dark: 달이 없을 때의 천정 한계
  }
  // 천정 한계가 n등급이 되게 하는 바탕 하늘을 구한다. 그 시각의 달빛과 박명은 따로 두므로,
  // 달이 뜨거나 지면 맞춘 값도 함께 달라진다. 하늘 밝기로 설명되지 않는 나머지는 눈의 차이(off)로 본다
  function calib(st, o, n, cap = 99) {
    const now = seeing(st, { ...o, fit: null }); if (now.dark - now.zenith > .3) return { q: SQM[o.bortle], off: n - now.zenith }; // 달이 밝으면 바탕 하늘을 가려낼 수 없어 장소 추정값을 그대로 쓴다
    const zen = q => seeing(st, { ...o, fit: { q, off: 0 } }).zenith; let a = 8, b = 22; for (let i = 0; i < 24; i++) { const q = (a + b) / 2; if (zen(q) < n) a = q; else b = q; }
    return { q: b, off: Math.min(cap, n - zen(b)) };
  }

  // 별을 세는 구역: 바라보는 쪽 좌우 25°(양손 두 뼘), 지평선이나 장애물 위부터 천정까지
  const WEDGE = 25;
  function tally(st, o, az, n) {
    const L = [...data.stars.map(q => ({ m: q.m, v: rot(st.M, q.v) })), ...st.planets].filter(({ v }) => { if (blocked(o, v)) return false; const a = altaz(v); return Math.abs((a.az - az + 540) % 360 - 180) <= WEDGE; });
    const count = q => { const see = seeing(st, { ...o, fit: calib(st, o, q) }); return L.filter(x => x.m < see.lim(x.v)).length; };
    const solve = N => { let a = 0, b = 6.8; for (let i = 0; i < 14; i++) { const q = (a + b) / 2; if (count(q) < N) a = q; else b = q; } return b; };
    return { most: count(6.8), at: solve(n), lo: solve(Math.max(.5, n - Math.sqrt(n))), hi: solve(n + Math.sqrt(n)) };
  }

  function load(stars, sky, decl) {
    const con = {};
    for (const c of sky.cons) con[c[0]] = c[1] + '자리';
    data = {
      stars: stars.map(s => ({ v: vec(s[0], s[1]), m: s[2], b: /^[α-ω]/.test(s[3] || '') ? s[3][0] : '', n: s[4] || '' })),
      cons: sky.cons.map(c => ({ id: c[0], v: vec(c[3], c[4]), n: c[1] + '자리', rank: c[5] })),
      lines: sky.lines.flatMap(l => l[1].map(p => ({ id: l[0], p: p.map(q => vec(q[0], q[1])) }))),
      dso: sky.dso.map(d => ({ id: d[0], n: d[1], t: d[2], m: d[3], dim: d[4], core: CORE[d[0]] || d[4], v: vec(d[5], d[6]), ra: d[5], messier: !!d[7], con: con[A.Constellation(d[5] / 15, d[6]).symbol] || '' })),
      decl, figs: figures(sky), ids: Object.fromEntries(sky.cons.map(c => [c[0], c[1] + '자리'])), deep: null,
      mw: sky.mw.map(r => r.map(p => p.map(q => vec(q[0], q[1])))), con
    };
    data.guides = GUIDES.map(([n, closed, v]) => { const p = v.map(x => data.stars.find(q => q.n === x)); return { n, stars: p, path: closed ? [...p, p[0]] : p }; });
  }

  // 한 시각의 하늘 상태. J2000 좌표에 세차·장동·지구 자전을 적용한다.
  function moment(date, lat, lon) {
    const obs = new A.Observer(lat, lon, 0), t = A.MakeTime(date);
    const M = A.Rotation_EQJ_HOR(t, obs).rot;
    const body = (b, tt, m) => { const e = A.Equator(b, tt, obs, false, true).vec, r = Math.hypot(e.x, e.y, e.z); return rot(m, [e.x / r, e.y / r, e.z / r]); };
    const conOf = b => { const e = A.Equator(b, t, obs, false, true); return data.con[A.Constellation(e.ra, e.dec).symbol] || ''; };
    const sun = body('Sun', t, M), moon = body('Moon', t, M), il = A.Illumination('Moon', t);
    return {
      date, lat, lon, M, sun, sunAlt: altaz(sun).alt,
      lst: (A.SiderealTime(t) + lon / 15 + 48) % 24,
      moon: { v: moon, m: il.mag, f: il.phase_fraction, phase: A.MoonPhase(t), con: conOf('Moon') },
      planets: PLANETS.map(([b, n]) => ({ n, v: body(b, t, M), m: A.Illumination(b, t).mag, con: conOf(b) }))
    };
  }

  // 그날 밤의 일몰·박명·일출·월출몰
  function night(noon, lat, lon) {
    const o = new A.Observer(lat, lon, 0), t = A.MakeTime(noon), g = x => x ? x.date : null;
    return {
      set: g(A.SearchRiseSet('Sun', o, -1, t, 1)), dusk: g(A.SearchAltitude('Sun', o, -1, t, 1, -18)),
      dawn: g(A.SearchAltitude('Sun', o, 1, t, 1, -18)), rise: g(A.SearchRiseSet('Sun', o, 1, t, 1)),
      moonrise: g(A.SearchRiseSet('Moon', o, 1, t, 1)), moonset: g(A.SearchRiseSet('Moon', o, -1, t, 1))
    };
  }

  // 평사도법. 하늘을 올려다본 모양이므로 북쪽을 위로 두면 동쪽이 왼쪽이다.
  // geo: { f 바라보는 곳(지평 벡터), u 위쪽, cx, cy, s(mm), box 또는 R, flip }
  function projector(g) {
    const { f, cx, cy, s, box, R } = g, u = unit(g.u.map((x, i) => x - f[i] * dot(g.u, f))), r = cross(f, u), fx = /h/.test(g.flip) ? -1 : 1, fy = /v/.test(g.flip) ? -1 : 1;
    const p = v => { const k = 2 / Math.max(1e-3, 1 + dot(f, v)); return [cx + fx * s * k * dot(r, v), cy - fy * s * k * dot(u, v)]; };
    const inv = (x, y) => { const X = fx * (x - cx) / s, Y = -fy * (y - cy) / s, q = X * X + Y * Y, d = 4 + q; return unit([0, 1, 2].map(i => (4 - q) / d * f[i] + 4 * X / d * r[i] + 4 * Y / d * u[i])); };
    const inside = (x, y, m = 0) => R ? Math.hypot(x - cx, y - cy) < R - m : x > box[0] + m && x < box[2] - m && y > box[1] + m && y < box[3] - m;
    return { ...g, all: !!R, p, inv, inside, fx, fy, deg: s * D };
  }
  const PAPER = [10, 28, 200, 206];
  const paperGeo = view => view[2] === null ? { f: [0, 0, 1], u: [1, 0, 0], cx: 105, cy: 117, s: 42.5, R: 85, fov: 180 }
    : { f: hvec(view[2], 40), u: [0, 0, 1], cx: 105, cy: 128, s: 96.6, box: PAPER, fov: 95, az: view[2] };
  const fovScale = (w, fov) => w / (4 * Math.tan(fov * D / 4));
  const zenithUp = f => f[2] > .9995 ? [1, 0, 0] : [0, 0, 1];

  const pad = n => String(n).padStart(2, '0');
  const local = (d, tz) => { const x = new Date(d.getTime() + tz * 36e5); return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate(), w: '일월화수목금토'[x.getUTCDay()], hm: pad(x.getUTCHours()) + ':' + pad(x.getUTCMinutes()) }; };
  const skyState = a => a > -0.83 ? '낮' : a > -6 ? '시민박명' : a > -12 ? '항해박명' : a > -18 ? '천문박명' : '완전한 밤';
  const sgn = n => (n < 0 && Math.round(n) ? '−' : '') + Math.abs(Math.round(n)) + '°';
  const mag = m => (m <= -.05 ? '−' : '') + Math.abs(m).toFixed(1);
  // 정북에서 동쪽 또는 서쪽으로 돌린 각도
  const fromN = az => { const a = Math.round(az) % 360; return `${compass(a)} ${a}°`; };
  const turn = az => az === 0 ? '방위각 0°, 정북' : az === 180 ? '방위각 180°, 정북의 반대쪽' : az < 180 ? `방위각 ${az}°, 정북에서 오른쪽으로 ${az}°` : `방위각 ${az}°, 정북에서 왼쪽으로 ${360 - az}°`;
  const short = n => n.replace(/자리$/, '');
  // 건물·산에 가린 높이. mask는 방위 5°마다 고도를 적은 72칸 배열
  const skyline = (o, az) => { const m = o.mask; if (!m) return 0; const q = ((az % 360) + 360) % 360 / 5, i = Math.floor(q); return m[i % 72] * (1 - q + i) + m[(i + 1) % 72] * (q - i); };
  const blocked = (o, v) => { if (v[2] <= 0) return true; if (!o.mask) return false; const a = altaz(v); return a.alt < skyline(o, a.az); };
  // 자기 편각(동쪽 +). WMM2025로 만든 5° 간격 표를 보간한다
  function declination(lat, lon) {
    const T = data.decl, y = Math.min(35.999, (lat + 90) / 5), x = ((lon + 180) % 360) / 5, i = Math.floor(y), k = Math.floor(x); let a = 0, b = 0;
    for (const [n, w] of [[i, 1 - y + i], [i + 1, y - i]]) for (const [m, u] of [[k, 1 - x + k], [k + 1, x - k]]) { const d = T[n][m % 72] / 10 * D; a += w * u * Math.sin(d); b += w * u * Math.cos(d); }
    return Math.atan2(a, b) / D;
  }
  const magNote = st => { const d = declination(st.lat, st.lon), a = Math.abs(Math.round(d)); return !a ? '방위각은 정북 기준이며, 이곳에서는 나침반의 북과 거의 같습니다.' : `방위각은 정북 기준입니다. 나침반(자북)으로 볼 때는 ${a}°를 ${d < 0 ? '더합니다' : '뺍니다'}. 예: 90° → 나침반 ${90 - Math.round(d)}°`; };
  // 한 방향(±45°)에 떠 있는 별자리. 눈에 잘 띄는 것부터 고른다.
  function consIn(st, az, n, o = {}) {
    const a = data.cons.map(c => ({ n: c.n, rank: c.rank, ...altaz(rot(st.M, c.v)) })).map(c => ({ ...c, d: Math.abs((c.az - az + 540) % 360 - 180) })).filter(c => c.alt > Math.max(10, skyline(o, c.az)) && c.alt < 78 && c.d < 45);
    return [...new Set(a.sort((x, y) => x.rank - y.rank || x.d - y.d).map(c => c.n))].slice(0, n);
  }
  // 칸이 모자라면 처음과 끝을 지키며 고르게 뽑는다
  const spread = (n, max) => n <= max ? Array.from({ length: n }, (_, i) => i) : Array.from({ length: max }, (_, i) => Math.round(i * (n - 1) / (max - 1)));
  const compass = az => ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(az / 45) % 8];
  const coord = (lat, lon) => `${lat < 0 ? '남위' : '북위'} ${Math.abs(lat).toFixed(4)}°  ${lon < 0 ? '서경' : '동경'} ${Math.abs(lon).toFixed(4)}°`;
  const offText = m => m === 0 ? '기준' : '+' + (m % 60 ? (m < 60 ? m + '분' : Math.floor(m / 60) + 'h ' + m % 60 + '분') : m / 60 + 'h');

  function symbol(pen, t, x, y, r) {
    const w = .22, c = 1;
    if (t === 'oc') pen.circle(x, y, r, { fill: 0, stroke: c, w: .28, dash: [.5, .45] });
    else if (t === 'gc') { pen.circle(x, y, r, { fill: 0, stroke: c, w }); pen.line([[x - r, y], [x + r, y]], { c, w }); pen.line([[x, y - r], [x, y + r]], { c, w }); }
    else if (t === 'gx') pen.poly([Array.from({ length: 24 }, (_, i) => { const a = i * 15 * D, q = -.5, X = r * 1.35 * Math.cos(a), Y = r * .62 * Math.sin(a); return [x + X * Math.cos(q) - Y * Math.sin(q), y + X * Math.sin(q) + Y * Math.cos(q)]; })], { fill: .3, stroke: c, w });
    else if (t === 'nb') pen.poly([[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]], { fill: 0, stroke: c, w });
    else if (t === 'pn') { pen.circle(x, y, r * .65, { fill: 0, stroke: c, w }); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pen.line([[x + a * r * .65, y + b * r * .65], [x + a * r * 1.35, y + b * r * 1.35]], { c, w }); }
    else pen.line([[x - r, y + r], [x, y - r], [x + r, y + r], [x - r, y + r]], { c, w });
  }
  const planetMark = (pen, x, y, r) => { pen.circle(x, y, r + .5, { fill: 0 }); pen.circle(x, y, r, { fill: 0, stroke: 1, w: .35 }); pen.circle(x, y, r * .45, { fill: 1 }); };
  function moonMark(pen, x, y, r, frac, ang) {
    // 밝은 가장자리를 ang 방향(해 쪽)으로 두고 어두운 부분을 칠한다
    const k = 1 - 2 * frac, pts = [];
    for (let i = 0; i <= 20; i++) { const a = (90 + i * 9) * D; pts.push([Math.cos(a), Math.sin(a)]); }
    for (let i = 0; i <= 20; i++) { const a = (270 + i * 9) * D; pts.push([k * Math.cos(a), Math.sin(a)]); }
    pen.circle(x, y, r + .5, { fill: 0 });
    pen.circle(x, y, r, { fill: pen.dark ? 1 : 0 });
    pen.poly([pts.map(([a, b]) => [x + r * (a * Math.cos(ang) - b * Math.sin(ang)), y + r * (a * Math.sin(ang) + b * Math.cos(ang))])], { fill: pen.dark ? .22 : .62 });
    pen.circle(x, y, r, { stroke: 1, w: .3 });
  }

  function header(pen, st, o, title, sub, right, tag) {
    const L = local(st.date, o.tz);
    pen.rect(0, 0, 210, 297, { fill: 0 });
    pen.text(title, 10, 19, { size: 8.6, bold: 1 });
    pen.text(sub, 10 + pen.measure(title, 8.6, 1) + 4, 19, { size: 3.5, bold: 1 });
    pen.text(`${o.place ? o.place + '  ' : ''}${coord(st.lat, st.lon)}`, 10, 25, { size: 3 });
    pen.text(right, 200, 19, { size: 8.6, bold: 1, align: 'right' });
    if (tag) {
      const tw = pen.measure(right, 8.6, 1), ow = pen.measure(tag, 4.4, 1) + 4;
      pen.rect(200 - tw - 4 - ow, 12.4, ow, 6.8, { fill: 1 });
      pen.text(tag, 200 - tw - 4 - ow / 2, 17.35, { size: 4.4, bold: 1, align: 'center', c: 0 });
    }
    pen.text(`${L.y}년 ${L.mo}월 ${L.d}일 (${L.w})  UTC${o.tz < 0 ? '−' : '+'}${Math.abs(o.tz)}`, 200, 25, { size: 3, align: 'right' });
  }
  const footer = (pen, s, page, pages) => { pen.text(s, 10, 290.5, { size: 2.6, c: .7 }); if (pages) pen.text(`${page} / ${pages}`, 200, 290.5, { size: 2.6, c: .7, align: 'right' }); };
  const mark = (pen, sym, x, y, r, f) => sym === 'moon' ? moonMark(pen, x, y, r * 1.1, f, 0) : sym === 'planet' ? planetMark(pen, x, y, r) : symbol(pen, sym, x, y, r);
  const fit = (pen, n, size, w) => { if (pen.measure(n, size, 1) <= w) return n; n = n.split(' (')[0]; const q = n.match(/^(M\d+|(?:NGC|IC|Cr|Mel) \d+) /); return pen.measure(n, size, 1) <= w || !q ? n : q[1]; };

  // 기호 설명에 쓰는 작은 그림 하나(5×5)
  function icon(pen, t) {
    pen.rect(0, 0, 5, 5, { fill: 0 });
    if (t === 'star') { pen.circle(1.5, 2.5, 1.1, { fill: 1 }); pen.circle(3.9, 2.5, .5, { fill: 1 }); }
        else if (t === 'hid') for (const p of [[1.2, 1.6], [3.4, 1.2], [2.6, 3.6]]) pen.circle(...p, .32, { fill: .5 });
    else if (t === 'line') { pen.line([[.4, 4], [2.4, 1.2], [4.6, 2.6]], { c: .55, w: .3 }); for (const p of [[.6, 3.8], [2.4, 1.2], [4.5, 2.6]]) pen.circle(...p, .45, { fill: 1 }); }
    else if (t === 'mw') for (const q of [0, 2]) pen.line([[0, 1 + q], [1.6, 1.8 + q], [3.2, 1 + q], [5, 1.9 + q]], { c: .6, w: .2 });
    else if (t === 'con') { pen.line([[.4, 4.2], [2.2, 2.6]], { c: .8, w: .25, dash: [.4, .4] }); pen.text('가', 2.2, 2.8, { size: 2.6 }); }
    else if (t === 'sname') { pen.circle(1, 3.8, .6, { fill: 1 }); pen.text('가', 1.9, 3, { size: 2.8 }); }
    else if (t === 'alt') for (const q of [1.3, 3.1]) pen.line([[.3, q], [1.7, q + .5], [3.3, q + .5], [4.7, q]], { c: .7, w: .22 });
    else if (t === 'ast') pen.line([[.6, 4.2], [2.5, .7], [4.5, 3.8], [.6, 4.2]], { c: .85, w: .25, dash: [1, .4] });
    else if (t === 'az') for (const q of [-1, 0, 1]) pen.line([[2.5 + q * .7, .5], [2.5 + q * 1.7, 4.5]], { c: .7, w: .22 });
    else if (t === 'zen') { pen.line([[.9, 2.5], [4.1, 2.5]], { c: 1, w: .25 }); pen.line([[2.5, .9], [2.5, 4.1]], { c: 1, w: .25 }); }
    else if (t === 'ring') pen.circle(2.5, 2.5, 1.9, { stroke: 1, w: .32 });
    else if (t === 'eye') pen.circle(2.5, 2.5, 1.9, { stroke: 1, w: .32, dash: [.9, .6] });
    else mark(pen, t, 2.5, 2.5, 1.5, .4);
  }

  // 바라보는 곳의 별이 1시간 동안 움직이는 각도와 방향을 실제로 계산한다
  function drift(st, f, all) {
    const north = st.lat >= 0, spin = `${north ? '북극성' : '천구의 남극'}을 중심으로 1시간에 15° ${north ? '시계 반대' : '시계'} 방향으로 돕니다`;
    const a = altaz(f), dAz = Math.abs((a.az - (north ? 0 : 180) + 540) % 360 - 180);
    if (all || (dAz < 23 && Math.abs(st.lat) > 10)) return spin;
    const M1 = A.Rotation_EQJ_HOR(A.MakeTime(new Date(st.date.getTime() + 36e5)), new A.Observer(st.lat, st.lon, 0)).rot, g = rot(M1, unrot(st.M, f)), b = altaz(g);
    const d = Math.round(Math.acos(Math.min(1, dot(f, g))) / D), x = ((b.az - a.az + 540) % 360 - 180) * Math.cos(a.alt * D), y = b.alt - a.alt, h = Math.abs(x) > d * .3 ? (x > 0 ? '오른쪽' : '왼쪽') : '', v = Math.abs(y) > d * .3 ? (y > 0 ? '위' : '아래') : '';
    return `1시간에 약 ${d}° ${h && v ? h + ' ' + v : h || v}로 움직입니다`.replace('쪽로', '쪽으로');
  }
  const HAND = [[1, '새끼손가락 1°'], [5, '세 손가락 5°'], [10, '주먹 10°'], [25, '한 뼘 약 25°']];
  // 지도와 같은 축척의 손 어림자. 오른쪽 끝을 맞춘다
  function handScale(pen, deg, right, y) {
    let x = right;
    for (const [d, t] of HAND.filter(h => h[0] * deg <= 43).reverse()) { const w = pen.measure(t, 2.7), l = d * deg, W = Math.max(w, l); x -= W; pen.text(t, x, y, { size: 2.7 }); pen.line([[x, y + 1.5], [x + l, y + 1.5]], { c: 1, w: .5 }); for (const e of [x, x + l]) pen.line([[e, y + .8], [e, y + 2.2]], { c: 1, w: .25 }); x -= 3; }
  }
  // 밤 전체를 한 장에 담은 시간표
  function timetable(pen, sts, o, step, page, pages) {
    const st = sts[0], sees = sts.map(s => seeing(s, o)), hm = s => local(s.date, o.tz).hm;
    header(pen, st, o, '관측 시간표', '어느 시각에 어느 쪽을 볼지', sts.length > 1 ? `${hm(st)}~${hm(sts[sts.length - 1])}` : hm(st));
    pen.text('방향별로 보이는 별자리', 10, 36, { size: 4.4, bold: 1 });
    const D = [['북쪽', 0, '0°'], ['동쪽', 90, '90°'], ['남쪽', 180, '180°'], ['서쪽', 270, '270°']], cw = 43, x0 = 28;
    D.forEach(([n, , d], i) => { pen.text(n, x0 + i * cw, 43, { size: 3.8, bold: 1 }); pen.text(d, x0 + i * cw + 9.5, 43, { size: 2.6, c: .7 }); });
    pen.line([[10, 44.8], [200, 44.8]], { c: 1, w: .4 });
    const rh = Math.min(15, 104 / sts.length); let y = 44.8;
    sts.forEach((s, i) => {
      pen.text(hm(s), 10, y + 5, { size: 4, bold: 1 }); if (rh > 9.4) pen.text(offText(i * step), 10, y + 8.8, { size: 2.8, c: .75 }); if (rh > 12.5 && o.grades?.[i]) pen.text(o.grades[i], 10, y + 12.4, { size: 2.8 });
      D.forEach(([, az], j) => {
        const c = consIn(s, az, rh > 12 ? 6 : 4, o).map(short), lines = [''];
        for (const n of c) { const t = lines[lines.length - 1], w = t ? t + ', ' + n : n; if (pen.measure(w, 3) > cw - 3) lines.push(n); else lines[lines.length - 1] = w; }
        lines.slice(0, Math.max(2, Math.floor((rh - 1.4) / 3.9))).forEach((t, k) => pen.text(t || '없음', x0 + j * cw, y + 4.7 + k * 3.9, { size: 3 }));
      });
      y += rh; pen.line([[10, y], [200, y]], { c: .3, w: .12 });
    });
    y += 10; pen.text('천체별 위치', 10, y, { size: 4.4, bold: 1 });
    pen.text('윗줄은 방위각(정북 0°, 시계 방향). 고도 10° 아래는 비웁니다.', 200, y, { size: 2.7, c: .75, align: 'right' });
    const idx = spread(sts.length, 7), tx = i => 72 + i * 130 / idx.length; y += 6.5;
    pen.text('천체', 10, y, { size: 2.7, c: .7 }); pen.text('별자리', 48, y, { size: 2.7, c: .7 });
    idx.forEach((k, i) => pen.text(hm(sts[k]), tx(i), y, { size: 3.3, bold: 1 })); y += 1.8;
    pen.line([[10, y], [200, y]], { c: 1, w: .4 });
    const all = [{ n: '달', con: st.moon.con, sym: 'moon', m: -99, at: s => s.moon.v }, ...st.planets.map((p, i) => ({ n: p.n, con: p.con, sym: 'planet', m: p.m - 40, at: s => s.planets[i].v })),
      ...(o.dso === 'none' ? [] : data.dso.filter(d => (o.dso === 'ngc' || d.messier) && (o.lim !== 'auto' || sts.some((s, i) => { const v = rot(s.M, d.v); return v[2] > .3 && sees[i].need(d.m, d.t, d.core, v); }))).map(d => ({ n: d.id + (d.n ? ' ' + d.n : ''), con: d.con, sym: d.t, m: d.m, at: s => rot(s.M, d.v) })))]
      .map(d => ({ ...d, pos: idx.map(k => altaz(d.at(sts[k]))) })).filter(d => Math.max(...d.pos.map(p => p.alt)) > (d.m < -30 ? 10 : 25)).sort((a, b) => a.m - b.m);
    const n = Math.floor((284 - y) / 7.6);
    for (const d of all.slice(0, n)) {
      mark(pen, d.sym, 11.6, y + 3.7, 1.2, st.moon.f); pen.text(fit(pen, d.n, 3, 32.5), 14.5, y + 4.8, { size: 3, bold: 1 }); pen.text(short(d.con), 48, y + 4.8, { size: 2.7 });
      d.pos.forEach((p, i) => { if (p.alt < 10) return pen.text('–', tx(i), y + 4.8, { size: 3, c: .5 }); pen.text(fromN(p.az), tx(i), y + 3.4, { size: 2.9, bold: 1 }); pen.text(p.alt < skyline(o, p.az) ? '가림' : '고도 ' + sgn(p.alt), tx(i), y + 6.6, { size: 2.8 }); });
      y += 7.6; pen.line([[10, y], [200, y]], { c: .3, w: .1 });
    }
    footer(pen, magNote(st) + '  팔을 뻗으면 새끼손가락 1°, 주먹 10°, 한 뼘 약 25°입니다.', page, pages);
  }

  // 지도 한 칸을 그리고, 그 안에 있는 천체 목록과 별 위치를 돌려준다
  function map(pen, st, P, o, see) {
    const { all, cx, cy, R, box } = P, starR = m => Math.max(.13, (all ? .15 : .18) * Math.pow(1.35, 6 - m));
    const show = o.show || null, on = k => !show || show[k]; // 화면 지도는 항목별로 켜고 끈다. 인쇄에는 모두 나온다
    // 화면에서는 장애물 뒤도 지우지 않고 흐린 점선으로 남긴다. 인쇄에서는 뺀다
    const soft = !!(show && o.mask), gone = v => soft ? v[2] <= 0 : blocked(o, v), behind = v => soft && v[2] > 0 && blocked(o, v);
    const veil = s => ({ ...s, c: s.c * .75, dash: [.7, .8] });
    // 하늘의 선 하나를 그린다. 장애물 윗선에서 실선과 점선으로 나눈다
    const curve = (vs, s, lim = -.4) => {
      let run = [], b = false; const end = () => { if (run.length > 1) pen.line(run, b ? veil(s) : s); };
      for (const v of vs) { if (dot(P.f, v) > lim && v[2] > -.12) { const q = P.p(v), n = behind(v); run.push(q); if (run.length > 1 && n !== b) { end(); run = [q]; } b = n; } else { end(); run = []; } } end();
    };
    // 지도
    pen.clip(all ? { c: [cx, cy, R] } : { r: box });
    pen.rect(cx - 400, cy - 400, 800, 800, { fill: 0 });
    if (show && show.mw) for (const ring of data.mw[0]) curve([...ring, ring[0]].map(v => rot(st.M, v)), { c: .32, w: .18 }, -.2); // 은하수는 윤곽선만
    if (o.mw && !show) {
      const pole = [1, -1].map(s => rot(st.M, vec(192.8595, 27.1283).map(q => q * s))).sort((a, b) => dot(P.f, b) - dot(P.f, a))[0], g = P.p(pole);
      data.mw.forEach((rings, i) => {
        const R2 = rings.map(r => r.map(v => P.p(rot(st.M, v))));
        let odd = false;
        for (const r of R2) for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > g[1]) !== (r[b][1] > g[1]) && g[0] < (r[b][0] - r[a][0]) * (g[1] - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]) odd = !odd;
        if (odd) R2.push([[-9e5, -9e5], [9e5, -9e5], [9e5, 9e5], [-9e5, 9e5]]); // 은하 극은 은하수 밖이어야 한다
        pen.poly(R2, { fill: i ? .15 : .08 });
      });
    }
    const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    if (o.grid) {
      const g = { c: .32, w: .1 };
      if (on('alt')) for (const h of [15, 30, 45, 60, 75]) curve(range(0, 360, 240).map(a => hvec(a, h)), g);
      if (on('az')) for (let a = 0; a < 360; a += all ? 45 : 15) curve(range(0, a % 45 ? 75 : 90, 30).map(h => hvec(a, h)), g);
    }
    if (o.wedge != null) for (const d of [-WEDGE, WEDGE]) pen.line(range(0, 90, 45).map(h => P.p(hvec(o.wedge + d, h))).filter(q => isFinite(q[0])), { c: .85, w: .3, dash: [1.6, 1] });
    if (o.ecl) {
      const e = 23.4393 * D;
      curve(range(0, 360, 180).map(l => rot(st.M, [Math.cos(l * D), Math.sin(l * D) * Math.cos(e), Math.sin(l * D) * Math.sin(e)])), { c: .75, w: .2, dash: [1.8, 1.1] });
      curve(range(0, 360, 180).map(l => rot(st.M, vec(l, 0))), { c: .6, w: .16, dash: [.35, .9] });
    }
    const segs = []; // 눌린 별자리를 찾을 때 쓴다
    if (o.lines) for (const l of data.lines) {
      const v = l.p.map(q => rot(st.M, q));
      for (let i = 1; i < v.length; i++) if (v[i][2] > -.05 || v[i - 1][2] > -.05) if (dot(P.f, v[i]) > -.5 && dot(P.f, v[i - 1]) > -.5) { const a = P.p(v[i - 1]), b = P.p(v[i]); segs.push([l.id, a, b]); if (on('line')) { const ls = { c: .55, w: .22 }; if (soft) curve(range(0, 1, 24).map(t => unit(v[i].map((q, j) => v[i - 1][j] * (1 - t) + q * t))), ls, -.5); else pen.line([a, b], ls); } }
    }

    // 라벨 자리 관리
    const names = [], taken = [], hit = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const fa = altaz(P.f), hor = !all && fa.alt < 62 && fa.alt - P.fov * .75 < (o.mask && !soft ? Math.max(...o.mask) : 0), straight = P.fx === 1 && P.fy === 1;
    const horizon = hor ? range(fa.az - 78, fa.az + 78, 312).map(a => P.p(hvec(a, soft ? 0 : skyline(o, a)))) : null;
    const groundY = x => { for (let i = 1; i < horizon.length; i++) if (horizon[i][0] >= x) { const [a, b] = [horizon[i - 1], horizon[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return horizon[horizon.length - 1][1]; };
    const okBox = b => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => P.inside(x, y, .8) && (!hor || !straight || y < groundY(x) - .6));
    const label = (s, x, y, gap, t) => {
      const w = pen.measure(s, t.size, t.bold), h = t.size * .74;
      const spots = t.center ? [0, 5, -5, 10, -10].flatMap(dy => [0, 9, -9, 18, -18].map(dx => [x - w / 2 + dx, y + h / 2 + dy]))
        : [[x + gap, y + h / 2], [x - gap - w, y + h / 2], [x - w / 2, y - gap], [x - w / 2, y + gap + h], [x + gap * .8, y - gap * .6], [x + gap * .8, y + gap * .6 + h], [x - gap * .8 - w, y - gap * .6], [x - gap * .8 - w, y + gap * .6 + h]];
      for (const [a, b] of spots) { const q = [a - .3, b - h - .3, a + w + .3, b + .5]; if (okBox(q) && !hit(q)) { taken.push(q); texts.push([s, a, b, t]); return true; } }
      return false;
    }, texts = [];

    // 별: 맨눈 한계(naked)보다 어두운 별은 도구로만 보이는 별로 구분한다
    const seen = [], wide = P.fov > 55, auto = o.lim === 'auto', tool = wide ? 0 : gain(o.mm || (P.fov > 9 ? o.finderMm : Math.max(o.scopeMm, o.finderMm)));
    const dens = o.cut ? o.cut : P.fov > 55 ? 6.5 : P.fov > 35 ? 7.2 : P.fov > 22 ? 8 : P.fov > 13 ? 8.8 : 10, top = wide ? 6.5 : Math.min(8, dens);
    const size = (mg, hi) => all || wide ? starR(mg) : Math.max(o.mm ? .26 : 0, Math.min(3, .16 * Math.pow(1.36, Math.max(6.5, hi) - mg) * (P.fov < 25 ? .85 : 1)));
    const cosR = Math.cos(Math.min(179, P.fov * (all ? .52 : 1.05)) * D);
    const put = (v, mg, s) => {
      if (v[2] < 0 || dot(P.f, v) < cosR || gone(v)) return;
      const [x, y] = P.p(v); if (!P.inside(x, y, -2)) return;
      const nk = auto ? see.lim(v) : wide ? o.lim : 6.5, cap = o.cut || Math.min(dens, auto ? nk + tool : wide ? o.lim : 12);
      if (mg > cap) { if (mg > 4.6 || !s || !on('hid') || o.cut) return; seen.push([x, y, .42, s, 2, behind(v)]); return; }
      if (show && !(mg > nk ? show.hid || !o.even : show.star)) return;
      seen.push([x, y, size(mg, top), s, mg > nk ? 1 : 0, behind(v)]);
    };
    for (const s of data.stars) { if (s.m > dens) break; put(rot(st.M, s.v), s.m, s); }
    if (!wide && data.deep) {
      const c = unrot(st.M, P.f), d = data.deep, hi = (o.cut || Math.min(dens, auto ? see.zenith + tool + .1 : 12)) * 20;
      for (let i = 0; i < d.n && d.m[i] <= hi; i++) { const a = d.v[i * 3], q = d.v[i * 3 + 1], z = d.v[i * 3 + 2]; if (a * c[0] + q * c[1] + z * c[2] > cosR) put(rot(st.M, [a, q, z]), d.m[i] / 20, null); }
    }
    if (o.even) { // 크기는 모두 같게 하고, 화면에서 가장 밝은 셋만 조금 크게
      const top3 = seen.filter(q => q[4] === 0 && !q[5] && q[3] && P.inside(q[0], q[1], 1) && (!hor || !straight || q[1] < groundY(q[0]))).sort((a, b) => a[3].m - b[3].m).slice(0, 3);
      for (const q of seen) q[2] = top3.includes(q) ? .78 : q[4] ? .24 : .42;
    }
    for (let i = seen.length; i--;) {
      const [x, y, r, s, k, b] = seen[i];
      if (b) { if (k) pen.circle(x, y, r, { fill: .28 }); else { pen.circle(x, y, Math.max(.55, r), { fill: 0, stroke: .6, w: .16, dash: [.3, .28] }); if (s && s.m < 3.6) taken.push([x - r, y - r, x + r, y + r]); } continue; }
      if (o.even && k) { pen.circle(x, y, r, { fill: .5 }); continue; }
      if (k === 2) { pen.circle(x, y, r, { fill: 0, stroke: .75, w: .15 }); continue; }
      if (s && s.m < 4.6) pen.circle(x, y, r + .22, { fill: 0 });
      pen.circle(x, y, r, { fill: k ? .62 : 1 }); if (s && s.m < 3.6) taken.push([x - r, y - r, x + r, y + r]);
    }

    // 태양계 천체
    const list = [], add = (n, con, m, v, sym, tool, x, y) => list.push({ n, con, m, ...altaz(v), sym, tool, v, x, y });
    const solar = [], ghost = (x, y, r) => pen.circle(x, y, r, { fill: 0, stroke: .6, w: .25, dash: [.5, .45] });
    if (on('moon') && !gone(st.moon.v) && dot(P.f, st.moon.v) > -.3) {
      const [x, y] = P.p(st.moon.v);
      if (P.inside(x, y, 1)) {
        const n = [0, 1, 2].map(i => st.moon.v[i] + .02 * (st.sun[i] - st.moon.v[i] * dot(st.sun, st.moon.v))), l = Math.hypot(...n), q = P.p(n.map(c => c / l));
        const ang = Math.atan2(q[1] - y, q[0] - x);
        const b = behind(st.moon.v); solar.push([x, y, 2.6, '달', () => b ? ghost(x, y, 2.6) : moonMark(pen, x, y, 2.6, st.moon.f, ang), b]);
        add('달 (밝은 면 ' + Math.round(st.moon.f * 100) + '%)', st.moon.con, st.moon.m, st.moon.v, 'moon', '맨눈', x, y);
      }
    }
    if (on('planet')) for (const p of st.planets) {
      if (gone(p.v) || dot(P.f, p.v) < -.3) continue; const [x, y] = P.p(p.v); if (!P.inside(x, y, 1)) continue;
      const r = p.m > 5 ? 1 : 1.45; const b = behind(p.v); solar.push([x, y, r, p.n, () => b ? ghost(x, y, r) : planetMark(pen, x, y, r), b]);
      add(p.n, p.con, p.m, p.v, 'planet', see.need(p.m, '', 0, p.v), x, y);
    }
    for (const s of solar) { taken.push([s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]); }
    for (const s of solar) label(s[3], s[0], s[1], s[2] + .9, { size: 3.3, bold: 1, c: s[5] ? .5 : 1 });

    // 계절 길잡이 도형
    if (show?.ast) for (const g of data.guides) {
      const vs = g.path.slice(1).flatMap((q, i) => range(0, 1, 40).map(t => rot(st.M, unit(q.v.map((c, j) => g.path[i].v[j] * (1 - t) + c * t))))); curve(vs, { c: .85, w: .3, dash: [2.4, .9] });
      const c = vs.filter(v => dot(P.f, v) > 0 && !gone(v)).map(P.p).filter(([x, y]) => P.inside(x, y, 1)); if (c.length > 12) label(g.n, c.reduce((t, q) => t + q[0], 0) / c.length, c.reduce((t, q) => t + q[1], 0) / c.length, 0, { size: 2.6, bold: 1, center: 1 });
    }

    // 성운·성단·은하
    const marks = [];
    if (o.dso !== 'none' && (on('dso') || on('mes'))) for (const d of data.dso) {
      if (show && !(d.messier ? show.mes : show.dso)) continue;
      if (!d.messier && o.dso !== 'ngc') continue;
      const v = rot(st.M, d.v); if (v[2] < .035 || dot(P.f, v) < -.3 || gone(v)) continue;
      const need = see.need(d.m, d.t, d.core, v); if (auto && !need) continue;
      const [x, y] = P.p(v); if (!P.inside(x, y, 1.5)) continue;
      const r = all ? .85 : Math.min(wide ? 3.2 : 40, Math.max(1.15, d.dim / 120 * P.deg));
      marks.push([x, y, r, d, behind(v)]); add(d.id + (d.n ? ' ' + d.n : ''), d.con, d.m, v, d.t, need, x, y);
    }
    marks.sort((a, b) => a[3].m - b[3].m);
    for (const [x, y, r, d, b] of marks) { if (b) ghost(x, y, Math.min(r, 4)); else if (r > 4) pen.circle(x, y, r, { stroke: .6, w: .25, dash: [.5, .7] }); else symbol(pen, d.t, x, y, r); const q = r > 4 ? .5 : r; taken.push([x - q, y - q, x + q, y + q]); }
    for (const s of solar) s[4]();

    const lead = new Set(show?.ast ? data.guides.flatMap(g => g.stars) : []);
    if (o.snames && (on('sname') || lead.size)) for (const [x, y, r, s, k] of seen) if (s?.n && k !== 2 && (lead.has(s) || (on('sname') && s.m < (all ? 1.7 : show && wide ? 2.2 : 3.6)))) label(s.n, x, y, r + .7, { size: all ? 2.5 : 2.8 });
    if (show && show.con) { // 작은 이름을 빈 곳에 두고 별자리와 점선으로 잇는다
      const own = {}; for (const [id, p, q] of segs) if ([p, q].some(([x, y]) => P.inside(x, y, 1) && (!hor || !straight || y < groundY(x)))) (own[id] ??= []).push([p, q]);
      const near = (x, y, [p, q]) => { const dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))), X = p[0] + t * dx, Y = p[1] + t * dy; return [Math.hypot(X - x, Y - y), X, Y]; };
      const size = 2.1, h = size * .74;
      for (const id in own) {
        const n = data.ids[id], w = pen.measure(n, size, 0), pts = own[id].flat().filter(q => P.inside(q[0], q[1], 1)); if (!pts.length) continue;
        const X = pts.reduce((t, q) => t + q[0], 0) / pts.length, Y = pts.reduce((t, q) => t + q[1], 0) / pts.length; let best = null;
        for (let R = 0; R <= 22; R += 2) for (let k = 0; k < (R ? 16 : 1); k++) {
          const x = X + R * Math.cos(k * 22.5 * D), y = Y + R * Math.sin(k * 22.5 * D), b = [x - w / 2 - .4, y - h / 2 - .4, x + w / 2 + .4, y + h / 2 + .5]; if (!okBox(b) || hit(b)) continue;
          const cross = segs.some(g => [0, .25, .5, .75, 1].some(t => near(b[0] + (b[2] - b[0]) * t, y, g)[0] < h / 2 + .5)); if (cross) continue;
          const e = own[id].flatMap(g => [0, .5, 1].map(t => [b[0] + (b[2] - b[0]) * t, y]).map(([u, v]) => [...near(u, v, g), u, v])).sort((p, q) => p[0] - q[0])[0], cost = R * .4 + Math.abs(e[0] - 3); if (!best || cost < best.cost) best = { cost, x, y, b, e };
        }
        if (!best) continue; const { x, y, b, e } = best; taken.push(b); texts.push([n, x - w / 2, y + h / 2, { size, c: behind(P.inv(x, y)) ? .45 : .72 }]); names.push({ id, n, box: b });
        const dx = e[1] - x, dy = e[2] - y, t = Math.min(1, 1 / Math.max(Math.abs(dx) / (w / 2 + .5), Math.abs(dy) / (h / 2 + .5), 1e-6)); if (t < .9) pen.line([[x + dx * t, y + dy * t], [e[1], e[2]]], { c: .5, w: .16, dash: [.4, .5] });
      }
    }
    if (o.cnames && !show) for (const c of data.cons) {
      const v = rot(st.M, c.v); if (v[2] < .03 || dot(P.f, v) < -.2 || gone(v)) continue;
      const [x, y] = P.p(v); if (P.inside(x, y) && label(c.n, x, y, 0, { size: all ? 2.7 : 3.5, bold: 1, c: .6, center: 1 })) names.push({ id: c.id, n: c.n, box: taken[taken.length - 1] });
    }
    for (const [x, y, r, d] of marks) if (!all || d.m < 6.6) label(d.id.replace('NGC ', '') + (show && !wide && d.n ? ' ' + d.n : ''), x, y, (r > 4 ? Math.min(r * .75, 9) : r) + .55, { size: all ? 2 : 2.4 });
    if (o.bayer && !all) for (const [x, y, r, s, k] of seen) if (s?.b && k !== 2 && s.m < (wide ? 4.6 : 6.5)) label(s.b, x, y, r + .4, { size: 2.5, c: .8 });
    if (o.grid && !all && on('alt')) for (const h of [15, 30, 45, 60, 75]) label(h + '°', ...P.p(hvec(fa.az, h)), 0, { size: 2.3, c: .6, center: 1 });
    // 파인더와 접안렌즈 시야
    for (const c of P.rings || []) {
      const q = P.p(c.v);
      for (const d of o.finder === 'telrad' ? [4, 2, .5] : [+o.finder]) pen.circle(q[0], q[1], d / 2 * P.deg, { stroke: 1, w: .32 });
      if (o.eye * P.deg > 1.2) { pen.circle(q[0], q[1], o.eye / 2 * P.deg, { stroke: 1, w: .32, dash: [.9, .6] }); }
    }
    for (const [s, x, y, t] of texts) pen.text(s, x, y, { ...t, halo: 1 });
    const z = on('zen') && dot(P.f, [0, 0, 1]) > -.3 ? P.p([0, 0, 1]) : [-99, -99]; pen.line([[z[0] - 1.6, z[1]], [z[0] + 1.6, z[1]]], { c: 1, w: .2 }); pen.line([[z[0], z[1] - 1.6], [z[0], z[1] + 1.6]], { c: 1, w: .2 });
    if (!all) { if (!hit([z[0] + 2, z[1] - 1.2, z[0] + 8, z[1] + 1.4])) pen.text('천정', z[0] + 2.2, z[1] + 1, { size: 2.6, halo: 1 }); }

    // 지평선과 방위
    if (all && o.mask) pen.poly([range(0, 360, 360).map(a => P.p(hvec(a, 0))), range(0, 360, 360).map(a => P.p(hvec(a, skyline(o, a))))], { fill: pen.dark ? .2 : .86 });
    if (hor) {
      pen.poly([[...horizon, [cx + P.fx * 900, cy + P.fy * 1500], [cx - P.fx * 900, cy + P.fy * 1500]]], { fill: pen.dark ? .2 : .86 });
      const gc = pen.dark ? 1 : 0; pen.line(horizon, { c: 1, w: .3 });
      const st15 = P.fov < 30 ? 5 : 15, a0 = Math.round(fa.az / st15) * st15;
      for (let a = a0 - st15 * 5; a <= a0 + st15 * 5; a += st15) {
        const az = (a + 360) % 360, [x, y] = P.p(hvec(a, 0)); if (x < box[0] - 2 || x > box[2] + 2) continue;
        const main = az % 45 === 0, n = main ? compass(az) : az + '°';
        const w = pen.measure(n, main ? 4.2 : 2.6, main) / 2 + 1, X = Math.max(box[0] + w, Math.min(box[2] - w, x));
        pen.line([[x, y], [x, y + 1.2 * P.fy]], { c: gc, w: .3 });
        pen.text(n, X, P.fy > 0 ? y + (main ? 5.4 : 4.2) : y - 1.8, { size: main ? 4.2 : 2.6, bold: main, align: 'center', c: gc });
      }
    }
    if (soft) {
      let run = []; const end = () => { if (run.length > 1) pen.line(run, { c: 1, w: .75 }); run = []; }, H = range(0, 360, 720).map(a => [a, skyline(o, a)]);
      H.forEach(([a, h], i) => { const v = hvec(a, h); if (dot(P.f, v) > -.4 && (h > 0 || H[i - 1]?.[1] > 0 || H[i + 1]?.[1] > 0)) run.push(P.p(v)); else end(); }); end();
    }
    pen.unclip();
    if (all) {
      pen.circle(cx, cy, R, { stroke: 1, w: .6 });
      for (let a = 0; a < 360; a += 45) { const v = P.p(hvec(a, 0)), dx = (v[0] - cx) / R, dy = (v[1] - cy) / R, main = a % 90 === 0; pen.text(compass(a), cx + dx * (R + 4.2), cy + dy * (R + 4) + 1.6, { size: main ? 5 : 3.4, bold: main, align: 'center' }); }
    } else pen.poly([[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]], { stroke: 1, w: .4 });

    const reach = see.lim(P.f) + tool; // 오늘 이 도구로 볼 수 있는 한계와 실제로 그린 한계
    return { list, seen, wide, names, segs, P, M: st.M, reach, cap: o.cut || Math.min(dens, auto ? reach : wide ? o.lim : 12) };
  }

  function sheet(pen, sts, at, view, o, step, page, pages) {
    if (view[0] === 'T') return timetable(pen, sts, o, step, page, pages);
    const fig = view[0][0] === '*' ? data.figs[view[0].slice(1)] : null;
    if (fig) at = sts.reduce((b, s, i) => rot(s.M, fig.c)[2] > rot(sts[b].M, fig.c)[2] + .002 ? i : b, 0); // 가장 높이 뜨는 시각
    const st = sts[at], L = local(st.date, o.tz), see = seeing(st, o), offMin = at * step, starR = m => Math.max(.13, .18 * Math.pow(1.35, 6 - m));
    let geo, all = false;
    if (fig) {
      const f = rot(st.M, fig.c), a = altaz(f);
      const inFig = data.dso.filter(d => d.con === view[1] && (o.dso === 'ngc' || d.messier) && see.need(d.m, d.t, d.core, rot(st.M, d.v))).sort((a, b) => a.m - b.m);
      geo = { f, u: zenithUp(f), cx: 105, cy: 117, s: fovScale(178, fig.fov), box: PAPER, fov: fig.fov, flip: o.flip, rings: [{ v: inFig[0] ? rot(st.M, inFig[0].v) : f }] };
      header(pen, st, o, view[1] + ' 확대', a.alt > 0 ? `${fromN(a.az)}, 고도 ${sgn(a.alt)}` : '이 밤에는 뜨지 않음', L.hm, offText(offMin));
    } else {
      geo = paperGeo(view); all = !!geo.R;
      header(pen, st, o, all ? '하늘 전체' : view[0] === 'A' ? `방위각 ${view[2]}° 하늘` : view[1] + '쪽 하늘', all ? '머리 위를 올려다본 모양' : turn(view[2]), L.hm, offText(offMin));
    }
    const hits = map(pen, st, projector(geo), o, see), { list, wide } = hits, flipText = { h: '좌우 반전', v: '상하 반전', hv: '상하좌우 반전' }[o.flip];

    // 범례
    const ly = 211.4; let x = 10;
    if (wide) { pen.text('등급', x, ly + 1, { size: 2.7 }); x += 7.5; }
    if (wide || all) for (let m = 0; m <= (o.lim === 'auto' ? Math.min(6, Math.max(2, Math.floor(see.zenith))) : Math.floor(o.lim)); m++) { const r = starR(m); x += r + .4; pen.circle(x, ly, r, { fill: 1 }); pen.text(String(m), x + r + .6, ly + 1, { size: 2.7 }); x += r + 3.6; }
    if (!wide) { pen.circle(x + .8, ly, .8, { fill: 1 }); pen.text('맨눈', x + 2.2, ly + 1, { size: 2.7 }); x += 9; pen.circle(x + .8, ly, .8, { fill: .62 }); pen.text('파인더', x + 2.2, ly + 1, { size: 2.7 }); x += 12; }
    if (o.lim === 'auto') { pen.circle(x + .6, ly, .55, { fill: 0, stroke: .75, w: .15 }); pen.text('안 보임', x + 1.8, ly + 1, { size: 2.7 }); x += 11; }
    x += 1;
    if (o.dso !== 'none') for (const t of ['oc', 'gc', 'gx', 'nb', 'pn']) { symbol(pen, t, x + 1.2, ly, 1.15); pen.text(KIND[t], x + 3.5, ly + 1, { size: 2.7 }); x += pen.measure(KIND[t], 2.7) + 5; }
    planetMark(pen, x + 1.2, ly, 1.2); pen.text('행성', x + 3.5, ly + 1, { size: 2.7 }); x += 11.5;
    if (o.ecl && x < 172) { pen.line([[x, ly], [x + 5, ly]], { c: .75, w: .2, dash: [1.8, 1.1] }); pen.text('황도', x + 5.6, ly + 1, { size: 2.7 }); x += 12.5; pen.line([[x, ly], [x + 5, ly]], { c: .6, w: .22, dash: [.35, .9] }); pen.text('적도', x + 5.6, ly + 1, { size: 2.7 }); }

    // 관측 목록
    const ph = st.moon.phase, age = ph < 7 || ph > 353 ? '삭' : ph < 83 ? '초승달' : ph < 97 ? '상현' : ph < 173 ? '차는 달' : ph < 187 ? '보름' : ph < 263 ? '기우는 달' : ph < 277 ? '하현' : '그믐달';
    const ma = altaz(st.moon.v).alt;
    // 시간표: 같은 방향이 시간에 따라 어떻게 바뀌는지
    pen.text(fig ? `시간표: ${view[1]}의 위치` : all ? '시간표: 방향별 별자리' : `시간표: ${view[1]}${view[0] === 'A' ? '에' : '쪽에'} 보이는 별자리`, 10, 220.5, { size: 4, bold: 1 });
    pen.text(`${o.lim === 'auto' ? `맨눈 한계 약 ${see.zenith.toFixed(1)}등급${o.fit ? ' (직접 맞춤)' : ` (보틀 ${o.bortle})`}  ·  ` : ''}해 ${sgn(st.sunAlt)} ${skyState(st.sunAlt)}  ·  달 ${age} ${ma > 0 ? '고도 ' + sgn(ma) : '지평선 아래'}`, 200, 220.5, { size: 2.8, align: 'right' });
    const max = 6, from = Math.max(0, Math.min(at - 2, sts.length - max)), part = sts.slice(from, from + max), cw = 190 / Math.max(4, part.length);
    part.forEach((s, i) => {
      const x = 10 + i * cw, on = from + i === at;
      if (on) pen.rect(x, 223, cw, 6, { fill: 1 }); else pen.line([[x, 229], [x + cw, 229]], { c: 1, w: .3 });
      pen.text(local(s.date, o.tz).hm, x + 1.5, 227.4, { size: 3.9, bold: 1, c: on ? 0 : 1 });
      pen.text(offText((from + i) * step), x + cw - 1.5, 227.3, { size: 2.9, align: 'right', c: on ? 0 : .8 });
      const rows = fig ? (a => a.alt < 0 ? ['지평선 아래'] : [fromN(a.az), '고도 ' + sgn(a.alt), compass(a.az) + '쪽 하늘'])(altaz(rot(s.M, fig.c))) : all ? [['북', 0], ['동', 90], ['남', 180], ['서', 270]].map(([n, a]) => { let c = consIn(s, a, 3, o).map(short), t; do t = n + '  ' + (c.join(', ') || '없음'); while (pen.measure(t, 2.9, on) > cw - 3 && c.pop()); return t; }) : consIn(s, view[2], 4, o);
      (rows.length ? rows : ['없음']).forEach((t, k) => pen.text(t, x + 1.5, 233 + k * 4, { size: 2.9, bold: on }));
      if (i) pen.line([[x, 223], [x, 246]], { c: .4, w: .12 });
    });

    // 관측 목록
    pen.text(fig ? '이 지도 안의 천체' : all ? '이 시각에 보기 좋은 천체' : '이 방향에서 보기 좋은 천체', 10, 253, { size: 4, bold: 1 });
    const N = 5, best = list.filter(d => d.alt >= 10 && (o.lim !== 'auto' || d.tool) && d.m < 10.5).sort((a, b) => ((b.sym === 'moon' || b.sym === 'planet') - (a.sym === 'moon' || a.sym === 'planet')) || a.m - b.m).slice(0, N * 2);
    const cols = [0, 41, 66.5, 83, 92.5], heads = ['천체', '별자리', '보는 도구', '방위각', '고도'];
    [10, 107.5].forEach((x0, c) => {
      heads.forEach((h, i) => pen.text(h, x0 + cols[i], 257.4, { size: 2.5, c: .65, align: i > 1 ? 'right' : 'left' }));
      pen.line([[x0, 258.5], [x0 + 92.5, 258.5]], { c: 1, w: .3 });
      best.slice(c * N, c * N + N).forEach((d, i) => {
        const y = 262.4 + i * 4.5;
        mark(pen, d.sym, x0 + 1.4, y - 1, 1.1, st.moon.f);
        [fit(pen, d.n, 3, 35.5), short(d.con), d.tool || '어려움', fromN(d.az), sgn(d.alt)].forEach((t, j) => pen.text(t, x0 + (j ? cols[j] : 4), y, { size: j === 1 ? 2.7 : 3, bold: !j || j === 3, align: j > 1 ? 'right' : 'left' }));
        pen.line([[x0, y + 1.3], [x0 + 92.5, y + 1.3]], { c: .25, w: .1 });
      });
    });
    if (!best.length) pen.text('고도 10° 위에 표시할 천체가 없습니다.', 10, 263, { size: 3 });
    pen.text((fig ? '이 별자리는 ' : all ? '하늘 전체가 ' : '이쪽 별은 ') + drift(st, fig ? geo.f : all ? [0, 0, 1] : hvec(view[2], 40), all), 10, 285.4, { size: 3.1, bold: 1 });
    handScale(pen, geo.s * D, 200, 284.9);
    footer(pen, fig ? `실선 원: ${o.finder === 'telrad' ? '텔라드 4°·2°·0.5°' : '파인더 ' + o.finder + '°'}, 점선 원: 접안렌즈 ${o.eye.toFixed(1)}°. 위쪽이 머리 꼭대기 방향입니다.${flipText ? ' ' + flipText + ' 그림입니다.' : ''}` : all ? '머리 위로 들고 용지의 북을 실제 북쪽에 맞춥니다. 올려다본 모양이라 동서가 지도와 반대입니다.' : magNote(st) + '  손 어림은 팔을 뻗었을 때 기준이며 사람마다 다릅니다.', page, pages);
    return hits;
  }

  // 화면용 펜
  const tone = (d, dark) => Math.round(255 * (dark ? Math.pow(d, .8) : 1 - d));
  function canvasPen(ctx, k, theme = 'white') {
    const dark = theme !== 'white', col = d => theme === 'red' ? `rgb(${Math.round(12 + 233 * Math.pow(d, .75))},${Math.round(4 + 46 * d)},${Math.round(3 + 32 * d)})` : `rgb(${[0, 0, 0].fill(tone(d, dark)).join()})`;
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    const font = (s, b) => { ctx.font = `${b ? 700 : 400} ${s * 10}px Sheet, sans-serif`; };
    const end = s => { if (s.fill !== undefined) { ctx.fillStyle = col(s.fill); ctx.fill('evenodd'); } if (s.stroke !== undefined) { ctx.strokeStyle = col(s.stroke); ctx.lineWidth = s.w; ctx.setLineDash(s.dash || []); ctx.stroke(); } };
    const path = (p, close) => { p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (close) ctx.closePath(); };
    return {
      dark,
      line(p, s) { ctx.beginPath(); path(p); end({ stroke: s.c, w: s.w, dash: s.dash }); },
      poly(rs, s) { ctx.beginPath(); rs.forEach(r => path(r, true)); end(s); },
      circle(x, y, r, s) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); end(s); },
      rect(x, y, w, h, s) { ctx.beginPath(); ctx.rect(x, y, w, h); end(s); },
      measure(t, size, b) { font(size, b); return ctx.measureText(t).width / 10; },
      text(t, x, y, s) {
        const w = this.measure(t, s.size, s.bold); ctx.save(); ctx.translate(x - (s.align === 'right' ? w : s.align === 'center' ? w / 2 : 0), y); ctx.scale(.1, .1); ctx.setLineDash([]);
        if (s.halo) { ctx.strokeStyle = col(0); ctx.lineWidth = 7; ctx.strokeText(t, 0, 0); }
        ctx.fillStyle = col(s.c ?? 1); ctx.fillText(t, 0, 0); ctx.restore();
      },
      clip(c) { ctx.save(); ctx.beginPath(); if (c.c) ctx.arc(...c.c, 0, 7); else ctx.rect(c.r[0], c.r[1], c.r[2] - c.r[0], c.r[3] - c.r[1]); ctx.clip(); },
      unclip() { ctx.restore(); }
    };
  }

  // PDF용 펜. 글자 폭은 화면과 같은 글꼴로 재서 배치를 일치시킨다.
  function pdfPen(doc, ruler, dark) {
    const g = d => tone(d, dark), f = n => Math.round(n * 1000) / 1000;
    const end = s => { if (s.fill !== undefined) doc.setFillColor(g(s.fill)); if (s.stroke !== undefined) { doc.setDrawColor(g(s.stroke)); doc.setLineWidth(s.w); doc.setLineDashPattern(s.dash || [], 0); } };
    const style = s => s.fill !== undefined && s.stroke !== undefined ? 'FD' : s.fill !== undefined ? 'F' : 'S';
    const path = (p, close) => { p.forEach(([x, y], i) => i ? doc.lineTo(f(x), f(y)) : doc.moveTo(f(x), f(y))); if (close) doc.close(); };
    return {
      dark,
      line(p, s) { end({ stroke: s.c, w: s.w, dash: s.dash }); path(p); doc.stroke(); },
      poly(rs, s) { end(s); rs.forEach(r => path(r, true)); const t = style(s); if (t === 'F') doc.fillEvenOdd(); else if (t === 'S') doc.stroke(); else doc.fillStrokeEvenOdd(); },
      circle(x, y, r, s) { end(s); doc.circle(x, y, r, style(s)); },
      rect(x, y, w, h, s) { end(s); doc.rect(x, y, w, h, style(s)); },
      measure: (t, z, b) => ruler.measure(t, z, b),
      text(t, x, y, s) {
        const w = ruler.measure(t, s.size, s.bold); x -= s.align === 'right' ? w : s.align === 'center' ? w / 2 : 0;
        doc.setFont('Sheet', s.bold ? 'bold' : 'normal'); doc.setFontSize(s.size * 72 / 25.4);
        if (s.halo) { doc.setDrawColor(g(0)); doc.setLineWidth(.7); doc.setLineDashPattern([], 0); doc.setLineJoin('round'); doc.text(t, x, y, { renderingMode: 'stroke' }); }
        doc.setTextColor(g(s.c ?? 1)); doc.text(t, x, y, { renderingMode: 'fill' });
      },
      clip(c) { doc.saveGraphicsState(); if (c.c) doc.circle(...c.c, null); else doc.rect(c.r[0], c.r[1], c.r[2] - c.r[0], c.r[3] - c.r[1], null); doc.clip(); doc.discardPath(); },
      unclip() { doc.restoreGraphicsState(); }
    };
  }
  return { SQM, calib, drift, tally, icon, skyline, blocked, declination, DIRS, load, loadDeep, seeing, map, projector, paperGeo, fovScale, zenithUp, hvec, unrot, fromN, sgn, mag, compass, KIND, consIn, short, gain, dot, moment, night, sheet, canvasPen, pdfPen, local, offText, altaz, rot, vec, get data() { return data; } };
})();
