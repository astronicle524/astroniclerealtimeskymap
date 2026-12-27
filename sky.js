/* 좌표 계산과 성도 그리기. 모든 치수는 A4 용지 기준 mm. */
const Sky = (() => {
  const A = Astronomy, D = Math.PI / 180;
  const DIRS = [['T', '시간표', null], ['Z', '전천', null], ['N', '북', 0], ['NE', '북동', 45], ['E', '동', 90], ['SE', '남동', 135], ['S', '남', 180], ['SW', '남서', 225], ['W', '서', 270], ['NW', '북서', 315]];
  const PLANETS = [['Mercury', '수성'], ['Venus', '금성'], ['Mars', '화성'], ['Jupiter', '목성'], ['Saturn', '토성'], ['Uranus', '천왕성'], ['Neptune', '해왕성']];
  const KIND = { oc: '산개성단', gc: '구상성단', gx: '은하', nb: '성운', pn: '행성상성운', as: '성군' };
  let data = null;

  const vec = (ra, dec) => [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // 지평 벡터: x=북, y=서, z=천정
  const hvec = (az, alt) => [Math.cos(alt * D) * Math.cos(az * D), -Math.cos(alt * D) * Math.sin(az * D), Math.sin(alt * D)];
  const altaz = v => ({ alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) / D, az: (Math.atan2(-v[1], v[0]) / D + 360) % 360 });
  const rot = (m, v) => [0, 1, 2].map(j => m[0][j] * v[0] + m[1][j] * v[1] + m[2][j] * v[2]);

  function load(stars, sky) {
    const con = {};
    for (const c of sky.cons) con[c[0]] = c[1] + '자리';
    data = {
      stars: stars.map(s => ({ v: vec(s[0], s[1]), m: s[2], b: /^[α-ω]/.test(s[3] || '') ? s[3][0] : '', n: s[4] || '' })),
      cons: sky.cons.map(c => ({ v: vec(c[3], c[4]), n: c[1] + '자리', rank: c[5] })),
      lines: sky.lines.flatMap(l => l[1].map(p => p.map(q => vec(q[0], q[1])))),
      dso: sky.dso.map(d => ({ id: d[0], n: d[1], t: d[2], m: d[3], dim: d[4], v: vec(d[5], d[6]), ra: d[5], messier: !!d[7], con: con[A.Constellation(d[5] / 15, d[6]).symbol] || '' })),
      mw: sky.mw.map(r => r.map(p => p.map(q => vec(q[0], q[1])))), con
    };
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
  function projector(view) {
    const all = view[2] === null;
    const f = all ? [0, 0, 1] : hvec(view[2], 40), u = all ? [1, 0, 0] : hvec(view[2] + 180, 50), r = cross(f, u);
    const cx = 105, cy = all ? 117 : 128, s = all ? 42.5 : 96.6;
    const p = v => { const k = 2 / Math.max(1e-3, 1 + dot(f, v)); return [cx + s * k * dot(r, v), cy - s * k * dot(u, v)]; };
    const box = [10, 28, 200, 206], R = 85;
    const inside = (x, y, m = 0) => all ? Math.hypot(x - cx, y - cy) < R - m : x > box[0] + m && x < box[2] - m && y > box[1] + m && y < box[3] - m;
    return { all, p, f, cx, cy, R, box, inside };
  }

  const pad = n => String(n).padStart(2, '0');
  const local = (d, tz) => { const x = new Date(d.getTime() + tz * 36e5); return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate(), w: '일월화수목금토'[x.getUTCDay()], hm: pad(x.getUTCHours()) + ':' + pad(x.getUTCMinutes()) }; };
  const skyState = a => a > -0.83 ? '낮' : a > -6 ? '시민박명' : a > -12 ? '항해박명' : a > -18 ? '천문박명' : '완전한 밤';
  const sgn = n => (n < 0 && Math.round(n) ? '−' : '') + Math.abs(Math.round(n)) + '°';
  const mag = m => (m <= -.05 ? '−' : '') + Math.abs(m).toFixed(1);
  // 정북에서 동쪽 또는 서쪽으로 돌린 각도
  const fromN = az => { const a = Math.round(az) % 360; return a === 0 ? '북 0°' : a === 180 ? '남 180°' : a < 180 ? `동 ${a}°` : `서 ${360 - a}°`; };
  const turn = az => az === 0 ? '정북을 바라봅니다' : az === 180 ? '정북에서 180° 돌아선 정반대 방향' : az < 180 ? `정북에서 동쪽(오른쪽)으로 ${az}°` : `정북에서 서쪽(왼쪽)으로 ${360 - az}°`;
  const short = n => n.replace(/자리$/, '');
  // 한 방향(±45°)에 떠 있는 별자리. 눈에 잘 띄는 것부터 고른다.
  function consIn(st, az, n) {
    const a = data.cons.map(c => ({ n: c.n, rank: c.rank, ...altaz(rot(st.M, c.v)) })).map(c => ({ ...c, d: Math.abs((c.az - az + 540) % 360 - 180) })).filter(c => c.alt > 10 && c.alt < 78 && c.d < 45);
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

  // 밤 전체를 한 장에 담은 시간표
  function timetable(pen, sts, o, step, page, pages) {
    const st = sts[0], hm = s => local(s.date, o.tz).hm;
    header(pen, st, o, '관측 시간표', '어느 시각에 어느 쪽을 볼지', sts.length > 1 ? `${hm(st)}~${hm(sts[sts.length - 1])}` : hm(st));
    pen.text('방향별로 보이는 별자리', 10, 36, { size: 4.4, bold: 1 });
    const D = [['북쪽', 0, '정북'], ['동쪽', 90, '정북에서 동 90°'], ['남쪽', 180, '정북에서 180°'], ['서쪽', 270, '정북에서 서 90°']], cw = 43, x0 = 28;
    D.forEach(([n, , d], i) => { pen.text(n, x0 + i * cw, 43, { size: 3.8, bold: 1 }); pen.text(d, x0 + i * cw + 9.5, 43, { size: 2.6, c: .7 }); });
    pen.line([[10, 44.8], [200, 44.8]], { c: 1, w: .4 });
    const rh = Math.min(15, 104 / sts.length); let y = 44.8;
    sts.forEach((s, i) => {
      pen.text(hm(s), 10, y + 5, { size: 4, bold: 1 }); if (rh > 9.4) pen.text(offText(i * step), 10, y + 8.8, { size: 2.8, c: .75 });
      D.forEach(([, az], j) => {
        const c = consIn(s, az, rh > 12 ? 6 : 4).map(short), lines = [''];
        for (const n of c) { const t = lines[lines.length - 1], w = t ? t + ', ' + n : n; if (pen.measure(w, 3) > cw - 3) lines.push(n); else lines[lines.length - 1] = w; }
        lines.slice(0, Math.max(2, Math.floor((rh - 1.4) / 3.9))).forEach((t, k) => pen.text(t || '없음', x0 + j * cw, y + 4.7 + k * 3.9, { size: 3 }));
      });
      y += rh; pen.line([[10, y], [200, y]], { c: .3, w: .12 });
    });
    y += 10; pen.text('천체별 위치', 10, y, { size: 4.4, bold: 1 });
    pen.text('윗줄: 정북에서 동·서로 돌린 각도, 아랫줄: 고도. 고도 10° 아래는 비웁니다.', 200, y, { size: 2.7, c: .75, align: 'right' });
    const idx = spread(sts.length, 7), tx = i => 72 + i * 130 / idx.length; y += 6.5;
    pen.text('천체', 10, y, { size: 2.7, c: .7 }); pen.text('별자리', 48, y, { size: 2.7, c: .7 });
    idx.forEach((k, i) => pen.text(hm(sts[k]), tx(i), y, { size: 3.3, bold: 1 })); y += 1.8;
    pen.line([[10, y], [200, y]], { c: 1, w: .4 });
    const all = [{ n: '달', con: st.moon.con, sym: 'moon', m: -99, at: s => s.moon.v }, ...st.planets.map((p, i) => ({ n: p.n, con: p.con, sym: 'planet', m: p.m - 40, at: s => s.planets[i].v })),
      ...(o.dso === 'none' ? [] : data.dso.filter(d => o.dso === 'ngc' || d.messier).map(d => ({ n: d.id + (d.n ? ' ' + d.n : ''), con: d.con, sym: d.t, m: d.m, at: s => rot(s.M, d.v) })))]
      .map(d => ({ ...d, pos: idx.map(k => altaz(d.at(sts[k]))) })).filter(d => Math.max(...d.pos.map(p => p.alt)) > (d.m < -30 ? 10 : 25)).sort((a, b) => a.m - b.m);
    const n = Math.floor((284 - y) / 7.6);
    for (const d of all.slice(0, n)) {
      mark(pen, d.sym, 11.6, y + 3.7, 1.2, st.moon.f); pen.text(fit(pen, d.n, 3, 32.5), 14.5, y + 4.8, { size: 3, bold: 1 }); pen.text(short(d.con), 48, y + 4.8, { size: 2.7 });
      d.pos.forEach((p, i) => { if (p.alt < 10) return pen.text('–', tx(i), y + 4.8, { size: 3, c: .5 }); pen.text(fromN(p.az), tx(i), y + 3.4, { size: 2.9, bold: 1 }); pen.text(sgn(p.alt), tx(i), y + 6.6, { size: 2.8 }); });
      y += 7.6; pen.line([[10, y], [200, y]], { c: .3, w: .1 });
    }
    footer(pen, '나침반의 북은 정북과 다릅니다. 한국에서는 자북이 정북보다 서쪽으로 약 8~9° 치우칩니다. 북극성이 정북에 가깝습니다.', page, pages);
  }

  function sheet(pen, sts, at, view, o, step, page, pages) {
    if (view[0] === 'T') return timetable(pen, sts, o, step, page, pages);
    const st = sts[at], offMin = at * step;
    const P = projector(view), { all, cx, cy, R, box } = P, L = local(st.date, o.tz);
    const starR = m => Math.max(.13, (all ? .15 : .18) * Math.pow(1.35, 6 - m));
    header(pen, st, o, all ? '하늘 전체' : view[1] + '쪽 하늘', all ? '머리 위를 올려다본 모양' : turn(view[2]), L.hm, offText(offMin));

    // 지도
    pen.clip(all ? { c: [cx, cy, R] } : { r: box });
    if (o.mw) {
      const pole = [1, -1].map(s => rot(st.M, vec(192.8595, 27.1283).map(q => q * s))).sort((a, b) => dot(P.f, b) - dot(P.f, a))[0], g = P.p(pole);
      data.mw.forEach((rings, i) => {
        const R2 = rings.map(r => r.map(v => P.p(rot(st.M, v))));
        let odd = false;
        for (const r of R2) for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > g[1]) !== (r[b][1] > g[1]) && g[0] < (r[b][0] - r[a][0]) * (g[1] - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]) odd = !odd;
        if (odd) R2.push([[-9e5, -9e5], [9e5, -9e5], [9e5, 9e5], [-9e5, 9e5]]); // 은하 극은 은하수 밖이어야 한다
        pen.poly(R2, { fill: i ? .15 : .08 });
      });
    }
    const curve = (vs, s) => { let run = []; for (const v of vs) { if (dot(P.f, v) > -.4 && v[2] > -.12) run.push(P.p(v)); else { if (run.length > 1) pen.line(run, s); run = []; } } if (run.length > 1) pen.line(run, s); };
    const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    if (o.grid) {
      const g = { c: .32, w: .1 };
      for (const h of [15, 30, 45, 60, 75]) curve(range(0, 360, 120).map(a => hvec(a, h)), g);
      for (let a = 0; a < 360; a += all ? 45 : 15) curve(range(0, a % 45 ? 75 : 90, 30).map(h => hvec(a, h)), g);
    }
    if (o.ecl) {
      const e = 23.4393 * D;
      curve(range(0, 360, 180).map(l => rot(st.M, [Math.cos(l * D), Math.sin(l * D) * Math.cos(e), Math.sin(l * D) * Math.sin(e)])), { c: .75, w: .2, dash: [1.8, 1.1] });
      curve(range(0, 360, 180).map(l => rot(st.M, vec(l, 0))), { c: .6, w: .16, dash: [.35, .9] });
    }
    if (o.lines) for (const l of data.lines) {
      const v = l.map(q => rot(st.M, q));
      for (let i = 1; i < v.length; i++) if (v[i][2] > -.05 || v[i - 1][2] > -.05) if (dot(P.f, v[i]) > -.5 && dot(P.f, v[i - 1]) > -.5) pen.line([P.p(v[i - 1]), P.p(v[i])], { c: .55, w: .22 });
    }

    // 라벨 자리 관리
    const taken = [], hit = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    const horizon = all ? null : range(view[2] - 75, view[2] + 75, 100).map(a => P.p(hvec(a, 0)));
    const groundY = x => { for (let i = 1; i < horizon.length; i++) if (horizon[i][0] >= x) { const [a, b] = [horizon[i - 1], horizon[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return horizon[horizon.length - 1][1]; };
    const okBox = b => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => P.inside(x, y, .8) && (all || y < groundY(x) - .6));
    const label = (s, x, y, gap, t) => {
      const w = pen.measure(s, t.size, t.bold), h = t.size * .74;
      const spots = t.center ? [0, 5, -5, 10, -10].flatMap(dy => [0, 9, -9, 18, -18].map(dx => [x - w / 2 + dx, y + h / 2 + dy]))
        : [[x + gap, y + h / 2], [x - gap - w, y + h / 2], [x - w / 2, y - gap], [x - w / 2, y + gap + h], [x + gap * .8, y - gap * .6], [x + gap * .8, y + gap * .6 + h], [x - gap * .8 - w, y - gap * .6], [x - gap * .8 - w, y + gap * .6 + h]];
      for (const [a, b] of spots) { const q = [a - .3, b - h - .3, a + w + .3, b + .5]; if (okBox(q) && !hit(q)) { taken.push(q); texts.push([s, a, b, t]); return true; } }
      return false;
    }, texts = [];

    // 별
    const seen = [];
    for (const s of data.stars) {
      if (s.m > o.lim) break;
      const v = rot(st.M, s.v); if (v[2] < 0 || dot(P.f, v) < -.3) continue;
      const [x, y] = P.p(v); if (!P.inside(x, y, -2)) continue;
      seen.push([x, y, starR(s.m), s]);
    }
    for (let i = seen.length; i--;) { const [x, y, r, s] = seen[i]; if (s.m < 4.6) pen.circle(x, y, r + .22, { fill: 0 }); pen.circle(x, y, r, { fill: 1 }); if (s.m < 3.6) taken.push([x - r, y - r, x + r, y + r]); }

    // 태양계 천체
    const list = [], add = (n, con, m, v, sym) => list.push({ n, con, m, ...altaz(v), sym });
    const solar = [];
    if (st.moon.v[2] > 0) {
      const [x, y] = P.p(st.moon.v);
      if (P.inside(x, y, 1)) {
        const n = [0, 1, 2].map(i => st.moon.v[i] + .02 * (st.sun[i] - st.moon.v[i] * dot(st.sun, st.moon.v))), l = Math.hypot(...n), q = P.p(n.map(c => c / l));
        const ang = Math.atan2(q[1] - y, q[0] - x);
        solar.push([x, y, 2.6, '달', () => moonMark(pen, x, y, 2.6, st.moon.f, ang)]);
        add('달 (밝은 면 ' + Math.round(st.moon.f * 100) + '%)', st.moon.con, st.moon.m, st.moon.v, 'moon');
      }
    }
    for (const p of st.planets) {
      if (p.v[2] <= 0) continue; const [x, y] = P.p(p.v); if (!P.inside(x, y, 1)) continue;
      const r = p.m > 5 ? 1 : 1.45; solar.push([x, y, r, p.n, () => planetMark(pen, x, y, r)]);
      add(p.n, p.con, p.m, p.v, 'planet');
    }
    for (const s of solar) { taken.push([s[0] - s[2], s[1] - s[2], s[0] + s[2], s[1] + s[2]]); }
    for (const s of solar) label(s[3], s[0], s[1], s[2] + .9, { size: 3.3, bold: 1 });

    // 성운·성단·은하
    const marks = [];
    if (o.dso !== 'none') for (const d of data.dso) {
      if (!d.messier && o.dso !== 'ngc') continue;
      const v = rot(st.M, d.v); if (v[2] < .035) continue;
      const [x, y] = P.p(v); if (!P.inside(x, y, 1.5)) continue;
      const r = all ? .85 : Math.min(3.2, Math.max(1.15, d.dim / 120 * 1.69));
      marks.push([x, y, r, d]); add(d.id + (d.n ? ' ' + d.n : ''), d.con, d.m, v, d.t);
    }
    marks.sort((a, b) => a[3].m - b[3].m);
    for (const [x, y, r, d] of marks) { symbol(pen, d.t, x, y, r); taken.push([x - r, y - r, x + r, y + r]); }
    for (const s of solar) s[4]();

    if (o.snames) for (const [x, y, r, s] of seen) if (s.n && s.m < (all ? 1.7 : 3.6)) label(s.n, x, y, r + .7, { size: all ? 2.5 : 2.8 });
    if (o.cnames) for (const c of data.cons) {
      const v = rot(st.M, c.v); if (v[2] < .03 || dot(P.f, v) < -.2) continue;
      const [x, y] = P.p(v); if (P.inside(x, y)) label(c.n, x, y, 0, { size: all ? 2.7 : 3.5, bold: 1, c: .6, center: 1 });
    }
    for (const [x, y, r, d] of marks) if (!all || d.m < 6.6) label(d.id.replace('NGC ', ''), x, y, r + .55, { size: all ? 2 : 2.4 });
    if (o.bayer && !all) for (const [x, y, r, s] of seen) if (s.b && s.m < 4.6) label(s.b, x, y, r + .4, { size: 2.5, c: .8 });
    if (o.grid && !all) for (const h of [15, 30, 45, 60, 75]) label(h + '°', ...P.p(hvec(view[2], h)), 0, { size: 2.3, c: .6, center: 1 });
    for (const [s, x, y, t] of texts) pen.text(s, x, y, { ...t, halo: 1 });
    const z = P.p([0, 0, 1]); pen.line([[z[0] - 1.6, z[1]], [z[0] + 1.6, z[1]]], { c: 1, w: .2 }); pen.line([[z[0], z[1] - 1.6], [z[0], z[1] + 1.6]], { c: 1, w: .2 });
    if (!all) { if (!hit([z[0] + 2, z[1] - 1.2, z[0] + 8, z[1] + 1.4])) pen.text('천정', z[0] + 2.2, z[1] + 1, { size: 2.6, halo: 1 }); }

    // 지평선과 방위
    if (!all) {
      pen.poly([[...horizon, [260, 300], [-50, 300]]], { fill: pen.dark ? .2 : .86 });
      const gc = pen.dark ? 1 : 0; pen.line(horizon, { c: 1, w: .3 });
      for (let a = view[2] - 45; a <= view[2] + 45; a += 15) {
        const az = (a + 360) % 360, [x, y] = P.p(hvec(a, 0)), main = az % 45 === 0, n = main ? compass(az) : fromN(az);
        const w = pen.measure(n, main ? 4.2 : 2.6, main) / 2 + 1, X = Math.max(box[0] + w, Math.min(box[2] - w, x));
        pen.line([[x, y], [x, y + 1.2]], { c: gc, w: .3 });
        pen.text(n, X, y + (main ? 5.4 : 4.2), { size: main ? 4.2 : 2.6, bold: main, align: 'center', c: gc });
      }
    }
    pen.unclip();
    if (all) {
      pen.circle(cx, cy, R, { stroke: 1, w: .6 });
      for (let a = 0; a < 360; a += 45) { const v = P.p(hvec(a, 0)), dx = (v[0] - cx) / R, dy = (v[1] - cy) / R, main = a % 90 === 0; pen.text(compass(a), cx + dx * (R + 4.2), cy + dy * (R + 4) + 1.6, { size: main ? 5 : 3.4, bold: main, align: 'center' }); }
    } else pen.poly([[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]], { stroke: 1, w: .4 });

    // 범례
    const ly = 211.4; let x = 10;
    pen.text('등급', x, ly + 1, { size: 2.7 }); x += 7.5;
    for (let m = 0; m <= Math.floor(o.lim); m++) { const r = starR(m); x += r + .4; pen.circle(x, ly, r, { fill: 1 }); pen.text(String(m), x + r + .6, ly + 1, { size: 2.7 }); x += r + 3.6; }
    x += 2;
    if (o.dso !== 'none') for (const t of ['oc', 'gc', 'gx', 'nb', 'pn']) { symbol(pen, t, x + 1.2, ly, 1.15); pen.text(KIND[t], x + 3.5, ly + 1, { size: 2.7 }); x += pen.measure(KIND[t], 2.7) + 6; }
    planetMark(pen, x + 1.2, ly, 1.2); pen.text('행성', x + 3.5, ly + 1, { size: 2.7 }); x += 11.5;
    if (o.ecl) { pen.line([[x, ly], [x + 7, ly]], { c: .75, w: .2, dash: [1.8, 1.1] }); pen.text('황도', x + 8, ly + 1, { size: 2.7 }); x += 15; pen.line([[x, ly], [x + 7, ly]], { c: .6, w: .22, dash: [.35, .9] }); pen.text('적도', x + 8, ly + 1, { size: 2.7 }); }

    // 관측 목록
    const ph = st.moon.phase, age = ph < 7 || ph > 353 ? '삭' : ph < 83 ? '초승달' : ph < 97 ? '상현' : ph < 173 ? '차는 달' : ph < 187 ? '보름' : ph < 263 ? '기우는 달' : ph < 277 ? '하현' : '그믐달';
    const ma = altaz(st.moon.v).alt;
    // 시간표: 같은 방향이 시간에 따라 어떻게 바뀌는지
    pen.text(all ? '시간표: 방향별 별자리' : `시간표: ${view[1]}쪽에 보이는 별자리`, 10, 220.5, { size: 4, bold: 1 });
    pen.text(`해 고도 ${sgn(st.sunAlt)} ${skyState(st.sunAlt)}  ·  달 ${age} ${ma > 0 ? '고도 ' + sgn(ma) : '지평선 아래'}`, 200, 220.5, { size: 2.8, align: 'right' });
    const max = 6, from = Math.max(0, Math.min(at - 2, sts.length - max)), part = sts.slice(from, from + max), cw = 190 / Math.max(4, part.length);
    part.forEach((s, i) => {
      const x = 10 + i * cw, on = from + i === at;
      if (on) pen.rect(x, 223, cw, 6, { fill: 1 }); else pen.line([[x, 229], [x + cw, 229]], { c: 1, w: .3 });
      pen.text(local(s.date, o.tz).hm, x + 1.5, 227.4, { size: 3.9, bold: 1, c: on ? 0 : 1 });
      pen.text(offText((from + i) * step), x + cw - 1.5, 227.3, { size: 2.9, align: 'right', c: on ? 0 : .8 });
      const rows = all ? [['북', 0], ['동', 90], ['남', 180], ['서', 270]].map(([n, a]) => { let c = consIn(s, a, 3).map(short), t; do t = n + '  ' + (c.join(', ') || '없음'); while (pen.measure(t, 2.9, on) > cw - 3 && c.pop()); return t; }) : consIn(s, view[2], 4);
      (rows.length ? rows : ['없음']).forEach((t, k) => pen.text(t, x + 1.5, 233 + k * 4, { size: 2.9, bold: on }));
      if (i) pen.line([[x, 223], [x, 246]], { c: .4, w: .12 });
    });

    // 관측 목록
    pen.text(all ? '이 시각에 보기 좋은 천체' : '이 방향에서 보기 좋은 천체', 10, 253, { size: 4, bold: 1 });
    const N = 6, best = list.filter(d => d.alt >= 10 && (d.sym === 'moon' || d.m < 9.7)).sort((a, b) => ((b.sym === 'moon' || b.sym === 'planet') - (a.sym === 'moon' || a.sym === 'planet')) || a.m - b.m).slice(0, N * 2);
    const cols = [0, 43, 66, 79, 92.5], heads = ['천체', '별자리', '등급', '정북에서', '고도'];
    [10, 107.5].forEach((x0, c) => {
      heads.forEach((h, i) => pen.text(h, x0 + cols[i], 257.4, { size: 2.5, c: .65, align: i > 1 ? 'right' : 'left' }));
      pen.line([[x0, 258.5], [x0 + 92.5, 258.5]], { c: 1, w: .3 });
      best.slice(c * N, c * N + N).forEach((d, i) => {
        const y = 262.4 + i * 4.5;
        mark(pen, d.sym, x0 + 1.4, y - 1, 1.1, st.moon.f);
        [fit(pen, d.n, 3, 38), short(d.con), mag(d.m), fromN(d.az), sgn(d.alt)].forEach((t, j) => pen.text(t, x0 + (j ? cols[j] : 4), y, { size: j === 1 ? 2.7 : 3, bold: !j || j === 3, align: j > 1 ? 'right' : 'left' }));
        pen.line([[x0, y + 1.3], [x0 + 92.5, y + 1.3]], { c: .25, w: .1 });
      });
    });
    if (!best.length) pen.text('고도 10° 위에 표시할 천체가 없습니다.', 10, 263, { size: 3 });
    footer(pen, all ? '머리 위로 들고 용지의 북을 실제 북쪽에 맞춥니다. 올려다본 모양이라 동서가 지도와 반대입니다.' : `${view[1]}쪽을 바라보고 지평선을 아래로 둡니다. 위쪽 십자가 머리 꼭대기입니다.`, page, pages);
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
  return { DIRS, load, moment, night, sheet, canvasPen, pdfPen, local, offText, altaz, rot, vec, get data() { return data; } };
})();
