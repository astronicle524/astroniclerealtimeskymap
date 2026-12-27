{
  const $ = id => document.getElementById(id), KEY = 'sky2', MAX = 90, D = Math.PI / 180;
  // 이름, 위도, 경도, 보틀 등급(어림값)
  const PLACES = [['인천', 37.4563, 126.7052, 8], ['인천 송도', 37.389, 126.643, 8], ['인천 영종도', 37.49, 126.52, 7], ['인천 강화도', 37.747, 126.488, 5], ['인천 영흥도', 37.26, 126.47, 5], ['서울', 37.5665, 126.978, 9], ['대전', 36.3504, 127.3845, 8], ['대구', 35.8714, 128.6014, 8], ['광주', 35.1595, 126.8526, 8], ['부산', 35.1796, 129.0756, 8], ['강릉', 37.7519, 128.8761, 6], ['제주', 33.4996, 126.5312, 7], ['보현산천문대', 36.1648, 128.9767, 4], ['소백산천문대', 36.9344, 128.4575, 4]];
  const BORTLE = ['', '1: 완전히 어두운 곳', '2: 매우 어두운 산간', '3: 시골', '4: 시골과 교외 사이', '5: 교외', '6: 밝은 교외', '7: 도시 외곽', '8: 도시', '9: 도심'];
  const ORDER = ['E', 'W', 'S', 'N', 'SE', 'SW', 'NE', 'NW'], DIR8 = Sky.DIRS.slice(2), p2 = n => String(n).padStart(2, '0');
  const S = { lat: 37.4563, lon: 126.7052, place: '인천', date: '', time: '21:00', step: 60, count: 3, at: 0, az: 180, mag: false, zoom: null, level: 'fig', bortle: 8, fit: null, lim: 'auto', scopeMm: 100, focal: 1000, ep: 25, afov: 50, finder: 'scope', flip: '', grid: true, bayer: false, bg: 'white', pages: ['T', 'Z', 'N', 'E', 'S', 'W'], figs: [], red: false, masks: {}, mode: 'map', v: 'S', gps: false, guess: false, spot: '', saved: [], cut: {}, show: { star: 1, hid: 1, line: 1, con: 1, planet: 1, moon: 1, mw: 1, sname: 0, mes: 0, dso: 0, ast: 0, alt: 1, az: 0, zen: 0 }, finMm: 50, finF: 200, finEp: 25, finAf: 50, turn: { finder: '', eye: '' } };
  const NARROW = matchMedia('(max-width:760px)'), SKIP = ['mode', 'cut', 'bg', 'date', 'at', 'fit', 'zoom', 'v'];
  let tap2 = 0, entered = 0, hold = null, held = false, seek = false, live = false, day = false, wx = null, wxKey = '', ready = false, busy = false, cur = null, P = null, hits = null, raf = 0, deep = 0, fonts = null;

  const show0 = { ...S.show }, root = document.documentElement, paperOn = () => S.mode === 'paper' && !S.zoom;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const local = d => Sky.local(d, 9 + tzFix()), tzFix = () => S.lon > 123 && S.lon < 133 && S.lat > 32 && S.lat < 44 ? 0 : -new Date().getTimezoneOffset() / 60 - 9; // 한국 밖에서는 기기 시간대
  const maskKey = () => S.spot ? '@' + S.spot : S.lat.toFixed(2) + ',' + S.lon.toFixed(2), offs = () => Array.from({ length: +S.count + 1 }, (_, i) => i * S.step);
  const power = k => Math.max(1, k === 'eye' ? (+S.focal || 1000) / (+S.ep || 25) : (+S.finF || 200) / (+S.finEp || 25)); // 배율 = 대물 초점거리 / 아이피스 초점거리
  const opts = () => ({ tz: 9 + tzFix(), place: S.place, lim: S.lim === 'auto' ? 'auto' : +S.lim, dso: 'ngc', lines: true, cnames: true, snames: true, mw: true, ecl: false, bayer: S.bayer, grid: S.grid, bortle: +S.bortle, fit: S.fit, finderMm: +S.finMm || 50, scopeMm: +S.scopeMm || 100, finder: S.finder === 'telrad' ? 'telrad' : String(+Math.min(20, (+S.finAf || 50) / power('finder')).toFixed(1)), eye: Math.min(10, (+S.afov || 50) / power('eye')), flip: S.flip, mask: S.masks[maskKey()] || null });
  // "37.4563, 126.7052", 도분초, N/E 표기를 모두 받는다
  function coord(t) {
    t = t.replace(/[−–]/g, '-').replace(/북위|동경/g, ' ').replace(/남위|서경/g, ' -');
    const half = t.includes(',') ? t.split(',') : null, one = s => { const n = s.match(/\d+(\.\d+)?/g); if (!n || n.length > 3 || +n[1] >= 60 || +n[2] >= 60) return NaN; const v = +n[0] + (+n[1] || 0) / 60 + (+n[2] || 0) / 3600; return /-|[SWsw]/.test(s) ? -v : v; };
    const m = half?.length === 2 ? half : (() => { const n = t.match(/[-NSEWnsew\s]*\d+(\.\d+)?[°′″'"NSEWnsew\s]*/g) || []; return n.length % 2 ? ['', ''] : [n.slice(0, n.length / 2).join(' '), n.slice(n.length / 2).join(' ')]; })();
    const a = one(m[0]), b = one(m[1]); return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
  }
  function base() {
    const ok = /^\d{4}-\d\d-\d\d$/.test(S.date) && /^\d\d:\d\d/.test(S.time) && +S.date.slice(0, 4) >= 1900 && +S.date.slice(0, 4) <= 2100;
    if (!ok) { $('err').textContent = '날짜와 시각을 넣어 주세요.'; return null; }
    const [y, m, d] = S.date.split('-').map(Number), [h, i] = S.time.split(':').map(Number);
    return Date.UTC(y, m - 1, d, h, i) - (9 + tzFix()) * 36e5;
  }
  const moment = m => Sky.moment(new Date(cur + m * 6e4), S.lat, S.lon);
  const decl = () => Sky.declination(S.lat, S.lon), norm = a => ((Math.round(a) % 360) + 360) % 360;

  // ---- 그리기 ----
  const scoped = () => S.zoom && (S.zoom.kind !== 'fig' || S.level !== 'fig'); // 파인더·접안렌즈 원을 그릴 때
  function geo(st, w, h) {
    const box = [0, 0, w, h], z = S.zoom, o = opts();
    if (!z) { // 위 끝은 천정(고도 90°), 아래 끝은 지평선이 되도록 맞춘다
      const T = x => Math.tan(x * D / 2), up = h / 2 - 5, dn = h / 2 - 8; let a = 45; for (let i = 0; i < 20; i++) a = 2 * Math.atan(T(90 - a) * dn / up) / D * .5 + a * .5;
      const s = up / 2 / T(90 - a), across = 4 * Math.atan(w / 4 / s) / D; return { f: Sky.hvec(S.az, a), u: [0, 0, 1], cx: w / 2, cy: h / 2, s, box, alt: a, fov: Math.max(across, 100) };
    }
    const f = Sky.rot(st.M, z.c), side = Math.min(w, h), fov = S.level === 'fig' ? z.fov : S.level === 'finder' ? (S.finder === 'telrad' ? 9 : +o.finder * 1.5) : Math.max(.6, o.eye * 1.35);
    return { f, u: Sky.zenithUp(f), cx: w / 2, cy: h / 2, s: Sky.fovScale(side, fov), box, fov: fov * Math.max(w, h) / side, flip: S.turn[S.level] || '', rings: !scoped() ? [] : [{ v: f }] };
  }
  const needDeep = () => { if (!deep) { deep = 1; fetch('deep.bin').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => { Sky.loadDeep(b); queue(); }).catch(() => { deep = 0; }); } };
  function draw() {
    raf = 0; if (!ready) return;
    cur = base(); if (cur === null) return; caption(); strip();
    const cv = $('cv'), dpr = Math.min(3, devicePixelRatio || 1), o = opts(), theme = S.red ? 'red' : paperOn() ? S.bg : 'black';
    const pap = paperOn(), full = root.classList.contains('full'), sg = $('stage'); cv.classList.toggle('paper', pap);
    if (pap) {
      const fit = full ? Math.min(sg.clientWidth, sg.clientHeight * 210 / 297) * (root.classList.contains('zoomed') ? 2.4 : 1) : sg.clientWidth;
      cv.style.width = fit + 'px'; cv.style.height = fit * 297 / 210 + 'px'; cv.width = Math.min(2480, fit * dpr); cv.height = Math.round(cv.width * 297 / 210);
      const J = jobs(), i = where(J), v = cview(); if (v[0][0] === '*') needDeep();
      hits = Sky.sheet(Sky.canvasPen(cv.getContext('2d'), cv.width / 210, theme), offs().map(moment), S.at, v, { ...o, grades: grades() }, S.step, i + 1, i < 0 ? 0 : J.length); P = null; $('status').textContent = ''; $('legend').replaceChildren(); drawn = '';
      cv.setAttribute('aria-label', `${v[1]} 성도 용지`); return;
    }
    cv.style.width = '100%'; const wpx = cv.clientWidth;
    const hpx = full ? sg.clientHeight : Math.round(Math.min(wpx * 1.25, innerHeight * .74, 800)), k = wpx < 600 ? 4.6 : 4.3, st = moment(S.at * S.step), see = Sky.seeing(st, o);
    cv.style.height = hpx + 'px'; cv.width = wpx * dpr; cv.height = hpx * dpr;
    P = Sky.projector(geo(st, wpx / k, hpx / k)); P.k = k;
    if (P.fov < 55) needDeep();
    hits = Sky.map(Sky.canvasPen(cv.getContext('2d'), k * dpr, theme), st, P, { ...o, show: { ...S.show, mes: S.show.mes || S.zoom?.kind === 'obj', dso: S.show.dso || S.zoom?.kind === 'obj' }, grid: true, mm: S.zoom ? { finder: +S.finMm, eye: +S.scopeMm }[S.level] || 0 : 0, cut: S.zoom ? S.cut[S.level] : 0, even: !S.zoom || S.level === 'fig', wedge: !S.zoom && $('count2').open ? S.az : null }, see); hits.st = st;
    const z = S.zoom, d = decl(), a = z ? Sky.altaz(P.f) : null, up = st.moon.v[2] > 0;
    $('status').textContent = z ? (a.alt < 0 ? `${z.n}: 지금은 지평선 아래` : `${z.n}: ${Sky.fromN(a.az)} (나침반 ${norm(a.az - d)}°), 고도 ${Sky.sgn(a.alt)}${Sky.blocked(o, P.f) ? ', 가려짐' : ''}`)
      : st.sunAlt > -6 ? '아직 밝아서 별을 보기 어렵습니다.' : `별은 ${Sky.drift(st, P.f)}. 팔을 뻗으면 주먹 10°, 한 뼘 약 25°입니다.`; legend();
    cv.setAttribute('aria-label', `${local(st.date).hm} ${z ? z.n : Sky.fromN(S.az)} 하늘 지도`);
    const m = $('cut'), auto = z ? !S.cut[S.level] : !S.fit; m.min = z ? 2 : 0; m.max = z && !hits.wide ? 10 : 6.5; if (auto || !z) m.value = z ? hits.cap : see.zenith; m.disabled = $('cutdn').disabled = $('cutup').disabled = !z && st.sunAlt > -6; $('cutauto').disabled = auto;
    $('cuttx').textContent = z ? `${hits.cap.toFixed(1)}등급까지 표시${auto ? ' (자동)' : ''}, 오늘 한계 약 ${hits.reach.toFixed(1)}등급` : `맨눈 ${see.zenith.toFixed(1)}등급까지 보임 (${auto ? `${S.place || S.guess ? '자동' : '광해 자료 없음'}, 보틀 ${S.bortle}` : '직접 맞춤'}${see.dark - see.zenith >= .05 ? `, 달빛 −${(see.dark - see.zenith).toFixed(1)}` : up ? ', 달빛 미미' : ''})`;
    if (!hold?.on) listing(st, o, see);
  }
  // 맨 위 두 버튼: 위치와 시간
  function caption() {
    const L = local(new Date(cur + S.at * S.step * 6e4)), now = live && !S.at;
    $('capp').textContent = S.place || `${S.lat.toFixed(3)}, ${S.lon.toFixed(3)}`; $('cmpv').textContent = Sky.fromN(S.az); $('capt').textContent = `${L.hm}  ${L.mo}월 ${L.d}일`;
    if (!seek) $('capl').textContent = S.gps ? '현재 위치' : '위치 (누르면 현재 위치)'; $('capn').textContent = !now ? '보는 시간 (누르면 지금)' : day ? '오늘 밤 (지금은 낮)' : '현재 시간';
  }
  // 지도 표시: 항목마다 켜고 끄며, 뜻을 함께 적는다
  const LAYERS = [['star', '맨눈에 보이는 별'], ['hid', '안 보이는 별'], ['line', '별자리선'], ['con', '별자리 이름'], ['planet', '행성'], ['moon', '달'], ['mw', '은하수 윤곽'], ['sname', '대표 별 이름'], ['mes', '메시에 천체'], ['dso', 'NGC 등 다른 천체'], ['ast', '계절 길잡이 도형'], ['alt', '고도선(가로)'], ['az', '방위 눈금(세로)'], ['zen', '천정']];
  let drawn = '';
  function legend() {
    const kinds = S.show.dso || S.show.mes || S.zoom?.kind === 'obj' ? Object.entries(Sky.KIND).filter(([t]) => hits.list.some(d => d.sym === t)) : [], rings = scoped() ? [['ring', S.finder === 'telrad' ? '텔라드 원' : `파인더 시야 ${opts().finder}°`], ['eye', `접안렌즈 시야 ${opts().eye.toFixed(1)}°`]] : [];
    const key = JSON.stringify([S.show, kinds, rings, S.red]); if (key === drawn) return; drawn = key;
    const q = Math.min(3, devicePixelRatio || 1), icon = t => { const c = document.createElement('canvas'); c.width = c.height = 22 * q; Sky.icon(Sky.canvasPen(c.getContext('2d'), 22 * q / 5, S.red ? 'red' : 'black'), t); return c; }, was = document.activeElement?.dataset?.k;
    $('legend').replaceChildren(...LAYERS.map(([k, n]) => { const li = document.createElement('li'), l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!S.show[k]; i.dataset.k = k; i.onchange = () => { S.show = { ...S.show, [k]: i.checked ? 1 : 0 }; change(); }; l.append(i, icon({ mes: 'oc', dso: 'gx' }[k] || k), n); li.append(l); return li; }),
      ...[...kinds, ...rings].map(([t, n]) => { const li = document.createElement('li'); li.className = 's'; li.append(icon(t), n); return li; }), ...(kinds.length ? [Object.assign(document.createElement('li'), { className: 'w', textContent: 'M과 숫자는 메시에 번호, 숫자만 있으면 NGC 번호' })] : []));
    if (was) $('legend').querySelector(`[data-k=${was}]`)?.focus();
  }
  const setTime = ms => { const L = local(new Date(ms)); S.date = `${L.y}-${p2(L.mo)}-${p2(L.d)}`; S.time = L.hm; };
  // 휴대폰은 지금 시각을 따라간다. 해가 떠 있으면 그날 21시를 보여 준다
  function follow() { setTime(Date.now()); day = Sky.moment(new Date(), S.lat, S.lon).sunAlt > -6; if (day) S.time = '21:00'; live = true; S.at = 0; change(); }
  const nudge = m => { live = false; setTime(base() + m * 6e4); S.at = 0; change(); };
  const queue = () => { if (!raf) raf = requestAnimationFrame(draw); };
  // 지금 보고 있는 장과 인쇄 목록에서의 자리
  const cview = () => S.v[0] === '*' ? [S.v, Sky.data.ids[S.v.slice(1)], null] : S.v === 'A' ? view(S.az) : Sky.DIRS.find(d => d[0] === S.v);
  const where = J => J.findIndex(([k, v]) => v[0] === cview()[0] && (v[0] === 'T' || v[0][0] === '*' || k === S.at));
  const grades = () => offs().map(m => { const g = rate(cur + m * 6e4); return g ? `${g.dark ? g.g : '밝음'} 구름${g.cloud}%` : ''; });
  function turnPage(d) { const J = jobs(); if (!J.length) return; const i = where(J), [k, v] = J[i < 0 ? 0 : (i + d + J.length) % J.length]; S.v = v[0]; if (v[0] !== 'T' && v[0][0] !== '*') S.at = k; if (v[2] !== null) { S.az = v[2]; } change(); }
  const look = v => { S.zoom = null; S.v = v[0]; if (v[2] !== null) { S.az = v[2]; } change(); };
  const view = az => DIR8.find(d => d[2] === az) || ['A', az + '° 방향', az];

  // ---- 관측 예보 (Open-Meteo). 구름이 가장 중요하고 나머지는 감점한다 ----
  async function weather() {
    const la = (Math.round(S.lat * 20) / 20).toFixed(2), lo = (Math.round(S.lon * 20) / 20).toFixed(2), key = la + ',' + lo;
    if (wxKey === key && wx && Date.now() - wx.at < 36e5) return; wxKey = key; wx = null;
    const q = `latitude=${la}&longitude=${lo}&timeformat=unixtime&timezone=GMT`, basic = 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,relative_humidity_2m,temperature_2m,precipitation_probability';
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error('예보 ' + r.status); return (await r.json()).hourly; };
    const F = v => get(`https://api.open-meteo.com/v1/forecast?${q}&forecast_days=16&hourly=${v}`);
    try {
      const [h, air] = await Promise.all([F(basic + ',wind_speed_250hPa').catch(() => F(basic)), get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&forecast_days=5&hourly=pm2_5`).catch(() => null)]);
      if (wxKey !== key) return; const pm = new Map((air?.time || []).map((t, i) => [t, air.pm2_5[i]]));
      wx = { at: Date.now(), m: new Map(h.time.map((t, i) => [t, { c: h.cloud_cover[i], lo: h.cloud_cover_low[i], mi: h.cloud_cover_mid[i], hi: h.cloud_cover_high[i], vis: h.visibility?.[i], rh: h.relative_humidity_2m?.[i], t: h.temperature_2m?.[i], rain: h.precipitation_probability?.[i], jet: h.wind_speed_250hPa?.[i], pm: pm.get(t) }])) };
    } catch (e) { console.warn(e); wx = { at: Date.now(), fail: true }; }
    ui();
  }
  // 한 시각의 점수(0~100). 해가 -12도보다 높으면 밝아서 null
  function rate(ms) {
    const w = wx?.m?.get(Math.round(ms / 36e5) * 3600); if (!w || w.c == null) return null;
    const st = Sky.moment(new Date(ms), S.lat, S.lon), cloud = Math.round(Math.max(w.lo ?? w.c, w.mi ?? 0, .7 * (w.hi ?? 0)));
    let s = 100 * Math.pow(1 - cloud / 100, 1.2); const why = [];
    if (cloud >= 30) why.push(`구름 ${cloud}%`);
    if (w.rain >= 40) { s *= .4; why.push('비'); }
    if (w.vis != null && w.vis < 3000) { s *= .5; why.push('안개'); } else if (w.rh >= 95) s *= .85;
    if (w.pm >= 36) { s *= w.pm >= 76 ? .5 : .75; why.push('미세먼지'); }
    const moon = st.moon.v[2] > 0 ? st.moon.f : 0; if (moon > .3) { s *= 1 - .3 * moon; why.push('달빛'); }
    return { s: Math.round(s), cloud, why, jet: w.jet, dark: st.sunAlt < -12, g: s >= 65 ? '좋음' : s >= 40 ? '보통' : '나쁨' };
  }
  function forecast() {
    const box = $('fc'), b0 = base(); if (b0 === null || !ready) { box.hidden = true; return; }
    const now = wx?.m?.get(Math.round((b0 + S.at * S.step * 6e4) / 36e5) * 3600), air = now ? [now.t == null ? '' : `${Math.round(now.t) < 0 ? '−' : ''}${Math.abs(Math.round(now.t))}°C`, now.rh == null ? '' : `습도 ${Math.round(now.rh)}%`].filter(Boolean).join(', ') : '';
    const say = t => { $('fcline').textContent = t + (air ? `${t.endsWith('.') ? '' : ','} ${air}` : ''); $('fcbars').replaceChildren(); box.hidden = true; };
    if (!wx) return say('관측 예보를 불러오는 중'); if (wx.fail) return say('관측 예보를 불러오지 못했습니다.');
    const h0 = +S.time.slice(0, 2), noon = b0 - ((h0 < 12 ? h0 + 12 : h0 - 12) * 60 + +S.time.slice(3)) * 6e4, H = [];
    for (let i = 0; i <= 24; i++) { const t = noon + i * 36e5, r = rate(t); if (r?.dark) H.push([t, r]); }
    if (!H.length) return say(noon > Date.now() + 12 * 864e5 ? '이 날짜는 아직 예보가 없습니다. 16일 앞까지 나옵니다.' : noon < Date.now() - 864e5 ? '지난 날짜라 예보가 없습니다.' : '이 밤의 예보가 없습니다.');
    // 가장 높은 등급이 이어지는 가장 긴 구간
    const top = ['좋음', '보통', '나쁨'].find(g => H.some(x => x[1].g === g)); let best = [], run = [];
    for (const x of H) { run = x[1].g === top ? [...run, x] : []; if (run.length > best.length) best = run; }
    const hm = t => local(new Date(t)).hm, a = best[0], z = best[best.length - 1], cl = Math.round(best.reduce((q, x) => q + x[1].cloud, 0) / best.length), why = [...new Set(best.flatMap(x => x[1].why))].filter(t => !t.startsWith('구름')), jet = Math.max(...best.map(x => x[1].jet || 0));
    say(top === '나쁨' ? `밤새 관측 어려움. 구름 ${cl}%${why.length ? ', ' + why.join(', ') : ''}` : `${best.length > 1 ? `${hm(a[0]).slice(0, 2)}~${hm(z[0]).slice(0, 2)}시` : hm(a[0]).slice(0, 2) + '시'} ${top}. 구름 ${cl}%${why.length ? ', ' + why.join(', ') : ''}${jet >= 180 ? ', 대기 흔들림' : ''}`);
    box.hidden = false; fill($('fcbars'), H.map(([t, r]) => { const l = hm(t), b = btn('', l.slice(0, 2) === S.time.slice(0, 2), () => { live = false; setTime(t); S.at = 0; change(); }), i = document.createElement('i'), n = document.createElement('span'); i.style.height = Math.max(2, r.s * .38) + 'px'; n.textContent = l.slice(0, 2); b.append(i, n); if (r.g === '좋음') b.className = 'g'; b.setAttribute('aria-label', `${l} ${r.g}, 구름 ${r.cloud}%`); return b; }));
  }

  // 지금 이쪽에서 볼 것: 쉬운 것부터 다섯 개
  const RANK = { 맨눈: 0, 파인더: 1, 망원경: 2 };
  function listing(st, o, see) {
    const z = S.zoom, box = $('list'), wide = !z;
    let L;
    if (wide) { const g = Sky.projector({ ...Sky.paperGeo(['', '', S.az]) }); L = all(st, o, see).filter(d => { const q = Sky.altaz(d.v); return Math.abs((q.az - S.az + 540) % 360 - 180) <= 45 && q.alt < 80; }); }
    else L = z.kind === 'fig' ? all(st, o, see).filter(d => d.con === z.n) : [];
    L.sort((a, b) => RANK[a.tool] - RANK[b.tool] || a.m - b.m); const eye = L.filter(d => d.tool === '맨눈'), far = L.filter(d => d.tool !== '맨눈'), n = Math.max(2, 5 - far.length); L = [...eye.slice(0, n), ...far.slice(0, 5 - Math.min(eye.length, n))]; // 맨눈 대상과 망원경 대상을 섞는다
    $('listtitle').textContent = !z ? `${view(S.az)[1]}${DIR8.some(d => d[2] === S.az) ? '쪽' : ''}에서 볼 것` : L.length ? '이 별자리에서 볼 것' : '';
    box.replaceChildren(...L.map(d => {
      const li = document.createElement('li'), b = document.createElement('button'), q = Sky.altaz(d.v); b.type = 'button';
      for (const [tag, t] of [['b', d.n], ['span', d.tool], ['span', `${d.con}, ${Sky.fromN(q.az)}, 고도 ${Sky.sgn(q.alt)}`]]) { const e = document.createElement(tag); e.textContent = t; b.append(e); }
      b.onclick = () => aim(d, st); li.append(b); return li;
    }));
    if (wide && !L.length) {
      const A = all(st, o, see).map(d => Sky.altaz(d.v)), n = v => A.filter(q => q.alt < 80 && Math.abs((q.az - v[2] + 540) % 360 - 180) <= 45).length, v = DIR8.reduce((a, b) => n(b) > n(a) ? b : a), li = document.createElement('li');
      li.append(n(v) ? btn(`이쪽에는 볼 만한 것이 없습니다. ${v[1]}쪽 보기`, null, () => look(v)) : '지금은 볼 만한 천체가 없습니다.'); box.append(li);
    }
  }
  function all(st, o, see) {
    const out = [], ok = v => v[2] > .17 && !Sky.blocked(o, v);
    if (ok(st.moon.v)) out.push({ n: '달', con: st.moon.con, m: st.moon.m, tool: '맨눈', v: st.moon.v });
    for (const p of st.planets) if (ok(p.v)) out.push({ n: p.n, con: p.con, m: p.m, tool: see.need(p.m, '', 0, p.v), v: p.v });
    for (const d of Sky.data.dso) { const v = Sky.rot(st.M, d.v); if (ok(v)) out.push({ n: d.id + (d.n ? ' ' + d.n : ''), con: d.con, m: d.m, tool: see.need(d.m, d.t, d.core, v), v }); }
    for (const s of Sky.data.stars) { if (s.m > 1.7) break; const v = Sky.rot(st.M, s.v); if (s.n && ok(v) && s.m < see.lim(v)) out.push({ n: s.n, con: Sky.data.ids[Astronomy.Constellation((Math.atan2(s.v[1], s.v[0]) / D + 360) % 360 / 15, Math.asin(s.v[2]) / D).symbol], m: s.m + 5, tool: '맨눈', v }); }
    return out.filter(d => d.tool);
  }
  const aim = (d, st) => { S.zoom = { kind: 'obj', n: d.n, c: Sky.unrot(st.M, d.v), fov: 25 }; S.level = 'finder'; change(); $('stage').scrollIntoView({ block: 'nearest' }); };
  const aimFig = id => { const f = Sky.data.figs[id]; if (!f) return; entered = Date.now(); S.zoom = { kind: 'fig', id, n: Sky.data.ids[id], c: f.c, fov: f.fov }; S.level = 'fig'; change(); };

  // ---- 화면 요소 ----
  const btn = (t, on, fn, off) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (on !== null) b.setAttribute('aria-pressed', on); b.disabled = !!off; b.onclick = fn; return b; };
  const fill = (el, list) => { const i = [...el.children].indexOf(document.activeElement); el.replaceChildren(...list); if (i >= 0) el.children[i]?.focus(); };
  function ui() {
    const act = document.activeElement;
    for (const k of ['lat', 'lon', 'date', 'time', 'bortle', 'lim', 'scopeMm', 'focal', 'ep', 'afov', 'finMm', 'finF', 'finEp', 'finAf', 'finder', 'flip', 'step']) if ($(k) !== act) $(k).value = S[k];
    for (const k of ['mag', 'grid', 'bayer']) $(k).checked = S[k];
    const d = ready ? decl() : 0; if ($('az') !== act) $('az').value = norm(S.az - (S.mag ? d : 0));
    $('magtxt').textContent = `나침반 값(자북)으로 입력${ready ? `: 정북과 ${Math.abs(d).toFixed(0)}° 차이 보정` : ''}`;
$('preset').value = S.spot ? '@' + S.spot : S.place ? PLACES.findIndex(p => p[0] === S.place) : -1;
    const b0 = base(), hm = m => b0 === null ? '' : local(new Date(b0 + m * 6e4)).hm;
    $('count').replaceChildren(...Array.from({ length: 11 }, (_, i) => new Option(hm(i * S.step) + (i ? ` (${Sky.offText(i * S.step)})` : ''), i))); $('count').value = S.count; S.at = Math.min(S.at, +S.count);
    fill($('times'), offs().map((m, i) => { const b = btn(hm(m), i === S.at, () => { S.at = i; change(); }), g = ready && b0 !== null && rate(b0 + m * 6e4); if (g) { const e = document.createElement('small'); e.textContent = g.dark ? g.g : '밝음'; b.append(e); } return b; })); forecast();
    const pap = paperOn(), D8 = DIR8.some(v => v[2] === S.az), names = { T: '시간표', Z: '전천' };
    fill($('dirs'), [...[...ORDER.map(k => DIR8.find(v => v[0] === k)), ...(pap ? Sky.DIRS.slice(0, 2) : [])].map(v => btn(names[v[0]] || v[1], pap ? S.v === v[0] : v[2] === S.az, () => look(v))), ...(D8 ? [] : [btn(S.az + '°', pap ? S.v === 'A' : true, () => look(view(S.az)))]), ...(pap && ready ? S.figs.map(id => btn(Sky.data.ids[id], S.v === '*' + id, () => { S.v = '*' + id; change(); })) : [])]);
    $('dirs').classList.toggle('map', !pap); $('zoombox').hidden = !S.zoom;
    const fin = S.level === 'finder', tel = fin && S.finder === 'telrad', op = ready ? opts() : null; $('gear').hidden = !S.zoom || S.level === 'fig'; $('gfin').hidden = !fin || tel; $('gtype').hidden = !fin; $('gtel').hidden = fin;
    if (op) $('gsum').textContent = tel ? '텔라드: 등배, 원 4°·2°·0.5°' : `${+power(S.level).toFixed(1)}배, 실제 시야 ${fin ? op.finder : op.eye.toFixed(2)}°`;
    for (const k of ['h', 'v']) $('turn' + k).setAttribute('aria-pressed', (S.turn[S.level] || '').includes(k)); $('listbox').hidden = pap; $('pager').classList.toggle('m', !pap);
    for (const e of ['prevp', 'nextp', 'pageno']) $(e).hidden = !pap;
    $('mpaper').setAttribute('aria-pressed', S.mode === 'paper'); $('mmap').setAttribute('aria-pressed', S.mode === 'map'); root.classList.toggle('pap', pap); $('big').setAttribute('aria-pressed', root.classList.contains('zoomed'));
    if (S.zoom) fill($('levels'), [btn('돌아가기', null, () => { S.zoom = null; change(); }), ...[['fig', '별자리'], ['finder', '파인더'], ['eye', '망원경']].map(([k, t]) => btn(t, S.level === k, () => { S.level = k; change(); }))]);
    $('cv').classList.toggle('free', !!S.zoom); $('cutrow').hidden = pap; $('count2').hidden = pap || !!S.zoom; $('cntdir').textContent = `${view(S.az)[1]}${D8 ? '쪽' : ''}`; $('nomask').hidden = !S.masks[maskKey()]; $('times').hidden = !pap;
    const tog = k => () => { S.pages = S.pages.includes(k) ? S.pages.filter(x => x !== k) : [...S.pages, k]; change(); };
    fill($('pages'), [...Sky.DIRS.map(v => btn(names[v[0]] || v[1], S.pages.includes(v[0]), tog(v[0]))), ...(D8 ? [] : [btn(S.az + '°', S.pages.includes('A'), tog('A'))])]);
    if (ready) fill($('figs'), S.figs.map(id => btn(Sky.data.ids[id] + ' 빼기', null, () => { S.figs = S.figs.filter(x => x !== id); if (S.v === '*' + id) S.v = 'T'; change(); })));
    for (const b of ['white', 'black']) $(b).setAttribute('aria-pressed', S.bg === b);
    $('red').setAttribute('aria-pressed', S.red); document.documentElement.classList.toggle('red', S.red);
    const J = ready && b0 !== null ? jobs() : [], n = J.length, pi = n && pap ? where(J) : -1; $('pageno').textContent = pi < 0 ? '인쇄 목록에 없음' : `${pi + 1} / ${n}`; const no = busy || !n || n > MAX;
    if (!busy) { $('print').textContent = n > MAX ? `${MAX}장까지 가능` : `전체 인쇄 (${n}장)`; } $('one').disabled = busy || !ready || b0 === null; $('print').disabled = $('pdf').disabled = no;
  }
  function change() { $('err').textContent = ''; const own = S.saved.find(p => p.n === S.spot); if (own) own.bortle = S.bortle; ui(); queue(); if (ready) weather(); try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(S).filter(([k]) => !SKIP.includes(k))))); } catch { } }

  // ---- 지도 조작: 별자리를 누르면 확대한다. 기본 지도는 꾹 누를 때만 좌우로, 확대 화면은 끄는 대로 움직인다 ----
  // 0.4초 누르고 있으면 좌우로만 돌릴 수 있다. 그 전에 움직이면 화면 넘기기로 본다
  const release = () => { if (!hold) return; clearTimeout(hold.t); if (hold.on) { if (S.zoom) { const c = S.zoom.c, id = Astronomy.Constellation((Math.atan2(c[1], c[0]) / D + 360) % 360 / 15, Math.asin(c[2]) / D).symbol; S.zoom.n = Sky.data.ids[id]; } else S.v = view(S.az)[0]; $('stage').classList.remove('hold'); change(); } hold = null; };
  $('cv').onpointerdown = e => {
    held = false; if (hold || !P || paperOn() || !e.isPrimary || e.button) return;
    if (S.zoom) { hold = { x: e.clientX, y: e.clientY, P, M: hits.M, on: false }; return; } // 확대 화면은 바로 끌 수 있다
    hold = { x: e.clientX, y: e.clientY, az: S.az, on: false, t: setTimeout(() => { hold.on = held = true; $('stage').classList.add('hold'); try { $('cv').setPointerCapture(e.pointerId); navigator.vibrate?.(15); } catch { } }, 400) };
  };
  $('cv').onpointermove = e => {
    if (!hold || !e.isPrimary) return; const dx = e.clientX - hold.x;
    if (S.zoom) {
      const dy = e.clientY - hold.y, p = hold.P; if (!p) return; if (!hold.on) { if (Math.hypot(dx, dy) < 7) return; hold.on = held = true; try { $('cv').setPointerCapture(e.pointerId); } catch { } }
      const f = p.inv(p.cx - dx / p.k, p.cy - dy / p.k); if (f[2] > 0) { S.zoom = { ...S.zoom, c: Sky.unrot(hold.M, f) }; queue(); } return;
    }
    if (!hold.on) { if (Math.hypot(dx, e.clientY - hold.y) > 9) { release(); held = true; } return; }
    S.az = norm(hold.az - dx / P.k / P.deg / Math.cos(P.alt * D)); S.v = view(S.az)[0]; queue();
  };
  const setCut = v => { if (S.zoom) S.cut[S.level] = v; else { S.fit = Sky.calib(moment(S.at * S.step), opts(), Math.max(.1, v), 1); $('cntmsg').textContent = ''; } if (S.zoom && !S.show.hid) S.show = { ...S.show, hid: 1 }; queue(); };
  $('cut').oninput = e => setCut(+e.target.value);
  for (const [id, d] of [['cutdn', -.2], ['cutup', .2]]) $(id).onclick = () => { const m = $('cut'); setCut(Math.max(+m.min, Math.min(+m.max, +(+m.value + d).toFixed(1)))); };
  for (const k of ['h', 'v']) $('turn' + k).onclick = () => { const t = S.turn[S.level] || ''; S.turn = { ...S.turn, [S.level]: ['h', 'v'].filter(x => t.includes(x) !== (x === k)).join('') }; change(); };
  $('cutauto').onclick = () => { if (S.zoom) delete S.cut[S.level]; else { S.fit = null; $('cntmsg').textContent = ''; } queue(); };
  $('count2').ontoggle = queue;
  $('cntform').onsubmit = e => {
    e.preventDefault(); if (!ready || cur === null) return; const n = Math.round(+$('cnt').value), say = t => { $('cntmsg').textContent = t; }; if (!(n >= 1)) return say('1개 이상 넣어 주세요.');
    const st = moment(S.at * S.step); if (st.sunAlt > -6) return say('아직 밝아서 맞출 수 없습니다. 어두워진 시각으로 바꿔 주세요.');
    const t = Sky.tally(st, opts(), S.az, n); if (!t.most) return say('이 구역은 모두 가려져 있습니다. 다른 방향을 고르세요.'); $('cnt').blur(); const lim = Math.max(.1, +Math.min(6.5, t.at).toFixed(1)); S.fit = Sky.calib(st, opts(), lim, 1); change();
    say(n > t.most ? `이 구역에서 맨눈으로 볼 수 있는 별은 많아야 ${t.most}개쯤입니다. 가장 어두운 하늘로 맞췄습니다.` : `맨눈 한계 약 ${lim.toFixed(1)}등급으로 맞췄습니다. 오차 범위 약 ${t.lo.toFixed(1)}~${Math.min(6.5, t.hi).toFixed(1)}등급.`);
  };
  $('cv').onpointerup = $('cv').onpointercancel = release;
  $('cv').addEventListener('touchmove', e => { if (hold?.on || (S.zoom && !paperOn() && e.touches.length === 1)) e.preventDefault(); }, { passive: false });
  $('cv').oncontextmenu = e => { if (!paperOn()) e.preventDefault(); };
  $('cv').onclick = e => {
    if (held) { held = false; return; } if (!hits || !ready) return;
    // 확대 화면: 두 번 누르면 천록 성도로, 한 번이면 잠시 기다렸다가 그 자리를 고른다
    if (S.zoom && !e.late) { if (Date.now() - entered < 350) return; if (tap2) { clearTimeout(tap2); tap2 = 0; S.zoom = null; change(); return; } const q = { clientX: e.clientX, clientY: e.clientY, late: true }; tap2 = setTimeout(() => { tap2 = 0; if (S.zoom) $('cv').onclick(q); }, 300); return; } const r = $('cv').getBoundingClientRect(), k = paperOn() ? r.width / 210 : P.k, x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k, H = hits;
    if (!H.P.inside(x, y)) return;
    if (S.zoom) { const near = H.list.map(d => [Math.hypot(d.x - x, d.y - y), d]).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] < 5) return aim(near[1], H.st); if (S.level !== 'fig') return; }
    const name = H.names.find(({ box: b }) => x > b[0] - 1.5 && x < b[2] + 1.5 && y > b[1] - 2 && y < b[3] + 2); if (name) return aimFig(name.id);
    // 이름이 아니면 가장 가까운 별자리선, 그것도 없으면 그 자리가 속한 별자리
    let id = null, best = 5; for (const [q, a, b] of H.segs) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); if (d < best) { best = d; id = q; } }
    const v = H.P.inv(x, y); if (v[2] < 0) return;
    if (!id) { const s = Sky.unrot(H.M, v); id = Astronomy.Constellation((Math.atan2(s[1], s[0]) / D + 360) % 360 / 15, Math.asin(s[2]) / D).symbol; }
    if (id !== S.zoom?.id) aimFig(id);
  };

  // ---- 가려진 지평선: 설정 안의 파노라마에서 윗선을 그린다 ----
  const TOP = 50, GY = 22; let pen0 = null;
  function strip() {
    const c = $('hz'), w = c.clientWidth, h = c.clientHeight; if (!w) return; const q = Math.min(3, devicePixelRatio || 1), g = c.getContext('2d'), css = getComputedStyle(root), V = n => css.getPropertyValue(n), M = S.masks[maskKey()], H = h - GY, Y = a => H * (1 - a / TOP), X = a => a / 360 * w;
    c.width = w * q; c.height = h * q; g.scale(q, q); g.font = '13px Sheet, sans-serif'; g.lineWidth = 1; g.strokeStyle = V('--line'); g.fillStyle = V('--soft');
    for (let a = 10; a < TOP; a += 10) { g.beginPath(); g.moveTo(0, Y(a)); g.lineTo(w, Y(a)); g.stroke(); }
    if (M) { g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= 72; i++) g.lineTo(X(i * 5), Y(Math.min(TOP, M[i % 72]))); g.lineTo(w, H); g.globalAlpha = .55; g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = V('--soft'); for (let a = 45; a < 360; a += 45) { g.globalAlpha = a % 90 ? .45 : .9; g.beginPath(); g.moveTo(X(a), 0); g.lineTo(X(a), H); g.stroke(); } g.globalAlpha = 1; g.fillStyle = V('--ink'); for (let a = 10; a <= TOP; a += 10) g.fillText(a + '°', 4, a === TOP ? 13 : Y(a) - 3);
    g.beginPath(); g.moveTo(0, H); g.lineTo(w, H); g.stroke(); g.fillStyle = V('--ink');
    for (let a = 0; a <= 360; a += 45) { const t = Sky.compass(a), m = g.measureText(t).width; g.fillText(t, Math.max(0, Math.min(w - m, X(a) - m / 2)), h - 4); }
  }
  function ink(e) {
    const c = $('hz'), r = c.getBoundingClientRect(), H = r.height - GY, i = Math.max(0, Math.min(72, Math.round((e.clientX - r.left) / r.width * 72))), a = Math.min(TOP, Math.round((1 - (e.clientY - r.top) / H) * TOP)), h = a < 3 ? 0 : a, M = S.masks[maskKey()] ||= Array(72).fill(0), l = pen0.i ?? i, n = Math.abs(i - l);
    for (let s = n ? 1 : 0; s <= n; s++) M[(l + Math.sign(i - l) * s) % 72] = n ? Math.round(pen0.h + (h - pen0.h) * s / n) : h;
    pen0 = { i, h }; if (M.every(x => !x)) delete S.masks[maskKey()]; queue();
  }
  $('hz').onpointerdown = e => { pen0 = {}; try { $('hz').setPointerCapture(e.pointerId); } catch { } ink(e); };
  $('hz').onpointermove = e => { if (pen0) ink(e); };
  $('hz').onpointerup = $('hz').onpointercancel = () => { if (pen0) { pen0 = null; change(); } };
  // ---- 저장한 장소: 좌표, 하늘 어두움, 가려진 범위를 이름으로 묶어 이 기기에 둔다 ----
  function visit(n) { const p = S.saved.find(q => q.n === n); if (!p) return; moved(); S.spot = S.place = p.n; [S.lat, S.lon, S.bortle] = [p.lat, p.lon, p.bortle]; spots(); change(); }
  let sure = '';
  function spots() {
    const o = PLACES.map((p, i) => new Option(p[0], i)); $('preset').replaceChildren(...S.saved.map(p => new Option(p.n, '@' + p.n)), ...o, new Option('좌표 직접 입력', -1));
    $('spots').replaceChildren(...S.saved.map(p => { const li = document.createElement('li'); li.append(btn(p.n, S.spot === p.n, () => visit(p.n)), btn(sure === p.n ? '정말 삭제' : '삭제', null, () => {
      if (sure !== p.n) { sure = p.n; return spots(); } sure = ''; S.saved = S.saved.filter(q => q !== p);
      if (S.spot === p.n) { S.spot = S.place = ''; if (S.masks['@' + p.n]) S.masks[maskKey()] = S.masks['@' + p.n]; } delete S.masks['@' + p.n]; $('spotmsg').textContent = `"${p.n}" 삭제함`; spots(); change();
    })); return li; }));
    $('preset').value = S.spot ? '@' + S.spot : S.place ? PLACES.findIndex(p => p[0] === S.place) : -1;
  }
  $('save1').onsubmit = e => {
    e.preventDefault(); const n = $('spotname').value.trim(); if (!n) { $('spotmsg').textContent = '이름을 넣어 주세요.'; $('spotname').focus(); return; }
    const m = S.masks[maskKey()], old = S.saved.some(p => p.n === n); S.saved = [...S.saved.filter(p => p.n !== n), { n, lat: S.lat, lon: S.lon, bortle: S.bortle }];
    if (m) S.masks['@' + n] = [...m]; else delete S.masks['@' + n]; S.spot = S.place = n; sure = ''; $('spotname').value = ''; $('spotname').blur(); spots(); change();
    let ok = false; try { ok = JSON.parse(localStorage.getItem(KEY)).saved.some(p => p.n === n); } catch { }
    $('spotmsg').textContent = ok ? `"${n}" ${old ? '덮어씀' : '저장함'}. 이 장소에서 다시 그리면 자동으로 바뀝니다.` : '이 브라우저에서는 저장되지 않습니다. 개인정보 보호 모드인지 확인해 주세요.';
  };
  $('nomask').onclick = () => { delete S.masks[maskKey()]; change(); };
  $('cv').onkeydown = e => { const d = { ArrowLeft: -15, ArrowRight: 15 }[e.key]; if (!d || S.zoom) return; e.preventDefault(); if (paperOn()) turnPage(Math.sign(d)); else look(view(norm(S.az + d))); };

  // ---- 인쇄 ----
  const jobs = () => {
    const V = Sky.DIRS.filter(v => S.pages.includes(v[0]) && v[0] !== 'T'); if (S.pages.includes('A') && !DIR8.some(v => v[2] === S.az)) V.push(view(S.az));
    return [...(S.pages.includes('T') ? [[0, Sky.DIRS[0]]] : []), ...offs().flatMap((_, k) => V.map(v => [k, v])), ...S.figs.map(id => [0, ['*' + id, Sky.data.ids[id], null]])];
  };
  const say = t => { $('msg').textContent = t; };
  async function run(label, fn, only) {
    if (busy) return; busy = true; ui(); say('');
    try { if (S.figs.length && !Sky.data.deep) Sky.loadDeep(await (await fetch('deep.bin')).arrayBuffer()); cur = base(); await fn(only ? [[S.at, cview()]] : jobs(), offs().map(moment), { ...opts(), grades: grades() }, S.step, (i, n) => { $(label).textContent = `준비 중 ${i} / ${n}`; }); }
    catch (e) { console.error(e); say('만들지 못했습니다. 다시 눌러 주세요.'); }
    busy = false; $('pdf').textContent = 'PDF 저장'; $('one').textContent = '이 장만 인쇄'; ui();
  }
  const toPrinter = async (J, sts, o, step, tick) => {
    const box = $('sheets'), cv = document.createElement('canvas'), theme = S.bg; for (const i of box.children) URL.revokeObjectURL(i.src); box.replaceChildren(); cv.width = 2480; cv.height = 3508;
    for (const [i, [k, v]] of J.entries()) {
      tick(i + 1, J.length); Sky.sheet(Sky.canvasPen(cv.getContext('2d'), 2480 / 210, theme), sts, k, v, o, step, i + 1, J.length);
      const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')); if (!blob) throw new Error('png');
      const im = new Image(); im.alt = ''; await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = URL.createObjectURL(blob); box.append(im); });
    }
    cv.width = cv.height = 0; say('용지 A4, 여백 없음, 배율 100%를 고르세요.'); window.print();
  };
  $('print').onclick = () => run('print', toPrinter); $('one').onclick = () => { if (S.zoom) { S.v = S.zoom.kind === 'fig' ? '*' + S.zoom.id : view(S.az)[0]; } run('one', toPrinter, true); };
  $('pdf').onclick = () => run('pdf', async (J, sts, o, step, tick) => {
    if (!window.jspdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.body.append(s); });
    fonts ??= await Promise.all(['sheet-r.ttf', 'sheet-b.ttf'].map(async u => { const a = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }));
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true }), dark = S.bg === 'black', name = `천록성도_${S.date}_${S.time.replace(':', '')}.pdf`;
    fonts.forEach((f, i) => { doc.addFileToVFS(`s${i}.ttf`, f); doc.addFont(`s${i}.ttf`, 'Sheet', i ? 'bold' : 'normal'); });
    const pen = Sky.pdfPen(doc, Sky.canvasPen(document.createElement('canvas').getContext('2d'), 1), dark);
    for (const [i, [k, v]] of J.entries()) { if (i) doc.addPage(); tick(i + 1, J.length); Sky.sheet(pen, sts, k, v, o, step, i + 1, J.length); await new Promise(r => setTimeout(r)); }
    const a = document.createElement('a'), u = URL.createObjectURL(doc.output('blob')); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); say('PDF를 저장했습니다. A4, 배율 100%로 인쇄하세요.');
  });

  // ---- 입력 ----
  
  $('bortle').append(...BORTLE.slice(1).map((t, i) => new Option(t, i + 1)));
  // 도시 인구와 거리로 어림한 광해(Walker 법칙 꼴). 한국 안에서만 쓴다
  let lights = null;
  function guess() {
    S.guess = false; if (!lights || S.lat < 33 || S.lat > 38.7 || S.lon < 124 || S.lon > 131.5) return;
    let b = 0; for (const [la, lo, p] of lights) { const d = 111.2 * Math.hypot(la - S.lat, (lo - S.lon) * Math.cos(S.lat * D)), r = Math.max(8, Math.sqrt(p * 1000 / Math.PI / 4000)); if (d < 250) b += 10 * p * Math.pow(d * d + r * r, -1.25); }
    const q = 22 - 2.5 * Math.log10(1 + b); S.bortle = Sky.SQM.reduce((m, v, i) => i && Math.abs(v - q) < Math.abs(Sky.SQM[m] - q) ? i : m, 1); S.guess = true;
  }
  const moved = () => { S.fit = null; S.guess = false; $('cntmsg').textContent = ''; S.gps = false; S.spot = ''; $('spotmsg').textContent = ''; spots(); };
  $('preset').onchange = e => { if (e.target.value[0] === '@') return visit(e.target.value.slice(1)); const p = PLACES[e.target.value]; moved(); if (p) [S.place, S.lat, S.lon, S.bortle] = p; else S.place = ''; change(); if (!p) $('lat').focus(); };
  // 지도 앱에서 복사한 "위도, 경도"를 어느 칸에 붙여도 된다
  for (const k of ['lat', 'lon']) $(k).onchange = e => {
    const t = e.target.value, two = coord(t), c = two || coord(k === 'lat' ? t + ',' + S.lon : S.lat + ',' + t); $(k).setAttribute('aria-invalid', !c);
    if (!c) { $('err').textContent = k === 'lat' ? '위도를 다시 확인해 주세요. 예: 37.4563' : '경도를 다시 확인해 주세요. 예: 126.7052'; return; }
    [S.lat, S.lon] = c.map(x => +x.toFixed(5)); S.place = ''; moved(); guess(); change(); if (two) $('lat').value = S.lat, $('lon').value = S.lon;
  };
  $('gps').onclick = () => { if (!navigator.geolocation) { $('err').textContent = '이 기기에서는 위치를 읽을 수 없습니다.'; return; } seek = true; $('capl').textContent = '찾는 중'; navigator.geolocation.getCurrentPosition(p => { seek = false; S.lat = +p.coords.latitude.toFixed(4); S.lon = +p.coords.longitude.toFixed(4); S.place = ''; moved(); guess(); S.gps = true; change(); }, () => { seek = false; ui(); queue(); $('err').textContent = '위치를 읽지 못했습니다. 위치 권한을 허용하거나 좌표를 직접 넣어 주세요.'; }, { enableHighAccuracy: true, timeout: 15000 }); };
  for (const k of ['date', 'time']) $(k).onchange = e => { live = false; S[k] = e.target.value; change(); };
  $('now').onclick = follow; $('prevh').onclick = () => nudge(-60); $('nexth').onclick = () => nudge(60); const tick = () => { if (live && ready && !busy && !S.at && !document.hidden) follow(); }; setInterval(tick, 6e4); document.addEventListener('visibilitychange', tick);
  for (const k of ['bortle', 'lim', 'finder', 'flip', 'step', 'count', 'scopeMm', 'focal', 'ep', 'afov', 'finMm', 'finF', 'finEp', 'finAf']) $(k).onchange = e => { S[k] = ['lim', 'finder', 'flip'].includes(k) ? e.target.value : +e.target.value; change(); };
  for (const k of ['mag', 'grid', 'bayer']) $(k).onchange = e => { S[k] = e.target.checked; change(); };
  $('az').oninput = e => { const v = parseFloat(e.target.value); if (v >= 0 && v <= 360) { S.az = norm(v + (S.mag ? decl() : 0)); look(view(S.az)); } };
  $('red').onclick = () => { S.red = !S.red; change(); };
  for (const b of ['white', 'black']) $(b).onclick = () => { S.bg = b; change(); };
  $('mpaper').onclick = () => { S.mode = 'paper'; S.zoom = null; $('count2').open = false; S.v = S.v[0] === '*' ? S.v : S.v === 'T' || S.v === 'Z' ? S.v : view(S.az)[0]; change(); };
  $('mmap').onclick = () => { S.mode = 'map'; if (S.at) { live = false; setTime(base() + S.at * S.step * 6e4); S.at = 0; } if (S.v[0] === '*') aimFig(S.v.slice(1)); else change(); };
  $('prevp').onclick = () => turnPage(-1); $('nextp').onclick = () => turnPage(1);
  // 전체 화면: 지원하지 않는 기기(아이폰)에서는 창을 가득 채운다
  const full = on => { root.classList.toggle('full', on); root.classList.remove('zoomed'); if (on) document.documentElement.requestFullscreen?.().catch(() => { }); else if (document.fullscreenElement) document.exitFullscreen(); ui(); queue(); };
  $('full').onclick = () => { full(true); $('close').focus(); }; $('close').onclick = () => { full(false); $('full').focus(); };
  $('big').onclick = () => { root.classList.toggle('zoomed'); ui(); queue(); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('full')) full(false); });
  addEventListener('keydown', e => { if (!root.classList.contains('full')) return; if (e.key === 'Escape') full(false); const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && paperOn() && document.activeElement !== $('cv')) turnPage(d); });
  $('addfig').onchange = e => { const id = e.target.value; if (id && !S.figs.includes(id)) S.figs.push(id); e.target.value = ''; if (id && S.mode === 'paper') { S.v = '*' + id; S.zoom = null; } change(); };
  // 휴대폰 나침반: 한 번 읽어 방위각을 채운다
  $('compass').onclick = async () => {
    const b = $('cmpl'), fail = t => { b.textContent = '눌러서 방향 맞추기'; $('err').textContent = t; };
    try { if (window.DeviceOrientationEvent?.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return fail('나침반 권한이 필요합니다. 방위각을 직접 넣어도 됩니다.'); } catch { return fail('나침반을 읽을 수 없습니다. 방위각을 직접 넣어 주세요.'); }
    b.textContent = '읽는 중'; const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; let n = 0, x = 0, y = 0;
    const done = ok => { removeEventListener(type, f); clearTimeout(t); if (!ok) return fail('나침반을 읽을 수 없습니다. 방위각을 직접 넣어 주세요.'); b.textContent = '눌러서 방향 맞추기'; S.az = norm(Math.atan2(y, x) / D + decl()); look(view(S.az)); };
    const f = e => {
      let h = e.webkitCompassHeading;
      if (h === undefined) { if (!e.absolute || e.alpha === null) return; // 화면 뒤쪽이 향하는 방위(W3C 예제 식)
        const A = e.alpha * D, B = e.beta * D, G = e.gamma * D, vx = -Math.cos(A) * Math.sin(G) - Math.sin(A) * Math.sin(B) * Math.cos(G), vy = -Math.sin(A) * Math.sin(G) + Math.cos(A) * Math.sin(B) * Math.cos(G);
        h = Math.abs(e.beta) < 25 ? 360 - e.alpha : Math.atan2(vx, vy) / D; }
      x += Math.cos(h * D); y += Math.sin(h * D); if (++n >= 12) done(true);
    };
    const t = setTimeout(() => done(n > 0), 4000); addEventListener(type, f);
  };
  const ro = new ResizeObserver(queue); ro.observe($('stage')); ro.observe($('hz'));

  (async () => {
    try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in o) if (k in S) S[k] = o[k]; S.show = { ...show0, ...S.show }; if (S.finder !== 'telrad') S.finder = 'scope'; } catch { }
    spots(); S.date = today(); S.v = view(S.az)[0]; $('setbox').open = !NARROW.matches;  ui();
    try {
      const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
      const [a, b, d] = await Promise.all([get('stars.json?v=27'), get('sky.json?v=27'), get('decl.json'),  document.fonts.load('400 20px Sheet', '별α'), document.fonts.load('700 20px Sheet', '별')]);
      Sky.load(a, b, d); ready = true; get('lights.json').then(l => { lights = l; if (!S.place && !S.spot) { guess(); change(); } }).catch(() => { });
      $('addfig').append(new Option('고르기', ''), ...Object.keys(Sky.data.figs).map(id => new Option(Sky.data.ids[id], id)).sort((x, y) => x.text.localeCompare(y.text, 'ko'))); follow();
    } catch (e) { console.error(e); $('err').textContent = '별 자료를 읽지 못했습니다. 새로 고쳐 주세요.'; }
  })();
}
