{
  const $ = id => document.getElementById(id);
  const PLACES = [['인천', 37.4563, 126.7052], ['인천 송도', 37.389, 126.643], ['인천 영종도', 37.49, 126.52], ['인천 강화도', 37.747, 126.488], ['인천 영흥도', 37.26, 126.47], ['서울', 37.5665, 126.978], ['대전', 36.3504, 127.3845], ['대구', 35.8714, 128.6014], ['광주', 35.1595, 126.8526], ['부산', 35.1796, 129.0756], ['강릉', 37.7519, 128.8761], ['제주', 33.4996, 126.5312], ['보현산천문대', 36.1648, 128.9767], ['소백산천문대', 36.9344, 128.4575]];
  const CHECKS = [['lines', '별자리선'], ['cnames', '별자리 이름'], ['snames', '별 이름'], ['bayer', '바이어 기호'], ['mw', '은하수'], ['grid', '고도·방위 격자'], ['ecl', '황도와 적도']];
  const p2 = n => String(n).padStart(2, '0'), KEY = 'skysheet1', MAX = 90;
  const S = { lat: '37.4563', lon: '126.7052', place: '인천', date: '', time: '21:00', tz: 9, step: 60, count: 3, dirs: ['T', 'Z', 'N', 'E', 'S', 'W'], lim: 5.5, dso: 'ngc', bg: 'white', lines: true, cnames: true, snames: true, bayer: true, mw: true, grid: true, ecl: true, view: 'S', at: 0, red: false, big: false };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  let ready = false, busy = false, cur = null, saver = null, fonts = null, raf = 0;

  // 도분초("37 34 00", 37°34′00″)와 십진수를 모두 받는다
  const angle = (s, max) => {
    s = String(s).trim().replace(/[−–]/g, '-');
    const neg = /-|[SWsw]|남|서/.test(s), n = s.match(/\d+(\.\d+)?/g);
    if (!n || n.length > 3 || (n.length > 1 && (+n[1] >= 60 || +(n[2] || 0) >= 60))) return NaN;
    const v = +n[0] + (+n[1] || 0) / 60 + (+n[2] || 0) / 3600;
    return v <= max ? (neg ? -v : v) : NaN;
  };
  const dirsOn = () => Sky.DIRS.filter(d => S.dirs.includes(d[0]));
  const offsets = () => Array.from({ length: +S.count + 1 }, (_, i) => i * S.step);

  function read() {
    const lat = angle(S.lat, 90), lon = angle(S.lon, 180), t = S.date && S.time ? Date.UTC(...S.date.split('-').map((n, i) => i === 1 ? n - 1 : +n), ...S.time.split(':').map(Number)) : NaN;
    const y = +S.date.slice(0, 4), okT = isFinite(t) && y >= 1900 && y <= 2100;
    $('lat').setAttribute('aria-invalid', isNaN(lat)); $('lon').setAttribute('aria-invalid', isNaN(lon)); $('date').setAttribute('aria-invalid', !okT);
    $('err').textContent = isNaN(lat) ? '위도는 −90에서 90 사이로 넣어 주세요. 예: 37.4563 또는 37 27 23' : isNaN(lon) ? '경도는 −180에서 180 사이로 넣어 주세요. 예: 126.7052 또는 126 42 19' : !okT ? '날짜(1900~2100년)와 시각을 넣어 주세요.' : '';
    return isNaN(lat) || isNaN(lon) || !okT ? null : { lat, lon, base: t - S.tz * 36e5 };
  }
  const pages = () => { const n = dirsOn().length, t = S.dirs.includes('T') ? 1 : 0; return t + (n - t) * offsets().length; }; // 시간표는 밤 전체에 한 장
  const moments = (c, o) => o.map(m => Sky.moment(new Date(c.base + m * 6e4), c.lat, c.lon));
  const opts = () => ({ tz: +S.tz, place: S.place.trim(), lim: +S.lim, dso: S.dso, ...Object.fromEntries(CHECKS.map(([k]) => [k, S[k]])) });

  function draw() {
    raf = 0; if (!ready) return;
    const c = read(); cur = c; button(); if (!c) return;
    const cv = $('cv'), w = Math.min(2600, Math.max(600, cv.clientWidth * (devicePixelRatio || 1)));
    cv.width = Math.round(w); cv.height = Math.round(w * 297 / 210);
    const v = Sky.DIRS.find(d => d[0] === S.view), date = new Date(c.base + S.at * S.step * 6e4);
    Sky.sheet(Sky.canvasPen(cv.getContext('2d'), cv.width / 210, S.red ? 'red' : S.bg), moments(c, offsets()), S.at, v, opts(), S.step);
    const L = Sky.local(date, +S.tz); cv.setAttribute('aria-label', `${L.mo}월 ${L.d}일 ${L.hm} ${v[1]} 성도`);
    // 그날 밤 정보: 오전 시각이면 전날 정오부터
    const h = +S.time.slice(0, 2), noon = c.base - ((h + (h < 12 ? 12 : -12)) * 60 + +S.time.slice(3)) * 6e4, n = Sky.night(new Date(noon), c.lat, c.lon), f = d => d ? Sky.local(d, +S.tz).hm : '없음';
    $('night').replaceChildren(...[['일몰', n.set], ['천문박명 끝', n.dusk], ['천문박명 시작', n.dawn], ['일출', n.rise], ['월출', n.moonrise], ['월몰', n.moonset]].map(([a, d]) => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = f(d); li.append(a + ' ', b); return li; }));
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(draw); };

  function button() {
    const n = pages(), b = $('pdf');
    if (busy) return;
    b.textContent = !ready ? '자료 읽는 중' : !n ? '뽑을 방향을 고르세요' : n > MAX ? `${n}장: ${MAX}장까지 가능` : `PDF 저장 (${n}장)`;
    const no = !ready || !cur || !n || n > MAX; b.disabled = no || !saver;
    $('print').disabled = no; $('print').textContent = '바로 인쇄';
  }
  const btn = (t, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', on); b.onclick = fn; return b; };
  function fill(el, list) { // 다시 그려도 키보드 초점을 유지한다
    const i = [...el.children].indexOf(document.activeElement); el.replaceChildren(...list); if (i >= 0) el.children[i]?.focus();
  }
  function ui() {
    for (const k of ['lat', 'lon', 'place', 'date', 'time', 'tz', 'step', 'count', 'lim', 'dso']) if ($(k) !== document.activeElement && $(k).value !== String(S[k])) $(k).value = S[k];
    for (const [k] of CHECKS) $(k).checked = S[k];
    const i = PLACES.findIndex(p => String(p[1]) === S.lat && String(p[2]) === S.lon); $('preset').value = i;
    S.at = Math.min(S.at, +S.count);
    fill($('times'), offsets().map((m, j) => btn(Sky.offText(m), j === S.at, () => { S.at = j; change(); })));
    fill($('views'), Sky.DIRS.map(d => btn(d[1], d[0] === S.view, () => { S.view = d[0]; change(); })));
    fill($('dirs'), Sky.DIRS.map(d => btn(d[1], S.dirs.includes(d[0]), () => { S.dirs = S.dirs.includes(d[0]) ? S.dirs.filter(x => x !== d[0]) : [...S.dirs, d[0]]; change(); })));
    for (const b of ['white', 'black']) $(b).setAttribute('aria-pressed', S.bg === b);
    $('red').setAttribute('aria-pressed', S.red); $('zoom').setAttribute('aria-pressed', S.big); $('paper').classList.toggle('big', S.big);
  }
  function change() {
    ui(); queue();
    const { date, time, at, ...keep } = S; try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { }
    window.claude?.hot?.snapshot?.(() => S);
  }

  // 뽑을 장 목록: [시각 번호, 방향]. 시간표가 맨 앞이다.
  const jobs = () => { const D = dirsOn(); return [...D.filter(d => d[0] === 'T').map(d => [0, d]), ...offsets().flatMap((_, k) => D.filter(d => d[0] !== 'T').map(d => [k, d]))]; };

  // 브라우저 직접 인쇄: 각 장을 300dpi 그림으로 만들어 A4 한 쪽씩 놓는다. 인쇄가 막힌 claude.ai 안에서는 버튼을 숨긴다.
  const canPrint = !window.claude?.use;
  async function print() {
    if (busy || !cur) return; busy = true; const b = $('print'); b.disabled = $('pdf').disabled = true;
    try {
      const box = $('sheets'), sts = moments(cur, offsets()), o = opts(), step = S.step, J = jobs(), cv = document.createElement('canvas');
      for (const i of box.children) URL.revokeObjectURL(i.src); box.replaceChildren();
      cv.width = 2480; cv.height = 3508;
      const ctx = cv.getContext('2d'), theme = S.bg;
      for (const [i, [k, d]] of J.entries()) {
        b.textContent = `준비 중 ${i + 1} / ${J.length}`;
        Sky.sheet(Sky.canvasPen(ctx, 2480 / 210, theme), sts, k, d, o, step, i + 1, J.length);
        const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')); if (!blob) throw new Error('그림 변환');
        const im = new Image(); im.alt = ''; await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = URL.createObjectURL(blob); box.append(im); });
      }
      cv.width = cv.height = 0; $('msg').textContent = '인쇄 창에서 용지 A4, 여백 없음, 배율 100%를 고릅니다.';
      window.print();
    } catch (e) { console.error(e); $('msg').textContent = '인쇄를 준비하지 못했습니다. PDF로 저장해 인쇄해 주세요.'; }
    busy = false; button();
  }

  async function pdf() {
    if (busy || !cur) return; busy = true; const b = $('pdf'), say = t => { $('msg').textContent = t; }; b.disabled = $('print').disabled = true;
    try {
      b.textContent = 'PDF 준비 중';
      if (!window.jspdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = () => no(new Error('PDF 모듈')); document.body.append(s); });
      fonts ??= await Promise.all(['sheet-r.ttf', 'sheet-b.ttf'].map(async u => { const r = await fetch(u); if (!r.ok) throw new Error('글꼴'); const a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }));
      const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
      fonts.forEach((f, i) => { doc.addFileToVFS(`s${i}.ttf`, f); doc.addFont(`s${i}.ttf`, 'Sheet', i ? 'bold' : 'normal'); });
      const pen = Sky.pdfPen(doc, Sky.canvasPen(document.createElement('canvas').getContext('2d'), 1), S.bg === 'black'), o = opts(), c = { ...cur }, J = jobs(), n = J.length, step = S.step, name = `성도_${S.date}_${S.time.replace(':', '')}_${S.bg === 'black' ? '검은바탕' : '흰바탕'}.pdf`;
      let i = 0;
      const sts = moments(c, offsets());
      for (const [k, d] of J) { if (i++) doc.addPage(); Sky.sheet(pen, sts, k, d, o, step, i, n); b.textContent = `그리는 중 ${i} / ${n}`; await new Promise(r => setTimeout(r)); }
      doc.setProperties({ title: '오늘의 밤하늘 성도' });
      await saver(name, doc.output('blob')); say('PDF를 넘겼습니다. A4, 실제 크기(100%)로 인쇄합니다.');
    } catch (e) { console.error(e); say(/declin|denied|cancel|reject/i.test((e?.code || '') + e?.message) ? '저장이 취소되었습니다.' : '저장하지 못했습니다. 다시 눌러 주세요. (' + (e?.message || e?.code || '오류') + ')'); }
    busy = false; button();
  }

  // 고정 화면 요소
  $('preset').append(...PLACES.map((p, i) => new Option(p[0], i)), new Option('직접 입력', -1));
  for (let z = -12; z <= 14; z += .5) $('tz').append(new Option(`UTC${z < 0 ? '−' : '+'}${Math.abs(z)}${z === 9 ? ' (한국)' : ''}`, z));
  for (const z of [5.75, 8.75, 12.75]) $('tz').append(new Option('UTC+' + z, z));
  for (let i = 0; i <= 10; i++) $('count').append(new Option(i ? `${i}번 더` : '기준만', i));
  for (const [k, t] of CHECKS) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.id = k; i.onchange = () => { S[k] = i.checked; change(); }; l.append(i, t); $('chk').append(l); }
  $('preset').onchange = e => { const p = PLACES[e.target.value]; if (p) { S.place = p[0]; S.lat = String(p[1]); S.lon = String(p[2]); S.tz = 9; change(); } else $('lat').focus(); };
  for (const k of ['lat', 'lon']) $(k).oninput = e => {
    const v = e.target.value, two = v.split(/\s*,\s*/); // 지도 앱에서 복사한 "위도, 경도"
    if (two.length === 2 && two[0] && two[1]) { S.lat = two[0].trim(); S.lon = two[1].trim(); $('lat').value = S.lat; $('lon').value = S.lon; } else S[k] = v.trim();
    if (PLACES.some(p => p[0] === S.place)) S.place = ''; change();
  };
  for (const k of ['place', 'date', 'time']) $(k).oninput = e => { S[k] = e.target.value; change(); };
  for (const k of ['tz', 'step', 'count', 'lim']) $(k).onchange = e => { S[k] = +e.target.value; change(); };
  $('dso').onchange = e => { S.dso = e.target.value; change(); };
  $('form').onsubmit = e => e.preventDefault();
  for (const b of ['white', 'black']) $(b).onclick = () => { S.bg = b; S.red = false; change(); };
  $('red').onclick = () => { S.red = !S.red; change(); };
  $('zoom').onclick = () => { S.big = !S.big; change(); };
  $('now').onclick = () => { const L = new Date(Date.now() + S.tz * 36e5).toISOString(); S.date = L.slice(0, 10); S.time = L.slice(11, 16); S.at = 0; change(); };
  $('pdf').onclick = pdf; $('print').onclick = print; $('print').hidden = !canPrint;
  document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { S.dirs = b.dataset.set.split(','); change(); });
  const ro = new ResizeObserver(queue); ro.observe($('paper'));

  const start = async old => {
    try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
    S.date = today(); Object.assign(S, old || {}); ui();
    try {
      const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
      const [a, b] = await Promise.all([get('stars.json'), get('sky.json'), document.fonts.load('400 20px Sheet', '별α'), document.fonts.load('700 20px Sheet', '별')]);
      Sky.load(a, b); ready = true; change();
    } catch (e) { console.error(e); $('err').textContent = '별 자료를 읽지 못했습니다. 페이지를 새로 고쳐 주세요.'; }
  };
  const hot = window.claude?.hot; if (hot?.ready) hot.ready(start); else start(hot?.data);
  if (window.claude?.use) claude.use('downloads').then(d => { if (d) saver = (filename, data) => d.save({ filename, data }); else $('msg').textContent = '이 화면에서는 파일을 저장할 수 없습니다. 로그인한 상태로 페이지를 직접 열어 주세요.'; button(); });
  else { saver = async (n, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = n; a.click(); }; button(); }
}
