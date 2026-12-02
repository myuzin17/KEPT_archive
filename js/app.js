/* KEPT 화면. 데이터는 저장소(S)를 통해 다룬다.
   S는 둘러보기(js/store-demo.js) 또는 로그인한 보관함(js/store-live.js) 중 하나. */
{
  'use strict';

  /* ── 도구 ───────────────────────────── */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePtr = matchMedia('(hover: hover) and (pointer: fine)');
  const narrow = matchMedia('(max-width: 640px)');
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const pad4 = n => String(n).padStart(4, '0');
  const acc = r => 'ARC-' + pad4(r.no);
  const fmtDate = d => d.replace(/-/g, '.');
  const fmtDur = s => {
    if (s == null) return '';
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장소가 없어도 동작 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
  };

  const PLAT = {
    youtube: { name: 'YouTube', kind: '영상', grp: 'yt' },
    shorts: { name: 'YouTube Shorts', kind: '쇼츠', grp: 'sh' },
    reel: { name: 'Instagram 릴스', kind: '릴스', grp: 'ig' },
    instagram: { name: 'Instagram', kind: '게시물', grp: 'ig' },
    web: { name: '웹', kind: '페이지', grp: 'web' }
  };
  const PLAT_OPTS = [['yt', 'YouTube'], ['sh', 'Shorts'], ['ig', 'Instagram'], ['web', '웹']];
  const STAT_OPTS = [['done', '보관됨'], ['part', '부분 분석'], ['work', '분석 중'], ['fail', '실패'], ['book', '북마크']];
  const statGrp = s => ({ COMPLETED: 'done', PARTIAL: 'part', PENDING: 'work', PROCESSING: 'work', FAILED: 'fail', NOT_REQUESTED: 'book' }[s]);
  const isVideo = r => r.platform === 'youtube' || r.platform === 'shorts' || r.platform === 'reel';
  const TONES = ['var(--paper)', 'var(--sage-p)', 'var(--paper-3)'];
  const tone = r => TONES[r.no % 3];

  /* ── 데이터 ─────────────────────────── */
  let S = null, AUTH = null;
  const byId = id => S.records.find(r => r.id === id);
  const colName = id => (S.collections.find(c => c.id === id) || {}).name || '';
  const fail = (e, what) => { console.error(e); toast(`${what}하지 못했어요. ${e && e.message ? e.message : '잠시 뒤 다시 시도해 주세요.'}`); };

  /* ── 상태 ───────────────────────────── */
  const state = {
    view: store.get('pa-view', 'file'),
    shape: store.get('pa-shape', 'disk'),
    scope: 'all', q: '', plat: new Set(), stat: new Set(), fav: false,
    col: null, sort: 'new', openId: null, editing: false, confirm: null, sel: null,
    kpOpen: store.get('kept-kp-open', false), kpAdd: false
  };
  if (!['file', 'visual', 'gallery', 'index'].includes(state.view)) state.view = 'file';

  function results() {
    const q = state.q.trim().toLowerCase();
    let list = S.records.filter(r => {
      if (state.scope === 'bookmark' && r.save !== 'bookmark') return false;
      if (state.scope === 'archive' && r.save !== 'archive') return false;
      if (state.scope === 'collections') {
        if (state.col === '__none' && r.cols.length) return false;
        if (state.col && state.col !== '__none' && !r.cols.includes(state.col)) return false;
      }
      if (state.plat.size && !state.plat.has(PLAT[r.platform].grp)) return false;
      if (state.stat.size && !state.stat.has(statGrp(r.status))) return false;
      if (state.fav && !r.fav) return false;
      if (q) {
        const hay = [r.title, r.one, r.sum, r.author, r.note, acc(r), PLAT[r.platform].name, ...(r.tags || []), ...r.cols.map(colName), ...(r.points || []).map(p => p[1] + ' ' + p[2]), ...(r.mine || []).map(p => p[1] + ' ' + p[2])].join(' ').toLowerCase();
        if (!q.split(/\s+/).every(w => hay.includes(w.replace(/^#/, '')))) return false;
      }
      return true;
    });
    const s = state.sort;
    list.sort((a, b) => s === 'title' ? a.title.localeCompare(b.title, 'ko')
      : s === 'old' ? (a.date.localeCompare(b.date) || a.no - b.no)
      : (b.date.localeCompare(a.date) || b.no - a.no));
    return list;
  }
  const filtersActive = () => !!(state.q || state.plat.size || state.stat.size || state.fav || state.scope !== 'all');

  /* ── 공통 조각 ───────────────────────── */
  function statusText(r, small) {
    switch (r.status) {
      case 'NOT_REQUESTED': return `<span class="scrap">BOOKMARK</span>`;
      case 'PENDING': return `<span class="st st-wait">PENDING</span>`;
      case 'PROCESSING': return `<span class="st st-wait">PROCESSING</span>`;
      case 'FAILED': return `<span class="st st-fail">FAILED</span>`;
      case 'PARTIAL': return small ? `<span class="st st-part">PARTIAL</span>` : `<span class="st-mark part">PARTIAL</span>`;
      default: return small ? '' : `<span class="st-mark">ARCHIVED</span>`;
    }
  }
  const coverImg = r => `<img src="${coverFor(r).url}" alt="" decoding="async">`;
  const label = r => `${acc(r)}, ${r.title}, ${PLAT[r.platform].name}, ${({ COMPLETED: '보관됨', PARTIAL: '부분 분석', PENDING: '분석 대기', PROCESSING: '분석 중', FAILED: '분석 실패', NOT_REQUESTED: '북마크' })[r.status]}${r.fav ? ', 즐겨찾기' : ''}`;
  const choseong = ch => {
    const c = ch.charCodeAt(0);
    if (c >= 0xAC00 && c <= 0xD7A3) return 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor((c - 0xAC00) / 588)].replace('ㄲ', 'ㄱ').replace('ㄸ', 'ㄷ').replace('ㅃ', 'ㅂ').replace('ㅆ', 'ㅅ').replace('ㅉ', 'ㅈ');
    return /[a-z]/i.test(ch) ? 'A–Z' : '0–9';
  };
  function highlight(text) {
    const t = esc(text);
    const words = state.q.trim().split(/\s+/).filter(w => w.length > 0).map(w => w.replace(/^#/, ''));
    if (!words.length) return t;
    const re = new RegExp('(' + words.map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return t.replace(re, '<mark>$1</mark>');
  }

  /* ── File View ──────────────────────── */
  const cssNum = v => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v));
  function fdInner(r) {
    const meta = `${PLAT[r.platform].name}${r.dur ? ' ' + fmtDur(r.dur) : ''}`;
    return `<span class="fd-tab">${pad4(r.no)}</span>
      <span class="fd-spine"><span class="fd-sp">${esc(r.title)}</span>
      <span class="fd-st">${r.fav ? '<span class="fav" aria-hidden="true">★</span>' : ''}${statusText(r, true)}</span></span>
      <span class="fd-face"><span class="cv">${coverImg(r)}</span><h3>${esc(r.title)}</h3>
        <span class="meta"><span>${esc(meta)}</span>${statusText(r)}</span></span>`;
  }
  function viewFile(list) {
    const step = cssNum('--step'), fw = cssNum('--fw');
    const groups = [];
    list.forEach(r => {
      const k = state.sort === 'title' ? choseong(r.title.trim().charAt(0)) : r.date.slice(0, 7);
      let g = groups[groups.length - 1];
      if (!g || g.k !== k) groups.push(g = { k, items: [] });
      g.items.push(r);
    });
    const reveal = fw - step + 10;
    return groups.map(g => {
      const title = state.sort === 'title' ? g.k : `${g.k.slice(0, 4)}년 ${parseInt(g.k.slice(5), 10)}월`;
      const w = (g.items.length - 1) * step + fw + reveal;
      return `<section class="shelf"><div class="shelf-h"><h2>${title}</h2><span>기록 ${g.items.length}건</span></div>
        <div class="rack-wrap"><div class="rack" style="width:${w}px">${g.items.map((r, i) =>
          `<button type="button" class="fd fl" data-id="${r.id}" data-open="${r.id}" data-i="${i}" aria-label="${esc(label(r))}"
            style="left:${i * step}px;height:${198 + (r.no * 37 % 5) * 9}px;z-index:${i + 1};--c:${tone(r)}">${fdInner(r)}</button>`).join('')}</div></div></section>`;
    }).join('');
  }
  function spreadRack(rack, idx) {
    const step = cssNum('--step'), fw = cssNum('--fw');
    const reveal = fw - step + 10;
    rack.dataset.open = idx;
    $$('.fd', rack).forEach((el, j) => {
      el.classList.toggle('open', j === idx);
      el.style.transform = j < idx ? '' : j === idx ? 'translateY(-30px)' : `translateX(${reveal}px)`;
    });
  }
  function closeRack(rack) {
    delete rack.dataset.open;
    $$('.fd', rack).forEach(el => { el.style.transform = ''; el.classList.remove('open'); });
  }

  /* ── Visual View ────────────────────── */
  const SHAPES = [['disk', '원'], ['heart', '하트'], ['star', '별'], ['ring', '고리']];
  const STAR = (() => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.46 : 1.04; p.push([Math.cos(a) * rr, Math.sin(a) * rr + 0.06]); } return p; })();
  function inPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const INSIDE = {
    disk: (x, y) => x * x + y * y <= 1,
    ring: (x, y) => { const d = x * x + y * y; return d <= 1 && d >= 0.36; },
    heart: (x, y) => { const X = x * 1.2, Y = -y * 1.2 + 0.2; const a = X * X + Y * Y - 1; return a * a * a - X * X * Y * Y * Y <= 0; },
    star: (x, y) => inPoly(x, y, STAR)
  };
  // 윤곽선 위의 점: 모양이 읽히도록 일부 조각은 테두리를 따라 놓는다
  function contour(shape, m) {
    const pts = [];
    if (shape === 'heart') {
      for (let i = 0; i < m; i++) {
        const t = i / m * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        pts.push([x / 17.5, -y / 17.5 - 0.04, 0.9]);
      }
    } else if (shape === 'star') {
      const seg = []; let L = 0;
      for (let i = 0; i < STAR.length; i++) { const a = STAR[i], b = STAR[(i + 1) % STAR.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, l]); L += l; }
      for (let i = 0; i < m; i++) {
        let d = i / m * L, k = 0;
        while (d > seg[k][2]) { d -= seg[k][2]; k++; }
        const [a, b, l] = seg[k], f = d / l;
        pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.9]);
      }
    } else {
      for (let i = 0; i < m; i++) { const t = i / m * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 0.86 : 0.74; pts.push([Math.cos(t) * rr, Math.sin(t) * rr, 0.9]); }
    }
    return pts;
  }
  function shapePoints(shape, n) {
    const out = shape === 'disk' ? 0 : shape === 'ring' ? n : Math.round(n * (shape === 'star' ? 0.74 : 0.66));
    const edge = out ? contour(shape, out) : [];
    const m = n - out;
    if (!m) return edge;
    const test = INSIDE[shape] || INSIDE.disk;
    const shrink = shape === 'disk' ? 1 : 0.62;
    const golden = Math.PI * (3 - Math.sqrt(5));
    let M = Math.max(m, 8), pts = [];
    for (let tries = 0; tries < 14 && pts.length < m; tries++) {
      pts = [];
      for (let i = 0; i < M; i++) {
        const r = Math.sqrt((i + 0.5) / M), a = i * golden;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (test(x / shrink, y / shrink + (shape === 'heart' ? 0.1 : 0))) pts.push([x, y, r]);
      }
      M = Math.ceil(M * 1.5);
    }
    let inner = pts;
    if (pts.length > m) { inner = []; const k = pts.length / m; for (let i = 0; i < m; i++) inner.push(pts[Math.floor(i * k + k / 2)]); }
    return edge.concat(inner.slice(0, m));
  }
  function viewVisual(list) {
    return `<div class="vis" id="vis"><div class="vis-field">${list.map(r => {
      const sc = coverFor(r);
      return `<div class="pc fl" data-id="${r.id}" data-ratio="${sc.ratio}"><div class="pc-p"><button type="button" class="pc-in" data-open="${r.id}" aria-label="${esc(label(r))}">${coverImg(r)}</button>${r.status === 'PENDING' || r.status === 'PROCESSING' ? '<span class="wait st st-wait">분석 중</span>' : ''}</div></div>`;
    }).join('')}</div>
    <div class="vis-ctl"><span>모양</span>${SHAPES.map(([k, n]) => `<button type="button" data-shape="${k}" aria-pressed="${state.shape === k}">${n}</button>`).join('')}
      <span class="hint">올려서 살펴보고, 눌러서 열어요</span></div></div>`;
  }
  function layoutVisual(animate) {
    const vis = $('#vis'); if (!vis) return;
    const pcs = $$('.pc', vis);
    const W = vis.clientWidth, H = vis.clientHeight - 56;
    const n = pcs.length; if (!n) return;
    const pts = shapePoints(state.shape, n);
    const R = Math.min(W * 0.46, H * 0.47);
    const out = state.shape === 'disk' ? 0 : state.shape === 'ring' ? n : Math.round(n * (state.shape === 'star' ? 0.74 : 0.66));
    const perim = { heart: 6.2, star: 7.2, ring: 6.6 }[state.shape] || 6.3;
    const base = state.shape === 'disk'
      ? Math.max(30, Math.min(150, Math.sqrt(2.1 * Math.PI / n) * R))
      : Math.max(28, Math.min(120, perim * R / Math.max(out, 1) * 1.05));
    pcs.forEach((el, i) => {
      const p = pts[i] || [0, 0, 0];
      const ratio = parseFloat(el.dataset.ratio) || 1.5;
      const no = parseInt(el.dataset.id.slice(1), 10) || i;
      const jit = state.shape === 'disk' ? 0.35 : 0.16;
      const jx = ((no * 9301 + 49297) % 233280 / 233280 - 0.5) * base * jit;
      const jy = ((no * 4271 + 1237) % 99991 / 99991 - 0.5) * base * jit;
      const w = base * Math.sqrt(ratio), h = base / Math.sqrt(ratio);
      const d = state.shape === 'disk' ? 1.14 - p[2] * 0.34 : 1;
      const cx = W / 2 + p[0] * R + jx, cy = H / 2 + 8 + p[1] * R + jy;
      if (animate && !reduce.matches) el.style.transitionDelay = (Math.random() * 160).toFixed(0) + 'ms';
      else el.style.transitionDelay = '';
      Object.assign(el.style, { left: (cx - w / 2) + 'px', top: (cy - h / 2) + 'px', width: w + 'px', height: h + 'px', zIndex: Math.round((1 - p[2]) * 400) + 1 });
      el.firstElementChild.firstElementChild.style.setProperty('--d', d.toFixed(3));
      el.dataset.depth = d.toFixed(3);
    });
    if (animate) setTimeout(() => pcs.forEach(el => { el.style.transitionDelay = ''; }), 1100);
  }
  // 시차 효과: 포인터를 따라 깊이별로 조금씩 움직인다
  const par = { x: 0, y: 0, tx: 0, ty: 0, raf: 0 };
  function parTick() {
    par.x += (par.tx - par.x) * 0.08; par.y += (par.ty - par.y) * 0.08;
    $$('#vis .pc-p').forEach(el => {
      const d = parseFloat(el.parentElement.dataset.depth || 1) - 0.8;
      el.style.transform = `translate(${(par.x * d * 34).toFixed(2)}px,${(par.y * d * 34).toFixed(2)}px)`;
    });
    if (Math.abs(par.tx - par.x) > 0.001 || Math.abs(par.ty - par.y) > 0.001) par.raf = requestAnimationFrame(parTick);
    else par.raf = 0;
  }
  function showTip(el, r) {
    const tip = $('#vtip'), b = el.getBoundingClientRect();
    tip.textContent = `${fmtDate(r.date)}  ${acc(r)}  ${r.title}`;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, b.left)) + 'px';
    tip.style.top = Math.max(8, b.top - 22) + 'px';
  }
  const hideTip = () => { $('#vtip').hidden = true; };

  /* ── Gallery View ───────────────────── */
  function giInner(r) {
    const c = coverFor(r);
    return `<span class="cv fl" data-id="${r.id}" style="aspect-ratio:${Math.max(c.ratio, 0.75)}">${coverImg(r)}</span>
      <span class="cap"><span class="cap-t"><span class="mono">${acc(r)}</span>${r.status === 'COMPLETED' ? (r.fav ? '<span aria-label="즐겨찾기">★</span>' : '') : statusText(r, true)}</span>
      <h3>${esc(r.title)}</h3><span class="src">${esc(PLAT[r.platform].name)}  ${esc(r.author || '')}</span></span>`;
  }
  const viewGallery = list => `<div class="gal">${list.map(r => `<button type="button" class="gi" data-open="${r.id}" data-gi="${r.id}" aria-label="${esc(label(r))}">${giInner(r)}</button>`).join('')}</div>`;

  /* ── Index View ─────────────────────── */
  function rowInner(r) {
    return `<td class="c-no">${acc(r)}</td>
      <td class="c-t">${highlight(r.title)}${r.one ? `<small>${highlight(r.one)}</small>` : ''}</td>
      <td class="c-src">${esc(PLAT[r.platform].name)}</td>
      <td class="c-type">${r.save === 'bookmark' ? '북마크' : '아카이브'}</td>
      <td class="c-col">${esc(r.cols.map(colName).join(', ')) || '<span style="color:var(--ink-3)">미정리</span>'}</td>
      <td class="c-tag">${highlight((r.tags || []).map(t => '#' + t).join(' '))}</td>
      <td class="c-date">${fmtDate(r.date)}</td>
      <td class="c-st">${statusText(r, true) || '<span class="st" style="color:var(--ink-2)">ARCHIVED</span>'}${r.fav ? ' ★' : ''}</td>`;
  }
  function viewIndex(list) {
    const s = state.sort;
    const th = (k, t) => `<button type="button" data-isort="${k}" ${(k === 'no' && s !== 'title') || (k === 'title' && s === 'title') ? 'data-on' : ''}>${t}${k === 'no' && s !== 'title' ? (s === 'new' ? ' ↓' : ' ↑') : ''}</button>`;
    return `<div class="idx"><table><thead><tr>
      <th style="padding-left:8px">${th('no', '번호')}</th><th>${th('title', '제목')}</th><th>출처</th><th>유형</th><th>컬렉션</th><th>태그</th><th>저장일</th><th>상태</th>
      </tr></thead><tbody>${list.map(r => `<tr class="row fl" tabindex="0" data-id="${r.id}" data-open="${r.id}" aria-label="${esc(label(r))}">${rowInner(r)}</tr>`).join('')}</tbody></table></div>`;
  }

  /* ── 렌더와 전환 (FLIP) ─────────────── */
  const stage = $('#stage');
  const VIEWS = { file: viewFile, visual: viewVisual, gallery: viewGallery, index: viewIndex };
  const inView = b => b.bottom > -40 && b.top < innerHeight + 40 && b.right > -40 && b.left < innerWidth + 40;
  function snapshot() {
    const m = new Map();
    $$('.fl[data-id]', stage).forEach(el => { const b = el.getBoundingClientRect(); if (inView(b) && b.width > 2) m.set(el.dataset.id, b); });
    return m;
  }
  function flip(before, newId) {
    let k = 0, kn = 0;
    $$('.fl[data-id]', stage).forEach(el => {
      const b = el.getBoundingClientRect();
      if (!inView(b)) return;
      const id = el.dataset.id;
      if (id === newId) {
        if (el.classList.contains('fd')) { el.classList.add('is-new'); setTimeout(() => el.classList.remove('is-new'), 900); }
        else el.animate([{ opacity: 0, transform: 'translateY(-40px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards', delay: 200 });
        return;
      }
      const p = before && before.get(id);
      if (p) {
        const dx = p.left - b.left, dy = p.top - b.top, sx = p.width / b.width, sy = p.height / b.height;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < .01 && Math.abs(sy - 1) < .01) return;
        el.style.transformOrigin = '0 0';
        el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: 'none' }],
          { duration: 600, easing: EASE, delay: Math.min(k++ * 7, 160) });
      } else {
        el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: EASE, delay: 80 + Math.min(kn++ * 14, 260), fill: 'backwards' });
      }
    });
  }
  function render(opt = {}) {
    if (atHome()) renderHome();
    const before = opt.flip === false || reduce.matches || atHome() ? null : snapshot();
    const list = results();
    renderMeta(list);
    hideTip(); $('#peek').hidden = true;
    if (!list.length) {
      stage.innerHTML = S.records.length
        ? `<div class="empty"><h2>${state.q ? `‘${esc(state.q)}’와 맞는 기록이 없어요` : '조건에 맞는 기록이 없어요'}</h2><p>검색어를 줄이거나 필터를 지워 보세요. 다른 보관함 범위에 있을 수도 있어요.</p><button type="button" class="btn-line" data-act="clearAll">검색과 필터 지우기</button></div>`
        : `<div class="empty"><h2>첫 기록을 보관해 보세요</h2><p>유튜브, 인스타그램, 웹 링크를 붙여 넣으면 바로 보관되고 요약은 뒤에서 만들어져요.</p><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><button type="button" class="btn-ink" data-act="openAdd">링크 추가</button>${S.mode === 'live' ? '<button type="button" class="link" data-act="toDemo">예시 보관함 구경하기</button>' : ''}</div></div>`;
      return;
    }
    stage.innerHTML = VIEWS[state.view](list);
    if (state.view === 'visual') layoutVisual(false);
    if (before) flip(before, opt.newId);
    else if (opt.newId) flip(null, opt.newId);
  }
  function renderMeta(list) {
    const n = list.length, t = S.records.length;
    $('#count').textContent = n === t ? `기록 ${t}건` : `${t}건 중 ${n}건`;
    $$('.views button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === state.view)));
    $$('.scope button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope)));
    const fN = state.plat.size + state.stat.size + (state.fav ? 1 : 0);
    $('#fN').textContent = fN ? String(fN) : '';
    $('#sort').value = state.sort;
    renderColrow();
    renderChips();
    renderJobs();
  }
  function renderChips() {
    const out = [];
    PLAT_OPTS.forEach(([k, n]) => state.plat.has(k) && out.push(`<button type="button" class="chip" data-chip="plat:${k}">${n}<i aria-hidden="true">×</i><span class="sr">필터 해제</span></button>`));
    STAT_OPTS.forEach(([k, n]) => state.stat.has(k) && out.push(`<button type="button" class="chip" data-chip="stat:${k}">${n}<i aria-hidden="true">×</i><span class="sr">필터 해제</span></button>`));
    if (state.fav) out.push(`<button type="button" class="chip" data-chip="fav">즐겨찾기만<i aria-hidden="true">×</i><span class="sr">필터 해제</span></button>`);
    $('#chips').innerHTML = out.join('');
  }
  function renderFilterPanel() {
    const opt = (grp, k, n, on) => `<button type="button" class="opt" data-f="${grp}:${k}" aria-pressed="${on}">${n}</button>`;
    $('#fPlat').innerHTML = PLAT_OPTS.map(([k, n]) => opt('plat', k, n, state.plat.has(k))).join('');
    $('#fStat').innerHTML = STAT_OPTS.map(([k, n]) => opt('stat', k, n, state.stat.has(k))).join('');
    $('#fEtc').innerHTML = opt('fav', '1', '즐겨찾기만', state.fav);
  }
  function renderColrow() {
    const row = $('#colrow');
    if (state.scope !== 'collections') { row.hidden = true; return; }
    row.hidden = false;
    const cnt = id => S.records.filter(r => id === '__none' ? !r.cols.length : r.cols.includes(id)).length;
    const b = (id, n, c) => `<button type="button" data-col="${id ?? ''}" aria-pressed="${state.col === id}">${esc(n)}${c != null ? `<span class="n">${c}</span>` : ''}</button>`;
    const sel = S.collections.find(c => c.id === state.col);
    row.innerHTML = b(null, '전체 컬렉션') + S.collections.map(c => b(c.id, c.name, cnt(c.id))).join('') + b('__none', '미정리', cnt('__none'))
      + (row.dataset.mode === 'new' ? `<form class="newcol" data-form="newcol"><input name="n" maxlength="20" placeholder="새 컬렉션 이름" aria-label="새 컬렉션 이름"><button type="submit" class="btn-text">만들기</button></form>`
        : row.dataset.mode === 'rename' && sel ? `<form class="newcol" data-form="rename"><input name="n" maxlength="20" value="${esc(sel.name)}" aria-label="컬렉션 이름"><button type="submit" class="btn-text">이름 바꾸기</button></form>`
        : row.dataset.mode === 'del' && sel ? `<span class="newcol" style="font-size:13px">‘${esc(sel.name)}’를 지울까요? 기록은 남아요.<button type="button" class="btn-text" data-act="colDelYes" style="color:var(--warn)">지우기</button><button type="button" class="btn-text" data-act="colMode">취소</button></span>`
        : `<button type="button" class="btn-text" data-act="colNew">+ 새 컬렉션</button>${sel ? `<button type="button" class="btn-text" data-act="colRename">이름 바꾸기</button><button type="button" class="btn-text" data-act="colDel">삭제</button>` : ''}`);
    const inp = $('input', row); if (inp && document.activeElement !== inp) inp.focus();
  }
  function renderJobs() {
    const n = S.records.filter(r => r.status === 'PENDING' || r.status === 'PROCESSING').length;
    $('#job').hidden = !n; $('#jobN').textContent = n;
  }

  /* 기록 하나만 다시 그리기 (분석 상태 변화 등) */
  function patch(r, fx = {}) {
    const fl = $(`.fl[data-id="${r.id}"]`, stage);
    if (fl) {
      if (state.view === 'file') {
        fl.innerHTML = fdInner(r); fl.setAttribute('aria-label', label(r));
        if (fx.stamp) {
          const s = document.createElement('span');
          s.className = 'stampfx'; s.innerHTML = '<span class="st-mark land">ARCHIVED</span>';
          fl.appendChild(s); setTimeout(() => s.remove(), 2600);
        }
      } else if (state.view === 'visual') {
        const btn = $('.pc-in', fl); btn.innerHTML = coverImg(r); btn.setAttribute('aria-label', label(r));
        const w = $('.wait', fl); if (w && !(r.status === 'PENDING' || r.status === 'PROCESSING')) w.remove();
      } else if (state.view === 'gallery') {
        const gi = fl.closest('.gi'); gi.innerHTML = giInner(r); gi.setAttribute('aria-label', label(r));
      } else if (state.view === 'index') {
        fl.innerHTML = rowInner(r); fl.setAttribute('aria-label', label(r));
      }
    }
    renderJobs();
    if (state.openId === r.id) refreshDetail(fx);
  }

  /* ── 상세 열람 ──────────────────────── */
  const detail = $('#detail');
  let lastFocus = null;
  function stepsHTML(r, land) {
    const ST = r.status;
    const st = (t, c) => `<span class="s ${c}">${t}</span>`;
    const ln = c => `<span class="ln ${c}"><i></i></span>`;
    let a = st('접수', 'done'), b, c, l1, l2, mark = '';
    if (ST === 'NOT_REQUESTED') { l1 = ln(''); b = st('분석', ''); l2 = ln(''); c = st('보관', ''); mark = '<span class="scrap">BOOKMARK</span>'; }
    else if (ST === 'PENDING') { l1 = ln('run'); b = st('분석 대기', 'now'); l2 = ln(''); c = st('보관', ''); }
    else if (ST === 'PROCESSING') { l1 = ln('on'); b = st('분석 중', 'now'); l2 = ln('run'); c = st('보관', ''); }
    else if (ST === 'FAILED') { l1 = ln('on'); b = st('분석 실패', 'fail'); l2 = ln(''); c = st('보관', ''); mark = '<span class="st st-fail">FAILED</span>'; }
    else { l1 = ln('on'); b = st('분석', 'done'); l2 = ln('on'); c = st('보관', 'done'); mark = `<span class="st-mark ${ST === 'PARTIAL' ? 'part' : ''} ${land ? 'land' : ''}">${ST === 'PARTIAL' ? 'PARTIAL' : 'ARCHIVED'}</span>`; }
    return `<div class="steps" aria-label="분석 진행 상태">${a}${l1}${b}${l2}${c}${mark}</div>`;
  }
  function leftHTML(r) {
    const c = coverFor(r);
    const tall = c.ratio < 1;
    const link = r.demo
      ? `<button type="button" class="link" data-act="origDemo">원본 열기</button>`
      : `<a class="link" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${r.platform === 'youtube' || r.platform === 'shorts' ? '유튜브에서 열기' : '원본 열기'}</a>`;
    const playable = !r.demo && r.videoId && (r.platform === 'youtube' || r.platform === 'shorts');
    return `<div class="top"><span class="acc-no">${acc(r)}</span><span class="lbl" style="margin:0">ORIGINAL RECORD</span></div>
      <div class="pv ${tall ? 'tall' : ''}" style="aspect-ratio:${c.ratio}">${coverImg(r)}${playable ? '<button type="button" class="play" data-act="play" aria-label="여기서 재생"></button>' : isVideo(r) ? '<span class="play" aria-hidden="true"></span><span class="bar2"><i style="width:0"></i></span>' : ''}</div>
      <div class="orig"><span class="u">${esc(r.url)}</span>${link}</div>
      <div class="cover-act"><button type="button" class="btn-text" data-act="coverPick">${c.custom ? '표지 바꾸기' : '표지 이미지 올리기'}</button>${c.custom ? `<button type="button" class="btn-text" data-act="coverClear">${r.thumbnail_url ? '원래 썸네일로' : '기본 표지로'}</button>` : ''}<span class="hint-s">캡처한 이미지를 붙여 넣거나(Ctrl+V) 여기로 끌어 놓아도 돼요</span></div>
      <div class="card">
        <div class="r"><span>TITLE / SOURCE</span><span>${esc(PLAT[r.platform].name)}${r.author ? ', ' + esc(r.author) : ''}${r.dur ? ', ' + fmtDur(r.dur) : ''}</span></div>
        <div class="r"><span>DATE COLLECTED</span><span class="mono" style="font-size:13px">${fmtDate(r.date)}</span></div>
        <div class="r"><span>RECORD TYPE</span><span>${r.save === 'bookmark' ? '북마크' : '아카이브'}</span></div>
        <div class="r"><span>COLLECTIONS</span><span class="cols">${S.collections.map(c => `<button type="button" data-tcol="${c.id}" aria-pressed="${r.cols.includes(c.id)}">${esc(c.name)}</button>`).join('')}
          ${(r.suggest || []).map(id => `<button type="button" class="sug" data-acol="${id}" title="AI가 추천한 컬렉션이에요">${esc(colName(id))} 추가</button>`).join('')}</span></div>
      </div>`;
  }
  function anlHTML(r) {
    const ST = r.status;
    if (ST === 'NOT_REQUESTED') return `<div class="notice"><p>아직 분석하지 않은 북마크예요. 분석하면 요약, 핵심 내용, 태그를 만들어요. 번호와 메모, 컬렉션은 그대로 유지돼요.</p><button type="button" class="btn-ink" data-act="analyze">AI 분석하기</button></div>`;
    if (ST === 'PENDING' || ST === 'PROCESSING') return `<p class="lbl">ABSTRACT</p><div class="sk" aria-label="요약을 만드는 중"><i></i><i></i><i></i></div><p class="one" style="font-size:13px">${ST === 'PENDING' && r.error ? esc(r.error) + ' 창을 닫아도 다음에 열 때 이어서 해요.' : '요약을 만들고 있어요. 다른 기록을 봐도 분석은 계속돼요.'}</p>`;
    if (ST === 'FAILED') return `<div class="notice fail"><p><b>분석하지 못했어요.</b> ${esc(r.error || '원본에 접근하지 못했어요.')}</p><button type="button" class="btn-line" data-act="analyze">다시 시도</button></div>`;
    const ed = state.editing;
    return `${r.error ? `<div class="notice fail" style="margin-bottom:18px"><p>${esc(r.error)}</p></div>` : ''}<div class="sec" style="margin-top:0"><p class="lbl">ABSTRACT ${r.edited && r.edited.sum ? '<span class="edited">직접 고침</span>' : ''}</p>
        ${r.scope ? `<p class="scope-n">${esc(r.scope)}</p>` : ''}
        <p class="ab" ${ed ? 'contenteditable="true" data-ed="sum"' : ''}>${esc(r.sum)}</p></div>
      <div class="sec"><p class="lbl">KEYWORDS ${r.edited && r.edited.tags ? '<span class="edited">직접 고침</span>' : ''}</p>
        ${ed ? `<input class="tagin" data-ed="tags" value="${esc((r.tags || []).join(', '))}" aria-label="태그, 쉼표로 구분">` : `<div class="tags">${(r.tags || []).map(t => `<span>${esc(t)}</span>`).join('') || '<span style="color:var(--ink-3)">태그 없음</span>'}</div>`}</div>`;
  }
  /* 키포인트: AI가 만든 것과 직접 추가한 것을 시각 순으로 함께 보여 준다. 기본은 접힌 상태. */
  function kpItems(r) {
    const ai = r.status === 'COMPLETED' || r.status === 'PARTIAL' ? (r.points || []) : [];
    const all = [...ai.map((p, k) => ({ p, k })), ...(r.mine || []).map((p, i) => ({ p, i, mine: true, k: 1e6 + i }))];
    return all.sort((a, b) => (a.p[0] ?? Infinity) - (b.p[0] ?? Infinity) || a.k - b.k);
  }
  function kpHTML(r) {
    const items = kpItems(r), n = items.length;
    const open = state.kpOpen || state.kpAdd;
    const vid = isVideo(r);
    const timed = vid || items.some(x => x.p[0] != null);
    const li = x => `<li class="${x.mine ? 'my' : ''}">${x.p[0] != null ? `<button type="button" class="t" data-seek="${x.p[0]}">${fmtDur(x.p[0])}</button>` : (timed ? '<span class="t n"></span>' : '')}<div><b>${esc(x.p[1])}${x.mine ? '<span class="my-tag">MY</span>' : ''}</b>${x.p[2] ? `<p>${esc(x.p[2])}</p>` : ''}</div>${x.mine ? `<button type="button" class="kp-del" data-act="kpDel" data-i="${x.i}" aria-label="내 키포인트 ‘${esc(x.p[1])}’ 지우기">×</button>` : ''}</li>`;
    const form = `<form class="kp-form" data-kpform>
        ${vid ? `<label class="kp-f t"><span>시각</span><input name="t" inputmode="text" autocomplete="off" placeholder="1:23" aria-label="시각, 예: 1:23"></label>` : ''}
        <label class="kp-f h"><span>제목</span><input name="h" maxlength="80" autocomplete="off" placeholder="기억하고 싶은 장면" aria-label="키포인트 제목"></label>
        <label class="kp-f b"><span>내용 (선택)</span><textarea name="b" maxlength="300" rows="2" placeholder="왜 중요한지, 메모" aria-label="키포인트 내용"></textarea></label>
        <div class="kp-fa"><button type="submit" class="btn-ink">추가</button><button type="button" class="btn-text" data-act="kpCancel">취소</button></div>
      </form>`;
    if (!n && !state.kpAdd) return `<p class="lbl">KEY POINTS</p><button type="button" class="btn-text kp-add" data-act="kpAdd">+ 내 키포인트 추가</button>`;
    return `<button type="button" class="lbl kp-tog" data-act="kpTog" aria-expanded="${open}">KEY POINTS<span class="kp-n">${n}</span><span class="kp-car" aria-hidden="true"></span></button>
      ${open ? `${n ? `<ol class="kp ${timed ? '' : 'nt'}">${items.map(li).join('')}</ol>` : ''}
        ${state.kpAdd ? form : `<button type="button" class="btn-text kp-add" data-act="kpAdd">+ 내 키포인트 추가</button>`}` : ''}`;
  }
  function rightHTML(r, land) {
    const ed = state.editing;
    const canRe = r.status === 'COMPLETED' || r.status === 'PARTIAL';
    return `<div class="rh" data-blk="rh">${stepsHTML(r, land)}<div class="acts">
        ${ed ? `<button type="button" class="btn-text" data-act="editSave" style="color:var(--ink)">편집 완료</button><button type="button" class="btn-text" data-act="editCancel">취소</button>`
          : `<button type="button" class="btn-text" data-act="fav" aria-pressed="${!!r.fav}">${r.fav ? '★ 즐겨찾기됨' : '☆ 즐겨찾기'}</button><button type="button" class="btn-text" data-act="edit">편집</button>`}
        <button type="button" class="x" data-act="close" aria-label="닫기">×</button></div></div>
      <h2 class="dt" id="dTitle" ${ed ? 'contenteditable="true" data-ed="title"' : ''}>${esc(r.title)}</h2>
      ${r.one || ed ? `<p class="one" ${ed ? 'contenteditable="true" data-ed="one"' : ''}>${esc(r.one)}</p>` : ''}
      <div class="sec" data-blk="anl">${anlHTML(r)}</div>
      <div class="sec" data-blk="kp">${kpHTML(r)}</div>
      <div class="sec"><p class="lbl">FIELD NOTES <span class="saved" id="noteSaved"></span></p>
        <textarea class="notes" id="note" placeholder="왜 저장했는지, 나중에 해 볼 것" aria-label="개인 메모">${esc(r.note || '')}</textarea></div>
      <div data-blk="confirm">${confirmHTML(r)}</div>
      <div class="pager"><div class="foot-act">${canRe ? '<button type="button" class="btn-text" data-act="reAsk">다시 분석</button>' : ''}<button type="button" class="btn-text del" data-act="delAsk">삭제</button></div>
        <div class="foot-act"><button type="button" class="btn-text" data-act="prev">이전 기록</button><button type="button" class="btn-text" data-act="next">다음 기록</button></div></div>`;
  }
  function confirmHTML(r) {
    if (state.confirm === 'del') return `<div class="confirm"><p>${acc(r)}을 삭제할까요? 요약과 메모도 함께 지워져요.</p><div class="row"><button type="button" class="btn-warn" data-act="delYes">삭제</button><button type="button" class="btn-line" data-act="confirmNo">취소</button></div></div>`;
    if (state.confirm === 're') return `<div class="confirm" style="border-top-color:var(--ink)"><p>AI가 만든 요약을 새 결과로 바꿔요. 직접 고친 제목, 요약, 태그는 그대로 둬요.</p><div class="row"><button type="button" class="btn-ink" data-act="reYes">다시 분석</button><button type="button" class="btn-line" data-act="confirmNo">취소</button></div></div>`;
    return '';
  }
  function buildDetail(r) {
    detail.innerHTML = `<div class="scrim" data-act="close"></div>
      <article class="spread" role="dialog" aria-modal="true" aria-labelledby="dTitle" style="--c:${tone(r) === 'var(--paper)' ? 'var(--fold)' : tone(r)}">
        <div class="pg pg-l">${leftHTML(r)}</div><div class="pg pg-r">${rightHTML(r)}</div>
        <div class="cover" aria-hidden="true"><div class="front"><span class="acc-no">${acc(r)}</span><span class="plate"><span class="lbl" style="margin:0">${esc(PLAT[r.platform].name)}</span><b>${esc(r.title)}</b></span></div><div class="back"></div></div>
      </article>`;
  }
  function refreshDetail(fx = {}) {
    const r = byId(state.openId); if (!r || detail.hidden) return;
    const pr = $('.pg-r', detail), pl = $('.pg-l', detail);
    const note = $('#note');
    const keepNote = note && document.activeElement === note;
    const keepKp = !fx.kp && !!document.activeElement && !!document.activeElement.closest('[data-kpform]');
    if (keepNote || keepKp) {
      // 메모나 키포인트를 입력 중이면 그 칸은 건드리지 않는다
      $('[data-blk="rh"]', pr).outerHTML = rightHTML(r, fx.stamp).match(/<div class="rh"[\s\S]*?<\/div><\/div>/)[0];
      $('[data-blk="anl"]', pr).innerHTML = anlHTML(r);
      if (!keepKp) $('[data-blk="kp"]', pr).innerHTML = kpHTML(r);
      $('[data-blk="confirm"]', pr).innerHTML = confirmHTML(r);
      const dt = $('#dTitle'); if (dt && !state.editing) dt.textContent = r.title;
    } else {
      const st = pr.scrollTop;
      pr.innerHTML = rightHTML(r, fx.stamp);
      pr.scrollTop = st;
    }
    const sl = pl.scrollTop; pl.innerHTML = leftHTML(r); pl.scrollTop = sl;
  }

  function openDetail(id, src) {
    const r = byId(id); if (!r) return;
    const swapping = !detail.hidden;
    state.openId = id; state.editing = false; state.confirm = null; state.kpAdd = false;
    lastFocus = swapping ? lastFocus : (src || document.activeElement);
    hideTip();
    if (swapping) {
      const sp = $('.spread', detail);
      $('.pg-l', sp).innerHTML = leftHTML(r); $('.pg-r', sp).innerHTML = rightHTML(r);
      $$('.pg', sp).forEach(p => { p.scrollTop = 0; if (!reduce.matches) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); });
      $('.x', detail).focus();
      return;
    }
    buildDetail(r);
    detail.hidden = false;
    document.body.style.overflow = 'hidden';
    const sp = $('.spread', detail), cover = $('.cover', detail), scrim = $('.scrim', detail);
    const pl = $('.pg-l', sp), pr = $('.pg-r', sp);
    const srcEl = src || $(`.fl[data-id="${id}"]`, stage);
    const done = () => { cover.style.display = 'none'; $('.x', detail).focus({ preventScroll: true }); };
    if (reduce.matches || narrow.matches) {
      cover.style.display = 'none';
      if (!reduce.matches) sp.animate([{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: EASE });
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      return done();
    }
    // 1단계: 닫힌 폴더가 원래 자리에서 화면 중앙으로 나온다
    const cb = cover.getBoundingClientRect();
    const sb = srcEl && srcEl.getBoundingClientRect();
    scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'backwards' });
    const hideBase = [{ background: 'transparent', borderColor: 'transparent' }, { background: 'transparent', borderColor: 'transparent' }];
    sp.animate(hideBase, { duration: 420, fill: 'backwards' });
    pl.animate([{ opacity: 0 }, { opacity: 0, offset: 0.62 }, { opacity: 1 }], { duration: 1020, easing: 'ease-out' });
    pr.animate([{ opacity: 0 }, { opacity: 0, offset: 0.38 }, { opacity: 1 }], { duration: 760 });
    cover.style.transformOrigin = '0 0';
    const from = sb && inView(sb) && sb.width > 4
      ? `translate(${sb.left - cb.left}px,${sb.top - cb.top}px) scale(${sb.width / cb.width},${sb.height / cb.height})`
      : `translateY(40px) scale(.92)`;
    const a1 = cover.animate([{ transform: from, opacity: sb ? 1 : 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: EASE });
    a1.onfinish = () => {
      // 2단계: 앞표지가 왼쪽으로 넘어가며 펼쳐진다
      cover.style.transformOrigin = '0 50%';
      const a2 = cover.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], { duration: 600, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'forwards' });
      a2.onfinish = () => { a2.cancel(); done(); };
    };
  }
  function closeDetail() {
    if (detail.hidden) return;
    const id = state.openId;
    state.openId = null; state.editing = false; state.confirm = null;
    const sp = $('.spread', detail), scrim = $('.scrim', detail);
    const finish = () => {
      detail.hidden = true; detail.innerHTML = ''; document.body.style.overflow = '';
      const tgt = (lastFocus && document.contains(lastFocus)) ? lastFocus : $(`[data-open="${id}"]`, stage);
      if (tgt) tgt.focus({ preventScroll: true });
    };
    if (reduce.matches) return finish();
    const tgt = $(`.fl[data-id="${id}"]`, stage);
    const tb = tgt && tgt.getBoundingClientRect();
    const b = sp.getBoundingClientRect();
    if (tb && inView(tb) && !narrow.matches) {
      sp.style.transformOrigin = '0 0';
      const base = `translate(-50%,-50%)`;
      sp.animate([{ transform: base, opacity: 1 }, { transform: `translate(${tb.left - b.left - b.width / 2}px,${tb.top - b.top - b.height / 2}px) scale(${tb.width / b.width},${tb.height / b.height})`, opacity: 0.2 }],
        { duration: 380, easing: EASE, fill: 'forwards' });
    } else {
      sp.animate([{ opacity: 1 }, { opacity: 0, transform: narrow.matches ? 'translateY(24px)' : 'translate(-50%,-48%)' }], { duration: 240, fill: 'forwards' });
    }
    scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' }).onfinish = finish;
  }
  function stepDetail(dir) {
    const list = results(); if (!list.length) return;
    let i = list.findIndex(r => r.id === state.openId);
    i = (i + dir + list.length) % list.length;
    openDetail(list[i].id);
  }

  /* ── 링크 추가 (PRD 4.1, 4.2) ────────── */
  const add = $('#add');
  let saveType = 'archive', pendingDemo = null;
  function openAdd() {
    closeFilters();
    add.hidden = false; $('#addBtn').setAttribute('aria-expanded', 'true');
    $('.demo', add).hidden = S.mode === 'live';
    $('#demoLinks').innerHTML = window.DEMO_LINKS.map((d, i) => `<button type="button" data-demo="${i}">${esc(d.label)}</button>`).join('');
    setSave(saveType); checkUrl();
    if (!reduce.matches) add.animate([{ opacity: 0, transform: narrow.matches ? 'translateY(20px)' : 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
    $('#addUrl').focus();
  }
  function closeAdd() {
    if (add.hidden) return;
    add.hidden = true; $('#addBtn').setAttribute('aria-expanded', 'false');
    $('#addUrl').value = ''; pendingDemo = null; $('#addHint').textContent = ''; $('#addUrl').removeAttribute('aria-invalid');
  }
  function setSave(t) {
    saveType = t;
    $$('.seg button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.save === t)));
    $('#saveHint').textContent = t === 'archive' ? '저장한 뒤 요약, 핵심 내용, 태그를 자동으로 만들어요.' : '링크와 제목만 보관해요. 분석은 나중에 상세 화면에서 할 수 있어요.';
  }
  function checkUrl(submit) {
    const v = $('#addUrl').value, hint = $('#addHint');
    hint.className = 'hint';
    $('#addUrl').removeAttribute('aria-invalid');
    if (!v.trim()) { hint.textContent = submit ? '보관할 링크를 붙여 넣어 주세요.' : ''; if (submit) { hint.classList.add('err'); $('#addUrl').setAttribute('aria-invalid', 'true'); } return null; }
    const p = parseLink(v);
    if (!p) {
      if (submit || v.length > 10) { hint.textContent = '링크 형식이 아니에요. https://로 시작하는 주소를 넣어 주세요.'; hint.classList.add('err'); if (submit) $('#addUrl').setAttribute('aria-invalid', 'true'); }
      else hint.textContent = '';
      return null;
    }
    const dup = S.records.find(r => r.key === p.key);
    if (dup) {
      hint.innerHTML = `이미 보관한 링크예요.<button type="button" class="link" data-act="openDup" data-id="${dup.id}">${acc(dup)} 열기</button>`;
      hint.classList.add('err');
      return { dup };
    }
    hint.textContent = `${PLAT[p.platform].name} ${PLAT[p.platform].kind}(으)로 인식했어요.`.replace('웹 페이지(으)로', '웹 페이지로').replace('영상(으)로', '영상으로').replace('쇼츠(으)로', '쇼츠로').replace('릴스(으)로', '릴스로').replace('게시물(으)로', '게시물로');
    hint.classList.add('ok');
    return p;
  }
  let adding = false;
  async function submitAdd(e) {
    e.preventDefault();
    if (adding) return;
    const p = checkUrl(true);
    if (!p) { $('#addUrl').focus(); return; }
    if (p.dup) return;
    const btn = $('#addForm [type=submit]');
    adding = true; btn.textContent = '보관하는 중…';
    let r;
    try { r = await S.add({ p, save: saveType }); }
    catch (err) {
      adding = false; btn.textContent = '보관하기';
      const hint = $('#addHint'); hint.className = 'hint err';
      if (err.dup) { hint.innerHTML = `이미 보관한 링크예요.<button type="button" class="link" data-act="openDup" data-id="${esc(err.dup)}">기존 기록 열기</button>`; return; }
      hint.textContent = `저장하지 못했어요. ${err.message || ''}`.trim();
      return;
    }
    adding = false; btn.textContent = '보관하기';
    const st = saveType;
    closeAdd();
    // 새 기록이 필터에 가려지지 않게 한다
    if (!results().some(x => x.id === r.id)) resetFilters();
    if (state.sort !== 'new') state.sort = 'new';
    scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
    render({ newId: r.id });
    const rw = $('.rack-wrap', stage); if (rw) rw.scrollLeft = 0;
    toast(st === 'archive' ? `${acc(r)} 접수했어요. 분석이 끝나면 알려 드릴게요.` : `${acc(r)} 북마크로 보관했어요.`);
  }

  /* ── 필터와 컬렉션 ───────────────────── */
  function openFilters() { renderFilterPanel(); $('#fpanel').hidden = false; $('#fbtn').setAttribute('aria-expanded', 'true'); }
  function closeFilters() { $('#fpanel').hidden = true; $('#fbtn').setAttribute('aria-expanded', 'false'); }
  function resetFilters() {
    state.q = ''; $('#q').value = ''; state.plat.clear(); state.stat.clear(); state.fav = false; state.scope = 'all'; state.col = null;
    if (!$('#fpanel').hidden) renderFilterPanel();
  }

  /* ── 알림 ───────────────────────────── */
  let toastT = 0;
  let toastGen = 0; // 알림이 다른 알림으로 바뀌었는지 알 수 있게 번호를 매긴다
  function toast(msg, action) {
    toastGen++;
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" data-toast="1">${esc(action.label)}</button>` : ''}`;
    t._fn = action && action.fn;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), action ? 6000 : 3600);
  }

  /* ── 이벤트 ─────────────────────────── */
  let lastPtr = 'mouse';
  document.addEventListener('pointerdown', e => { lastPtr = e.pointerType || 'mouse'; }, true);

  document.addEventListener('click', e => {
    const t = e.target;
    const act = t.closest('[data-act]');
    // 상세 화면 안의 동작
    if (act) {
      const a = act.dataset.act, r = byId(state.openId);
      switch (a) {
        case 'close': e.preventDefault(); return closeDetail();
        case 'home': e.preventDefault(); resetFilters(); closeDetail(); render({ flip: false }); return showHome();
        case 'openAdd': return openAdd();
        case 'closeAdd': return closeAdd();
        case 'clearAll': resetFilters(); return render();
        case 'openDup': closeAdd(); return openDetail(act.dataset.id);
        case 'origDemo': return toast('가상 데이터의 예시 링크라 열리지 않아요. 실제 기록에서는 원본으로 이동해요.');
        case 'fav': r.fav = !r.fav; patch(r); S.update(r, ['fav']).catch(err => { r.fav = !r.fav; patch(r); fail(err, '즐겨찾기를 저장'); }); return;
        case 'play': {
          const pv = $('.pv', detail);
          pv.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(r.videoId)}?autoplay=1&rel=0" title="${esc(r.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>`;
          return;
        }
        case 'coverPick': $('#coverFile').click(); return;
        case 'coverClear': S.clearCover(r).then(() => { patch(r); toast('표지를 원래대로 돌렸어요.'); }).catch(err => fail(err, '표지를 되돌리')); return;
        case 'toDemo': store.set('kept-mode', 'demo'); location.reload(); return;
        case 'toLive': store.del('kept-mode'); location.reload(); return;
        case 'export': return exportJson();
        case 'edit': state.editing = true; state.confirm = null; refreshDetail(); $('#dTitle').focus(); return;
        case 'editCancel': state.editing = false; return refreshDetail();
        case 'editSave': {
          const get = k => { const el = $(`[data-ed="${k}"]`, detail); return el ? (el.value ?? el.textContent).trim() : null; };
          const nt = get('title'), no = get('one'), ns = get('sum'), tg = get('tags');
          r.edited = r.edited || {};
          if (nt && nt !== r.title) { r.title = nt; r.edited.title = true; r.tempTitle = false; }
          if (no != null && no !== r.one) { r.one = no; r.edited.one = true; }
          if (ns != null && ns !== r.sum) { r.sum = ns; r.edited.sum = true; }
          if (tg != null) { const nt2 = tg.split(/[,\s#]+/).map(s => s.trim()).filter(Boolean); if (nt2.join() !== (r.tags || []).join()) { r.tags = nt2; r.edited.tags = true; } }
          state.editing = false; patch(r);
          S.update(r, ['title', 'one', 'sum', 'tags', 'edited']).then(() => toast('수정한 내용을 저장했어요.')).catch(err => fail(err, '수정한 내용을 저장'));
          return;
        }
        case 'analyze': act.disabled = true; S.analyze(r).catch(err => { act.disabled = false; fail(err, '분석을 요청'); }); return;
        case 'reAsk': state.confirm = 're'; return refreshDetail();
        case 'reYes': state.confirm = null; refreshDetail(); S.analyze(r).catch(err => fail(err, '다시 분석을 요청')); return;
        case 'delAsk': state.confirm = 'del'; refreshDetail(); $('[data-act="delYes"]', detail).focus(); return;
        case 'confirmNo': state.confirm = null; return refreshDetail();
        case 'delYes': {
          act.disabled = true;
          S.remove(r).then(i => {
            closeDetail();
            setTimeout(() => render(), 340);
            toast(`${acc(r)}을 삭제했어요.`, { label: '되돌리기', fn: () => S.restore(r, i).then(() => { render(); toast(`${acc(r)}을 되돌렸어요.`); }).catch(err => fail(err, '되돌리')) });
          }).catch(err => { act.disabled = false; fail(err, '삭제'); });
          return;
        }
        case 'colorMode': colorMode = !colorMode; colorFor = null; colorDraft = null; renderHome(); { const b = $('.color-tog', homeEl); if (b) b.focus({ preventScroll: true }); } return;
        case 'colorSave': return saveColor(colorDraft || drawerColor(colorFor));
        case 'colorCancel': return closeColor();
        case 'colorReset': return saveColor(null);
        case 'dwRename': return startDw(act.dataset.id);
        case 'dwAdd': return startDw('__new');
        case 'nameEdit': nameEditing = true; nameDraft = null; renderHome(); return focusName();
        case 'kpTog':
          state.kpOpen = !(state.kpOpen || state.kpAdd); state.kpAdd = false; store.set('kept-kp-open', state.kpOpen);
          return renderKp(r, '[data-act="kpTog"]');
        case 'kpAdd': state.kpAdd = true; return renderKp(r, '[data-kpform] input');
        case 'kpCancel': state.kpAdd = false; return renderKp(r, '[data-act="kpAdd"]');
        case 'kpDel': {
          const i = +act.dataset.i, prev = (r.mine || []).slice(), gone = prev[i];
          if (!gone) return;
          r.mine = prev.filter((_, k) => k !== i);
          renderKp(r, '[data-act="kpTog"]');
          S.update(r, ['mine']).then(() => toast(`‘${gone[1]}’ 키포인트를 지웠어요.`)).catch(err => { r.mine = prev; renderKp(r); fail(err, '키포인트를 지우'); });
          return;
        }
        case 'prev': return stepDetail(-1);
        case 'next': return stepDetail(1);
        case 'colNew': $('#colrow').dataset.mode = 'new'; return renderColrow();
        case 'colRename': $('#colrow').dataset.mode = 'rename'; return renderColrow();
        case 'colDel': $('#colrow').dataset.mode = 'del'; return renderColrow();
        case 'colMode': delete $('#colrow').dataset.mode; return renderColrow();
        case 'colDelYes': {
          const id = state.col;
          S.deleteCollection(id).then(() => { state.col = null; delete $('#colrow').dataset.mode; render(); toast('컬렉션을 지웠어요. 기록은 그대로 있어요.'); }).catch(err => fail(err, '컬렉션을 지우'));
          return;
        }
      }
    }
    if (t.closest('[data-toast]')) { const f = $('#toast')._fn; $('#toast').classList.remove('on'); if (f) f(); return; }
    const seek = t.closest('[data-seek]');
    if (seek) {
      const r = byId(state.openId), s = +seek.dataset.seek;
      const pv = $('.pv', detail);
      if (!r.demo && r.videoId) {
        pv.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(r.videoId)}?autoplay=1&rel=0&start=${s}" title="${esc(r.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>`;
        $('.pg-l', detail).scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      let tc = $('.tc', pv); if (!tc) { tc = document.createElement('span'); tc.className = 'tc'; pv.appendChild(tc); }
      tc.textContent = `${fmtDur(s)}부터 재생`;
      const bar = $('.bar2 i', pv); if (bar && r.dur) bar.style.width = Math.min(100, s / r.dur * 100) + '%';
      $('.pg-l', detail).scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const tcol = t.closest('[data-tcol]');
    if (tcol) {
      const r = byId(state.openId), c = tcol.dataset.tcol;
      r.cols = r.cols.includes(c) ? r.cols.filter(x => x !== c) : [...r.cols, c];
      r.suggest = (r.suggest || []).filter(x => !r.cols.includes(x));
      refreshDetail(); S.setCols(r).catch(err => fail(err, '컬렉션을 저장')); return;
    }
    const acol = t.closest('[data-acol]');
    if (acol) { const r = byId(state.openId); r.cols.push(acol.dataset.acol); r.suggest = r.suggest.filter(x => x !== acol.dataset.acol); refreshDetail(); S.setCols(r).catch(err => fail(err, '컬렉션을 저장')); return; }
    const demo = t.closest('[data-demo]');
    if (demo) { pendingDemo = window.DEMO_LINKS[+demo.dataset.demo]; $('#addUrl').value = pendingDemo.url; checkUrl(); $('#addUrl').focus(); return; }
    const sv = t.closest('[data-save]'); if (sv) return setSave(sv.dataset.save);

    // 보기 전환, 범위, 필터
    if (t.closest('[data-dwname]')) return; // 이름 입력칸을 누를 땐 서랍을 열지 않는다
    const dw = t.closest('[data-drawer]');
    if (dw) return pullDrawer(dw);
    const v = t.closest('[data-view]');
    if (v) { if (v.dataset.view !== state.view) { state.view = v.dataset.view; store.set('pa-view', state.view); render(); } return; }
    const sc = t.closest('[data-scope]');
    if (sc) { leaveHome(); state.scope = sc.dataset.scope; if (state.scope !== 'collections') state.col = null; delete $('#colrow').dataset.mode; render(); return; }
    const col = t.closest('[data-col]');
    if (col) { state.col = col.dataset.col || null; delete $('#colrow').dataset.mode; render(); return; }
    const f = t.closest('[data-f]');
    if (f) {
      const [g, k] = f.dataset.f.split(':');
      if (g === 'fav') state.fav = !state.fav; else { const s = state[g]; s.has(k) ? s.delete(k) : s.add(k); }
      renderFilterPanel(); render(); return;
    }
    const chip = t.closest('[data-chip]');
    if (chip) { const [g, k] = chip.dataset.chip.split(':'); if (g === 'fav') state.fav = false; else state[g].delete(k); if (!$('#fpanel').hidden) renderFilterPanel(); render(); return; }
    const sh = t.closest('[data-shape]');
    if (sh) { state.shape = sh.dataset.shape; store.set('pa-shape', state.shape); $$('[data-shape]').forEach(b => b.setAttribute('aria-pressed', String(b === sh))); layoutVisual(true); return; }
    const is = t.closest('[data-isort]');
    if (is) { const k = is.dataset.isort; state.sort = k === 'title' ? 'title' : (state.sort === 'new' ? 'old' : 'new'); render(); return; }

    // 기록 열기
    const op = t.closest('[data-open]');
    if (op && stage.contains(op)) {
      const id = op.dataset.open;
      if (op.classList.contains('fd') && lastPtr !== 'mouse') {
        const rack = op.parentElement;
        if (rack.dataset.open !== op.dataset.i) { spreadRack(rack, +op.dataset.i); return; }
      }
      if (op.classList.contains('pc-in') && lastPtr !== 'mouse') {
        const pc = op.closest('.pc');
        if (!pc.classList.contains('sel')) { $$('.pc.sel').forEach(x => x.classList.remove('sel')); pc.classList.add('sel'); showTip(op, byId(id)); return; }
      }
      const fl = op.classList.contains('fl') ? op : (op.closest('.fl') || $('.fl', op));
      openDetail(id, fl);
      return;
    }
    // 바깥 클릭으로 닫기
    if (!add.hidden && !t.closest('#add') && !t.closest('#addBtn')) closeAdd();
    if (state.view === 'visual' && !t.closest('.pc')) { $$('.pc.sel').forEach(x => x.classList.remove('sel')); hideTip(); }
  });

  $('#addBtn').addEventListener('click', () => add.hidden ? openAdd() : closeAdd());
  $('#addForm').addEventListener('submit', submitAdd);
  $('#addUrl').addEventListener('input', () => { pendingDemo = null; checkUrl(); });
  $('#fbtn').addEventListener('click', () => $('#fpanel').hidden ? openFilters() : closeFilters());
  $('#fClear').addEventListener('click', () => { state.plat.clear(); state.stat.clear(); state.fav = false; renderFilterPanel(); render(); });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
  $('#job').addEventListener('click', () => { state.stat = new Set(['work']); state.scope = 'all'; render(); });
  $('#reset').addEventListener('click', () => { if (S.mode !== 'demo') return; S.reset(); resetFilters(); render(); toast('예시 데이터로 되돌렸어요.'); });
  let qT = 0;
  $('#q').addEventListener('input', e => { leaveHome(); clearTimeout(qT); qT = setTimeout(() => { state.q = e.target.value; render(); }, 140); });
  document.addEventListener('submit', e => {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault();
    const n = f.elements.n.value.trim(); if (!n) return;
    if (S.collections.some(c => c.name === n && c.id !== state.col)) { toast('같은 이름의 컬렉션이 이미 있어요.'); return; }
    const job = f.dataset.form === 'newcol'
      ? S.addCollection(n).then(c => { state.col = c.id; toast(`‘${n}’ 컬렉션을 만들었어요.`); })
      : S.renameCollection(S.collections.find(c => c.id === state.col), n).then(() => toast('컬렉션 이름을 바꿨어요.'));
    job.then(() => { delete $('#colrow').dataset.mode; render(); }).catch(err => fail(err, '컬렉션을 저장'));
  });

  /* ── 홈: 카드 목록함 ─────────────────── */
  const homeEl = $('#home');
  const atHome = () => !homeEl.hidden;
  const TABS = ['var(--tab-red)', 'var(--tab-orange)', 'var(--tab-blue)', 'var(--tab-green)', 'var(--tab-cream)'];
  // 서랍마다 어떤 기록이 들어 있는지와, 열면 어떤 보기로 가는지
  function drawers() {
    const R = S.records, by = f => R.filter(f);
    const d = [
      { id: 'all', name: '전체 기록', list: R, go: () => {} },
      { id: 'yt', name: 'YouTube', list: by(r => r.platform === 'youtube'), go: () => state.plat.add('yt') },
      { id: 'sh', name: 'Shorts', list: by(r => r.platform === 'shorts'), go: () => state.plat.add('sh') },
      { id: 'ig', name: 'Instagram', list: by(r => PLAT[r.platform].grp === 'ig'), go: () => state.plat.add('ig') },
      { id: 'web', name: '웹 페이지', list: by(r => r.platform === 'web'), go: () => state.plat.add('web') },
      { id: 'archive', name: '아카이브', list: by(r => r.save === 'archive'), go: () => { state.scope = 'archive'; } },
      { id: 'bookmark', name: '북마크', list: by(r => r.save === 'bookmark'), go: () => { state.scope = 'bookmark'; } },
      { id: 'fav', name: '즐겨찾기', list: by(r => r.fav), go: () => { state.fav = true; } },
      ...S.collections.map(c => ({ id: 'col:' + c.id, name: c.name, list: by(r => r.cols.includes(c.id)), go: () => { state.scope = 'collections'; state.col = c.id; } }))
    ];
    if (S.collections.length) d.push({ id: 'col:__none', name: '미정리', list: by(r => !r.cols.length), go: () => { state.scope = 'collections'; state.col = '__none'; } });
    // 기본 서랍은 내가 붙인 이름이 있으면 그걸 쓴다 (원래 이름은 def에 남겨 둔다)
    const nm = S.drawerNames ? S.drawerNames() : {};
    d.forEach(x => { x.coll = x.id.startsWith('col:') && x.id !== 'col:__none'; if (!x.coll) { x.def = x.name; if (nm[x.id]) x.name = nm[x.id]; } });
    return d;
  }
  // 서랍마다 다른 나뭇조각: 나뭇결 위치와 밝기를 번호로 정해 늘 같은 모양이 나온다
  const woodOf = i => {
    const h = (i * 2654435761 >>> 0) % 1000;
    const tone = (h % 17 - 8) / 100; // -0.08 ~ 0.08
    return `--gx:${(i * 137) % 420}px;--gy:${(i * 71) % 240}px;--lt:${Math.max(0, tone).toFixed(2)};--dk:${Math.max(0, -tone * 1.4).toFixed(2)}`;
  };
  function renderHome() {
    const d = drawers();
    // 서랍장이 네모나게 차도록 빈 서랍을 채운다. 첫 빈칸은 늘 「+ 새 서랍」이라 꽉 차면 한 줄을 더 낸다
    const pad = (4 - d.length % 4) % 4 || 4;
    // 서랍 이름을 고치는 중에 다시 그려도 입력하던 글자는 그대로 둔다
    const dwIn = $('[data-dwname]', homeEl), dwTyping = dwIn && document.activeElement === dwIn;
    if (dwIn && dwIn.dataset.dwname === dwEdit) dwDraft = dwIn.value;
    const nameField = (id, val, label) => `<input class="dw-name-in" data-dwname="${esc(id)}" value="${esc(dwDraft ?? val)}" maxlength="20" autocomplete="off" spellcheck="false" aria-label="${label}">`;
    const recent = l => l.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no - a.no).slice(0, 3);
    // 전체 서랍과 가장 많이 든 컬렉션 서랍은 살짝 열어 둔다
    const cols = d.filter(x => x.id.startsWith('col:') && x.id !== 'col:__none' && x.list.length).sort((a, b) => b.list.length - a.list.length);
    const ajar = colorMode ? new Set() : new Set(['all', cols[0] && cols[0].id]);
    const one = (x, i) => {
      const cards = recent(x.list).map((r, k) => `<i style="--i:${k};--t:${TABS[(r.no + k) % TABS.length]}">${esc(r.title)}</i>`).join('');
      const tint = colorFor === x.id ? (colorDraft || defColor(x.id)) : drawerColor(x.id);
      const name = dwEdit === x.id ? nameField(x.id, x.name, `${x.name} 서랍 이름`)
        : `<button type="button" class="dw-name" data-act="dwRename" data-id="${esc(x.id)}" title="이름 바꾸기" aria-label="${esc(x.name)} 서랍 이름 바꾸기">${esc(x.name)}</button>`;
      // 서랍 앞판 전체는 여는 버튼, 그 위 라벨 글자는 이름 바꾸기 버튼
      return `<div class="dw ${x.list.length ? '' : 'is-empty'} ${ajar.has(x.id) && x.list.length ? 'ajar' : ''} ${colorFor === x.id ? 'picking' : ''}" data-drawer="${esc(x.id)}">
        <span class="dw-slot"></span><span class="dw-cards" aria-hidden="true">${cards}</span>
        <span class="dw-front" style="${woodOf(i)}"><button type="button" class="dw-hit" aria-label="${esc(x.name)} 서랍, ${colorMode ? '색 바꾸기' : `기록 ${x.list.length}건 열기`}"></button><span class="dw-label"><span class="dw-card" style="--t:${tint}"><span class="tab"></span><span class="tx">${name}<small>${pad4(x.list.length)}</small></span></span></span><span class="dw-pull"></span></span>
      </div>`;
    };
    const blankOne = `<span class="dw blank" aria-hidden="true"><span class="dw-slot"></span><span class="dw-front"><span class="dw-label"><span class="dw-card"><span class="tab"></span></span></span><span class="dw-pull"></span></span></span>`;
    const addOne = `<div class="dw blank dw-new">
        <span class="dw-slot"></span><span class="dw-front" style="${woodOf(d.length)}"><button type="button" class="dw-hit" data-act="dwAdd" aria-label="새 서랍 추가"></button><span class="dw-label"><span class="dw-card"><span class="tab"></span><span class="tx">${dwEdit === '__new' ? nameField('__new', '', '새 서랍 이름') : '<span class="dw-plus" aria-hidden="true">+ 새 서랍</span>'}</span></span></span><span class="dw-pull"></span></span>
      </div>`;
    const blank = addOne + blankOne.repeat(pad - 1);
    // 글 없이 서랍장 하나만. 아래에는 소장품 번호처럼 숫자 한 줄.
    // 이름을 고치는 중에 다시 그려도 입력하던 글자는 그대로 둔다
    const nameIn = $('[data-nameform] input', homeEl), typing = nameIn && document.activeElement === nameIn;
    if (nameIn) nameDraft = nameIn.value;
    const cur = colorFor && d.find(x => x.id === colorFor);
    homeEl.innerHTML = `<div class="home-in">
      <div class="home-top">${titleHTML()}
        <button type="button" class="color-tog" data-act="colorMode" aria-pressed="${colorMode}"><span class="color-dots" aria-hidden="true"><i></i><i></i><i></i></span>${colorMode ? 'DONE' : 'COLOR'}</button></div>
      <div class="cab ${colorMode ? 'tinting' : ''}"><span class="cab-plate" aria-hidden="true">KEPT</span>
        <div class="cab-body"><div class="cab-grid">${d.map(one).join('')}${blank}</div></div>
        ${cur ? cpopHTML(cur) : ''}</div>
      <p class="home-cap" aria-label="기록 ${S.records.length}건, 컬렉션 ${S.collections.length}개">${colorMode ? '<span>SELECT A DRAWER</span>' : `<span>${pad4(S.records.length)}</span><i></i><span>${String(S.collections.length).padStart(2, '0')}</span>`}</p>
    </div>`;
    const el = typing && $('[data-nameform] input', homeEl);
    if (el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }
    const di = $('[data-dwname]', homeEl);
    if (di && dwTyping) { di.focus({ preventScroll: true }); di.setSelectionRange(di.value.length, di.value.length); }
    if (cur) placeCpop();
  }

  /* 서랍 이름 바꾸기와 새 서랍: 라벨 글자를 누르면 그 자리에서 입력칸이 된다.
     Enter나 바깥을 누르면 저장, Esc는 취소. 컬렉션 서랍은 컬렉션 이름이 바뀌고, 새 서랍은 새 컬렉션이 된다 */
  let dwEdit = null, dwDraft = null, dwSaving = false;
  function startDw(id) {
    dwEdit = id; dwDraft = null; renderHome();
    const i = $('[data-dwname]', homeEl); if (i) { i.focus({ preventScroll: true }); i.select(); }
  }
  function endDw(focusId) {
    dwEdit = null; dwDraft = null; renderHome();
    const b = focusId && (focusId === '__new' ? $('.dw.dw-new .dw-hit', homeEl) : $(`.dw-name[data-id="${CSS.escape(focusId)}"]`, homeEl));
    if (b) b.focus({ preventScroll: true });
  }
  async function commitDw(input) {
    if (dwSaving || !input || input.dataset.dwname !== dwEdit) return;
    const id = dwEdit, val = input.value.replace(/\s+/g, ' ').trim();
    const x = drawers().find(y => y.id === id);
    const taken = n => S.collections.some(c => c.name === n && 'col:' + c.id !== id);
    try {
      dwSaving = true;
      if (id === '__new') {
        if (!val) return endDw('__new');
        if (taken(val)) { toast('같은 이름의 서랍이 이미 있어요.'); return input.focus(); }
        const c = await S.addCollection(val);
        dwEdit = null; dwDraft = null; render({ flip: false });
        toast(`‘${val}’ 서랍을 만들었어요.`);
        const b = $(`.dw-name[data-id="${CSS.escape('col:' + c.id)}"]`, homeEl); if (b) b.focus({ preventScroll: true });
        const el = $(`.dw[data-drawer="${CSS.escape('col:' + c.id)}"]`, homeEl);
        if (el && !reduce.matches) el.animate([{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: EASE });
        return;
      }
      if (!x) return endDw();
      if (x.coll) {
        const c = S.collections.find(y => 'col:' + y.id === id);
        if (!val || val === c.name) return endDw(id);
        if (taken(val)) { toast('같은 이름의 서랍이 이미 있어요.'); return input.focus(); }
        await S.renameCollection(c, val);
        dwEdit = null; dwDraft = null; render({ flip: false });
        toast('서랍 이름을 바꿨어요.');
      } else {
        const next = !val || val === x.def ? null : val; // 비우면 원래 이름으로
        if ((S.drawerNames()[id] || null) === next) return endDw(id);
        await S.setDrawerName(id, next);
        dwEdit = null; dwDraft = null; renderHome();
        toast(next ? '서랍 이름을 바꿨어요.' : `‘${x.def}’ 원래 이름으로 돌렸어요.`);
      }
      const b = $(`.dw-name[data-id="${CSS.escape(id)}"]`, homeEl); if (b) b.focus({ preventScroll: true });
    } catch (err) { fail(err, '서랍 이름을 저장'); }
    finally { dwSaving = false; }
  }
  homeEl.addEventListener('keydown', e => {
    const i = e.target.closest('[data-dwname]'); if (!i) return;
    if (e.key === 'Enter') { e.preventDefault(); commitDw(i); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endDw(i.dataset.dwname); }
  });
  // 바깥을 누르면 저장 (Esc로 닫을 때는 이미 입력칸이 사라져 저장하지 않는다)
  homeEl.addEventListener('focusout', e => {
    const i = e.target.closest && e.target.closest('[data-dwname]'); if (!i) return;
    setTimeout(() => { if (document.body.contains(i) && document.activeElement !== i) commitDw(i); }, 0);
  });

  /* 서랍 색: COLOR를 누르고 서랍을 고르면 팔레트, 색 고르개, 색상 코드 입력칸이 열린다 */
  const SWATCHES = ['#c8463a', '#e39a4e', '#e8c25a', '#9dbb8f', '#5f8a6b', '#8fb6d3', '#3f6e8c', '#7a5c9e', '#d98fa6', '#a66c3b', '#5a3519', '#eaddb9'];
  const DEF_HEX = { 'var(--tab-red)': '#c8463a', 'var(--tab-orange)': '#e39a4e', 'var(--tab-blue)': '#8fb6d3', 'var(--tab-green)': '#9dbb8f', 'var(--tab-cream)': '#eaddb9' };
  let colorMode = false, colorFor = null, colorDraft = null;
  const defColor = id => DEF_HEX[TABS[Math.max(0, drawers().findIndex(x => x.id === id)) % TABS.length]];
  const drawerColor = id => S.colors()[id] || defColor(id);
  function cpopHTML(x) {
    const c = colorDraft || drawerColor(x.id);
    return `<div class="cpop" role="dialog" aria-label="${esc(x.name)} 서랍 색" data-cpop>
      <p class="cpop-h"><span class="cpop-now" style="background:${c}"></span><b>${esc(x.name)}</b></p>
      <div class="cpop-sw">${SWATCHES.map(h => `<button type="button" data-sw="${h}" style="--c:${h}" aria-label="${h}" aria-pressed="${h === c}"></button>`).join('')}</div>
      <div class="cpop-row">
        <label class="cpop-pick" title="모든 색 고르기"><input type="color" value="${c}" data-cpick aria-label="색 고르기"></label>
        <label class="cpop-hex"><span aria-hidden="true">#</span><input value="${c.slice(1).toUpperCase()}" maxlength="7" spellcheck="false" autocomplete="off" data-chex aria-label="색상 코드"></label>
      </div>
      <div class="cpop-act"><button type="button" class="btn-text" data-act="colorReset">기본색</button><span></span><button type="button" class="btn-text" data-act="colorCancel">취소</button><button type="button" class="btn-ink" data-act="colorSave">완료</button></div>
    </div>`;
  }
  function placeCpop() {
    const pop = $('[data-cpop]', homeEl), btn = $(`.dw[data-drawer="${CSS.escape(colorFor)}"]`, homeEl), cab = $('.cab', homeEl);
    if (!pop || !btn) return;
    const c = cab.getBoundingClientRect(), b = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.min(Math.max(b.left - c.left + b.width / 2 - pw / 2, -8), c.width - pw + 8);
    const below = b.bottom - c.top + 8, above = b.top - c.top - ph - 8;
    pop.style.left = left + 'px';
    const fitsBelow = b.bottom + 8 + ph <= innerHeight - 8, fitsAbove = b.top - 8 - ph >= 8;
    pop.style.top = (fitsBelow || !fitsAbove ? below : above) + 'px';
  }
  // 고르는 동안 서랍 라벨 색을 바로 바꿔 보여 준다
  function previewColor(hex, from) {
    colorDraft = hex;
    const pop = $('[data-cpop]', homeEl); if (!pop) return;
    const card = $(`.dw[data-drawer="${CSS.escape(colorFor)}"] .dw-card`, homeEl); if (card) card.style.setProperty('--t', hex);
    $('.cpop-now', pop).style.background = hex;
    $$('[data-sw]', pop).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sw === hex)));
    if (from !== 'pick') $('[data-cpick]', pop).value = hex;
    if (from !== 'hex') { const h = $('[data-chex]', pop); h.value = hex.slice(1).toUpperCase(); h.removeAttribute('aria-invalid'); }
  }
  function openColor(id) { colorFor = id; colorDraft = null; renderHome(); const s = $('[data-cpop] [aria-pressed="true"]', homeEl) || $('[data-chex]', homeEl); if (s) s.focus({ preventScroll: true }); }
  function closeColor() { const id = colorFor; colorFor = null; colorDraft = null; renderHome(); const b = id && $(`.dw[data-drawer="${CSS.escape(id)}"] .dw-hit`, homeEl); if (b) b.focus({ preventScroll: true }); }
  function saveColor(hex) {
    const id = colorFor, val = hex && hex !== defColor(id) ? hex : null;
    if ((S.colors()[id] || null) === val) return closeColor();
    S.setColor(id, val).then(() => { closeColor(); toast(val ? '서랍 색을 바꿨어요.' : '기본색으로 돌렸어요.'); }).catch(err => fail(err, '서랍 색을 저장'));
  }
  homeEl.addEventListener('click', e => {
    const sw = e.target.closest('[data-sw]'); if (sw) previewColor(sw.dataset.sw);
  });
  homeEl.addEventListener('input', e => {
    if (e.target.matches('[data-cpick]')) previewColor(e.target.value.toLowerCase(), 'pick');
    if (e.target.matches('[data-chex]')) {
      const h = window.normHex(e.target.value);
      if (h) { e.target.removeAttribute('aria-invalid'); previewColor(h, 'hex'); } else e.target.setAttribute('aria-invalid', 'true');
    }
  });
  homeEl.addEventListener('keydown', e => {
    if (!e.target.closest('[data-cpop]')) return;
    if (e.key === 'Enter') { e.preventDefault(); const h = $('[data-chex]', homeEl); if (window.normHex(h.value)) saveColor(window.normHex(h.value)); else toast('색상 코드는 #C8463A처럼 6자리로 적어 주세요.'); }
    if (e.key === 'Escape') { e.stopPropagation(); closeColor(); }
  });
  document.addEventListener('pointerdown', e => {
    if (!colorFor || e.target.closest('[data-cpop]') || e.target.closest('.dw') || e.target.closest('.color-tog')) return;
    closeColor();
  });
  window.addEventListener('resize', () => { if (colorFor) placeCpop(); });
  /* 서랍장 이름: 처음엔 비어 있는 입력칸(커서가 깜빡인다), 저장하면 글자, 누르면 다시 고친다 */
  let nameEditing = false, nameDraft = null;
  function titleHTML() {
    const name = S.name();
    if (name && !nameEditing) return `<h1 class="home-title"><button type="button" class="name-btn" data-act="nameEdit" title="이름 바꾸기">${esc(name)}</button></h1>`;
    const v = nameDraft ?? name;
    return `<form class="home-title name-form" data-nameform>
        <input name="n" value="${esc(v)}" maxlength="24" autocomplete="off" spellcheck="false" aria-label="서랍장 이름" placeholder="">
        <button type="submit" class="name-save">SAVE</button>
      </form>`;
  }
  function focusName() {
    const el = $('[data-nameform] input', homeEl); if (!el) return;
    el.focus({ preventScroll: true }); el.select();
  }
  function endNameEdit() { nameEditing = false; nameDraft = null; renderHome(); const b = $('.name-btn', homeEl); if (b) b.focus({ preventScroll: true }); }
  homeEl.addEventListener('submit', e => {
    const f = e.target.closest('[data-nameform]'); if (!f) return;
    e.preventDefault();
    const n = f.elements.n.value.replace(/\s+/g, ' ').trim();
    if (!n) { toast('서랍장 이름을 적어 주세요.'); return f.elements.n.focus(); }
    if (n === S.name()) return endNameEdit();
    const btn = $('.name-save', f); btn.disabled = true;
    S.setName(n).then(() => { endNameEdit(); toast('이름을 저장했어요.'); }).catch(err => { btn.disabled = false; fail(err, '이름을 저장'); });
  });
  homeEl.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !e.target.closest('[data-nameform]') || !S.name()) return;
    e.stopPropagation(); endNameEdit();
  });
  function showHome() {
    homeEl.hidden = false; document.body.classList.add('at-home');
    $$('.scope button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    renderHome(); window.scrollTo(0, 0);
    if (!S.name() && introGone) focusName(); // 처음 온 사람: 이름 칸에 커서가 깜빡인다
  }

  /* ── 첫 화면: KEPT ARCHIVING ──────────── */
  // 보관한 기록의 썸네일(올린 표지 > 유튜브 썸네일 > 기본 표지)이 깊은 곳에서 천천히 다가온다
  const introEl = $('#intro'), field = $('#introField');
  let introGone = false, flies = [], flyRaf = 0, rush = 0, dataReady = false;
  function introFeed(records) {
    $('#introCount').textContent = `${pad4(records.length)} RECORDS`;
    const nm = S.name && S.name();
    $('#introOwner').textContent = nm || 'PERSONAL ARCHIVE';
    if (!records.length || introGone) return;
    const pool = records.slice().sort(() => Math.random() - .5);
    const n = Math.min(18, Math.max(10, pool.length));
    const W = innerWidth;
    for (let k = 0; k < n; k++) {
      const r = pool[k % pool.length], c = coverFor(r), img = new Image();
      img.alt = ''; img.decoding = 'async'; img.src = c.url;
      const base = Math.max(84, Math.min(170, W * .1)) * (c.ratio < 1 ? .8 : 1);
      img.style.width = base + 'px'; img.style.height = Math.round(base / c.ratio) + 'px';
      field.appendChild(img);
      const f = { el: img, w: base, h: base / c.ratio, a: 0, rr: 0, z: 0 };
      spawn(f, reduce.matches ? 1 + Math.random() * 1.4 : .9 + (k / n) * 2.3);
      flies.push(f);
    }
    if (reduce.matches) { place(); flies.forEach(f => { f.el.style.opacity = '1'; }); }
    else if (!flyRaf) { let t0 = performance.now(); const step = now => { const dt = Math.min(50, now - t0) / 1000; t0 = now; tick(dt); flyRaf = requestAnimationFrame(step); }; flyRaf = requestAnimationFrame(step); }
  }
  function spawn(f, z) {
    f.a = Math.random() * Math.PI * 2;
    f.rr = .72 + Math.random() * .6; // 가운데 글자 둘레는 비워 둔다
    f.z = z;
  }
  function place() {
    const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
    flies.forEach(f => {
      const s = 1 / f.z, x = cx + Math.cos(f.a) * f.rr * R * .62 * s, y = cy + Math.sin(f.a) * f.rr * R * .5 * s;
      // 멀리 있을 땐 흐리게, 가까이 오면 또렷하게, 너무 가까우면 사라진다
      const op = Math.min(1, (3.3 - f.z) * 1.4) * Math.min(1, (f.z - .45) * 3);
      f.el.style.opacity = String(Math.max(0, op));
      f.el.style.zIndex = String(Math.round(100 - f.z * 10));
      f.el.style.transform = `translate(${x - f.w / 2}px, ${y - f.h / 2}px) scale(${s})`;
    });
  }
  function tick(dt) {
    const speed = .085 + rush;
    flies.forEach(f => { f.z -= speed * dt * f.z; if (f.z < .45 && !rush) spawn(f, 3.2); });
    place();
  }
  function closeIntro() {
    if (introGone || introEl.classList.contains('leaving')) return;
    introEl.classList.add('leaving');
    const done = () => {
      introGone = true; cancelAnimationFrame(flyRaf); flyRaf = 0;
      introEl.hidden = true; field.textContent = ''; flies = [];
      document.body.classList.remove('at-intro');
      if (dataReady) afterIntro();
    };
    if (reduce.matches) { introEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.then(done); return; }
    rush = 2.4; // 썸네일이 한꺼번에 다가오며 흩어진다
    $('.intro-title', introEl).animate([{ transform: 'none', opacity: 1, letterSpacing: '-.015em' }, { transform: 'scale(1.06)', opacity: 0, letterSpacing: '.04em' }], { duration: 560, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    $$('.intro-plus, .intro-corner, .intro-go', introEl).forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }));
    introEl.animate([{ backgroundColor: getComputedStyle(introEl).backgroundColor }, { backgroundColor: getComputedStyle(introEl).backgroundColor, offset: .55 }, { backgroundColor: 'transparent' }], { duration: 820, easing: 'ease-in', fill: 'forwards' });
    field.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0 }], { duration: 820, fill: 'forwards' }).finished.then(done);
  }
  // 첫 화면을 닫고 데이터도 준비되면: 서랍장 등장, 자동 보관 안내, 클립보드 확인
  function afterIntro() { enterCabinet(); offerClip(); setTimeout(checkClipboard, 400); }
  // 서랍장이 한 칸씩 채워지는 장면 (첫 화면을 닫은 뒤 한 번)
  function enterCabinet() {
    if (!atHome()) return;
    if (!reduce.matches) {
      $$('.dw', homeEl).forEach((el, i) => el.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 60 + i * 30, easing: EASE, fill: 'backwards' }));
      $$('.home-top, .home-cap', homeEl).forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 200, fill: 'backwards' }));
    }
    if (!S.name()) focusName();
  }
  introEl.addEventListener('click', closeIntro);
  introEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); closeIntro(); } });
  document.body.classList.add('at-intro');
  introEl.focus({ preventScroll: true });
  function leaveHome() {
    if (!atHome()) return false;
    homeEl.hidden = true; document.body.classList.remove('at-home');
    colorMode = false; colorFor = null; colorDraft = null; dwEdit = null; dwDraft = null;
    homeEl.getAnimations({ subtree: true }).forEach(a => a.cancel());
    return true;
  }
  let pulling = false;
  function pullDrawer(btn) {
    if (pulling) return;
    if (colorMode && btn.classList.contains('dw')) return btn.dataset.drawer === colorFor ? null : openColor(btn.dataset.drawer);
    const d = drawers().find(x => x.id === btn.dataset.drawer); if (!d) return;
    const open = () => {
      resetFilters(); d.go(); leaveHome(); render({ flip: false });
      if (!reduce.matches) {
        $$('.tools, #colrow:not([hidden]), #chips').forEach(el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: EASE }));
        stage.animate([{ opacity: 0, transform: 'translateY(26px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: EASE });
      }
      stage.focus({ preventScroll: true });
    };
    const isDrawer = btn.classList.contains('dw');
    if (reduce.matches || !isDrawer) {
      if (reduce.matches) return open();
      // 큰 버튼: 서랍장 전체가 다가오며 열린다
      pulling = true;
      $('.cab', homeEl).animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.08) translateY(-10px)', opacity: 0 }], { duration: 420, easing: EASE, fill: 'forwards' });
      homeEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).finished.then(() => { pulling = false; open(); });
      return;
    }
    pulling = true;
    btn.classList.add('pulling');
    const front = $('.dw-front', btn), cards = $$('.dw-cards i', btn);
    // 1단계: 서랍을 끝까지 당긴다
    front.animate([{ transform: getComputedStyle(front).transform === 'none' ? 'none' : getComputedStyle(front).transform }, { transform: 'translateZ(120px) translateY(32%)' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
    cards.forEach((c, i) => c.animate([{ transform: `translateY(${i * 3}px)` }, { transform: `translateY(${-70 + i * 16}%)` }], { duration: 460, delay: 60 + i * 50, easing: EASE, fill: 'forwards' }));
    // 2단계: 서랍 안으로 들어가듯 확대하며 아카이브로 넘어간다
    const cab = $('.cab', homeEl), cr = cab.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const ox = br.left + br.width / 2 - cr.left, oy = br.top + br.height / 2 - cr.top;
    cab.style.transformOrigin = `${ox}px ${oy}px`;
    const zoom = cab.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: .35 }, { transform: 'scale(4.2)', opacity: 0 }], { duration: 980, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards' });
    $$('.home-cap, .home-title', homeEl).forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' }));
    zoom.finished.then(() => { cab.style.transformOrigin = ''; pulling = false; open(); });
  }

  /* 설정: 화면 모드 (시스템, 라이트, 다크) */
  const setBtn = $('#setBtn'), setPop = $('#setPop');
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
    $$('[data-theme-set]', setPop).forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeSet === (t || 'system'))));
  }
  applyTheme(store.get('kept-theme', 'system'));
  const closeSet = focus => { setPop.hidden = true; setBtn.setAttribute('aria-expanded', 'false'); if (focus) setBtn.focus(); };
  setBtn.addEventListener('click', () => {
    const open = setPop.hidden;
    setPop.hidden = !open; setBtn.setAttribute('aria-expanded', String(open));
    if (open) $('[aria-checked="true"]', setPop).focus();
  });
  setPop.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-set]'); if (!b) return;
    const t = b.dataset.themeSet;
    if (t === 'system') store.del('kept-theme'); else store.set('kept-theme', t);
    applyTheme(t);
  });
  document.addEventListener('pointerdown', e => { if (!setPop.hidden && !e.target.closest('.set')) closeSet(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !setPop.hidden) { e.stopImmediatePropagation(); closeSet(true); } }, true);

  /* ── 복사한 링크 자동 보관 ─────────────
     웹사이트는 윈도우 클립보드 '기록'을 읽을 수 없어서, KEPT 탭으로 돌아올 때 마지막으로 복사한 링크 하나를 본다.
     켠 뒤에 새로 복사한 링크만 보관하고, 같은 링크는 한 번만. 페이지에서 Ctrl+V로 붙여 넣어도 바로 보관한다. */
  const clipToggle = $('#clipToggle'), clipNote = $('#clipNote');
  let clipLast = store.get('kept-clip-last', '');
  const clipOn = () => store.get('kept-clip-auto', 'on') === 'on';
  const canReadClip = () => !!(navigator.clipboard && navigator.clipboard.readText && navigator.permissions);
  async function clipPerm() {
    if (!canReadClip()) return 'unsupported';
    try { return (await navigator.permissions.query({ name: 'clipboard-read' })).state; } catch (e) { return 'unsupported'; }
  }
  async function syncClipUI() {
    const p = await clipPerm();
    clipToggle.disabled = p === 'unsupported';
    clipToggle.checked = p === 'granted' && clipOn();
    clipNote.textContent = p === 'unsupported' ? '이 브라우저는 클립보드를 읽을 수 없어요. 페이지에서 Ctrl+V로 붙여 넣으면 바로 보관돼요.'
      : p === 'denied' ? '브라우저에서 클립보드 권한이 막혀 있어요. 주소창 왼쪽 아이콘에서 클립보드를 허용해 주세요.'
      : 'Ctrl+V로 붙여 넣어도 바로 보관돼요.';
  }
  // 권한을 받고, 지금 클립보드에 있는 건 기준으로만 삼는다 (켜기 전 복사한 것까지 쓸어 담지 않도록)
  async function enableClip() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      clipLast = text; store.set('kept-clip-last', text); store.set('kept-clip-auto', 'on');
      toast('켜졌어요. 링크를 복사하고 KEPT로 돌아오면 바로 보관해요.');
    } catch (e) { store.set('kept-clip-auto', 'off'); }
    syncClipUI();
  }
  clipToggle.addEventListener('change', () => {
    if (clipToggle.checked) enableClip();
    else { store.set('kept-clip-auto', 'off'); syncClipUI(); }
  });
  setBtn.addEventListener('click', syncClipUI);
  async function quickSave(text, how) {
    const p = window.parseLink(String(text || '').trim()); if (!p) return false;
    const dup = S.records.find(r => r.key === p.key);
    if (dup) { if (how === 'paste') toast('이미 보관한 링크예요.', { label: '열기', fn: () => openDetail(dup.id) }); return false; }
    let r;
    try { r = await S.add({ p, save: 'archive' }); }
    catch (err) { if (!err.dup) fail(err, '링크를 보관'); return false; }
    if (atHome()) renderHome();
    else { if (!results().some(x => x.id === r.id)) resetFilters(); render({ newId: r.id }); }
    renderJobs();
    toast(`${how === 'clip' ? '복사한' : '붙여 넣은'} 링크를 ${acc(r)}로 보관했어요. 분석이 끝나면 서랍에 넣어 둘게요.`, {
      label: '되돌리기',
      fn: () => S.remove(r).then(() => { if (atHome()) renderHome(); else render({ flip: false }); renderJobs(); toast('보관을 취소했어요.'); }).catch(err => fail(err, '되돌리'))
    });
    return true;
  }
  let clipBusy = false;
  async function checkClipboard() {
    if (clipBusy || !S || !dataReady || !introGone || !clipOn() || document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (await clipPerm() !== 'granted') return;
    clipBusy = true;
    try {
      let text = '';
      try { text = (await navigator.clipboard.readText()).trim(); } catch (e) { return; }
      if (!text || text === clipLast || text.length > 2048) return;
      clipLast = text; store.set('kept-clip-last', text);
      await quickSave(text, 'clip');
    } finally { clipBusy = false; }
  }
  addEventListener('focus', () => setTimeout(checkClipboard, 120));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(checkClipboard, 120); });
  document.addEventListener('paste', e => {
    if (!S || !dataReady || (e.target.closest && e.target.closest('input, textarea, [contenteditable=true]'))) return;
    const text = (e.clipboardData && e.clipboardData.getData('text') || '').trim();
    if (!window.parseLink(text)) return;
    e.preventDefault();
    if (!introGone) closeIntro();
    clipLast = text; store.set('kept-clip-last', text);
    quickSave(text, 'paste');
  });
  // 처음 한 번: 첫 화면을 지나 서랍장에 오면 자동 보관을 켤지 물어본다
  async function offerClip() {
    if (store.get('kept-clip-asked', false) || !clipOn()) return;
    const p = await clipPerm();
    if (p === 'granted') { store.set('kept-clip-asked', true); return; }
    if (p !== 'prompt') return;
    // 다른 알림에 가려지면 다음에 다시 묻는다. 끝까지 보였거나 켜기를 누르면 그때 '물어봤음'으로 남긴다
    setTimeout(() => {
      toast('복사한 링크를 자동으로 보관할까요? 켜 두면 KEPT로 돌아올 때 바로 저장돼요.', { label: '켜기', fn: () => { store.set('kept-clip-asked', true); enableClip(); } });
      const g = toastGen;
      setTimeout(() => { if (toastGen === g) store.set('kept-clip-asked', true); }, 5800);
    }, 1400);
  }

  // 키포인트 블록만 다시 그리고 포커스를 옮긴다
  function renderKp(r, focusSel) {
    const blk = $('[data-blk="kp"]', detail); if (!blk || !r) return;
    blk.innerHTML = kpHTML(r);
    const f = focusSel && $(focusSel, blk); if (f) f.focus({ preventScroll: false });
  }
  // 내 키포인트 추가
  document.addEventListener('submit', e => {
    const f = e.target.closest('[data-kpform]'); if (!f) return;
    e.preventDefault();
    const r = byId(state.openId); if (!r) return;
    const el = f.elements;
    const t = el.t ? window.parseClock(el.t.value) : null;
    const h = el.h.value.trim(), b = el.b.value.trim();
    if (Number.isNaN(t)) { toast('시각은 1:23처럼 분:초로 적어 주세요.'); return el.t.focus(); }
    if (t != null && r.dur && t > r.dur) { toast(`영상 길이(${fmtDur(r.dur)})보다 뒤 시각이에요.`); return el.t.focus(); }
    if (!h) { toast('제목을 적어 주세요.'); return el.h.focus(); }
    const prev = (r.mine || []).slice();
    r.mine = [...prev, [t, h, b]];
    state.kpAdd = false; state.kpOpen = true; store.set('kept-kp-open', true);
    renderKp(r, '[data-act="kpAdd"]');
    S.update(r, ['mine']).then(() => toast('키포인트를 추가했어요.')).catch(err => { r.mine = prev; renderKp(r); fail(err, '키포인트를 저장'); });
  });

  // 메모 자동 저장
  let noteT = 0;
  document.addEventListener('input', e => {
    if (e.target.id !== 'note') return;
    const r = byId(state.openId); if (!r) return;
    clearTimeout(noteT);
    $('#noteSaved').textContent = '저장 중';
    noteT = setTimeout(() => {
      r.note = e.target.value;
      S.update(r, ['note']).then(() => { const s = $('#noteSaved'); if (s) s.textContent = '저장됨'; })
        .catch(err => { const s = $('#noteSaved'); if (s) s.textContent = '저장하지 못했어요'; console.error(err); });
    }, 600);
  });

  // File View: 손가락으로 넘기듯 벌어지는 선반
  stage.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const fd = e.target.closest('.fd');
    if (fd) { const rack = fd.parentElement; if (rack.dataset.open !== fd.dataset.i) spreadRack(rack, +fd.dataset.i); }
    const pc = e.target.closest('.pc');
    if (pc) showTip($('.pc-in', pc), byId(pc.dataset.id));
  });
  stage.addEventListener('pointerout', e => {
    const rack = e.target.closest('.rack');
    if (rack && e.pointerType === 'mouse' && !rack.contains(e.relatedTarget)) closeRack(rack);
    const pc = e.target.closest('.pc');
    if (pc && !pc.contains(e.relatedTarget) && !pc.classList.contains('sel')) hideTip();
  });
  stage.addEventListener('focusin', e => {
    const fd = e.target.closest('.fd'); if (fd) spreadRack(fd.parentElement, +fd.dataset.i);
    const pc = e.target.closest('.pc'); if (pc) showTip(e.target, byId(pc.dataset.id));
  });
  stage.addEventListener('focusout', e => {
    const rack = e.target.closest('.rack'); if (rack && !rack.contains(e.relatedTarget)) closeRack(rack);
    if (e.target.closest('.pc')) hideTip();
  });
  stage.addEventListener('scroll', hideTip, true);
  stage.addEventListener('keydown', e => {
    const fd = e.target.closest('.fd');
    if (fd && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const sib = e.key === 'ArrowRight' ? fd.nextElementSibling : fd.previousElementSibling;
      if (sib) sib.focus();
    }
    const row = e.target.closest('tr.row');
    if (row && e.key === 'Enter') openDetail(row.dataset.open, row);
  });
  // Visual View 시차
  stage.addEventListener('pointermove', e => {
    if (state.view === 'visual' && finePtr.matches && !reduce.matches) {
      const vis = $('#vis'); if (!vis) return;
      const b = vis.getBoundingClientRect();
      par.tx = ((e.clientX - b.left) / b.width - 0.5) * -2; par.ty = ((e.clientY - b.top) / b.height - 0.5) * -2;
      if (!par.raf) par.raf = requestAnimationFrame(parTick);
    }
    if (state.view === 'index' && finePtr.matches) {
      const row = e.target.closest('tr.row'), pk = $('#peek');
      if (!row) { pk.hidden = true; return; }
      const r = byId(row.dataset.id);
      if (pk.dataset.id !== r.id) { pk.innerHTML = coverImg(r); pk.dataset.id = r.id; }
      pk.hidden = false;
      const x = e.clientX + 24, y = e.clientY + 18;
      pk.style.left = Math.min(x, innerWidth - 214) + 'px';
      pk.style.top = Math.min(y, innerHeight - pk.offsetHeight - 10) + 'px';
    }
  });
  stage.addEventListener('pointerleave', () => { $('#peek').hidden = true; par.tx = 0; par.ty = 0; if (!par.raf && state.view === 'visual') par.raf = requestAnimationFrame(parTick); });

  // 키보드
  document.addEventListener('keydown', e => {
    const typing = e.target.closest('input, textarea, select, [contenteditable=true]');
    if (e.key === 'Escape') {
      if (state.confirm) { state.confirm = null; return refreshDetail(); }
      if (state.editing) { state.editing = false; return refreshDetail(); }
      if (atHome() && colorMode && detail.hidden) { colorMode = false; colorFor = null; renderHome(); return; }
      if (state.kpAdd && !detail.hidden) { state.kpAdd = false; return renderKp(byId(state.openId), '[data-act="kpAdd"]'); }
      if (!detail.hidden) return closeDetail();
      if (!add.hidden) { closeAdd(); return $('#addBtn').focus(); }
      if (!$('#fpanel').hidden) { closeFilters(); return $('#fbtn').focus(); }
      $$('.pc.sel').forEach(x => x.classList.remove('sel')); hideTip();
      return;
    }
    if (typing) return;
    if (!detail.hidden) {
      if (e.key === 'ArrowRight') stepDetail(1);
      if (e.key === 'ArrowLeft') stepDetail(-1);
      if (e.key === 'Tab') { // 포커스를 대화상자 안에 둔다
        const f = $$('button, a[href], textarea, input, [tabindex="0"]', detail).filter(x => x.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      return;
    }
    if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
    const vk = { 1: 'file', 2: 'visual', 3: 'gallery', 4: 'index' }[e.key];
    if (vk && !e.metaKey && !e.ctrlKey && !e.altKey) { state.view = vk; store.set('pa-view', vk); render(); }
  });

  // 크기 변화
  let rzT = 0, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      setBarH();
      if (state.view === 'visual') layoutVisual(false);
      else if (state.view === 'file' && Math.abs(innerWidth - lastW) > 40) render({ flip: false });
      lastW = innerWidth;
    }, 150);
  });
  function setBarH() { document.documentElement.style.setProperty('--barH', $('.bar').offsetHeight + 'px'); }

  /* ── 표지 이미지 올리기 ───────────────── */
  // 큰 사진도 가로세로 1280px 안으로 줄여 올린다
  async function shrink(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    let blob = await new Promise(ok => cv.toBlob(ok, 'image/webp', 0.86));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.86));
    return { blob, ratio: Math.round(w / h * 1000) / 1000 };
  }
  let coverBusy = false;
  async function useCover(file) {
    const r = byId(state.openId);
    if (!r || coverBusy) return;
    if (!file || !/^image\//.test(file.type)) { toast('이미지 파일만 표지로 쓸 수 있어요.'); return; }
    if (file.size > 20 * 1024 * 1024) { toast('20MB보다 작은 이미지를 골라 주세요.'); return; }
    coverBusy = true;
    const btn = $('[data-act="coverPick"]', detail); if (btn) btn.textContent = '올리는 중…';
    try {
      const { blob, ratio } = await shrink(file);
      await S.setCover(r, blob, ratio);
      patch(r);
      toast('표지를 바꿨어요.');
    } catch (err) { fail(err, '표지를 올리'); refreshDetail(); }
    finally { coverBusy = false; }
  }
  const coverFile = document.createElement('input');
  coverFile.type = 'file'; coverFile.accept = 'image/*'; coverFile.id = 'coverFile'; coverFile.hidden = true;
  document.body.appendChild(coverFile);
  coverFile.addEventListener('change', () => { const f = coverFile.files[0]; coverFile.value = ''; if (f) useCover(f); });
  document.addEventListener('paste', e => {
    if (detail.hidden || e.target.closest('input, textarea, [contenteditable=true]')) return;
    const item = [...(e.clipboardData ? e.clipboardData.items : [])].find(it => it.kind === 'file' && it.type.startsWith('image/'));
    if (item) { e.preventDefault(); useCover(item.getAsFile()); }
  });
  detail.addEventListener('dragover', e => { if (e.target.closest('.pg-l')) { e.preventDefault(); $('.pv', detail)?.classList.add('drop'); } });
  detail.addEventListener('dragleave', e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.pg-l')) $('.pv', detail)?.classList.remove('drop'); });
  detail.addEventListener('drop', e => {
    if (!e.target.closest('.pg-l')) return;
    e.preventDefault(); $('.pv', detail)?.classList.remove('drop');
    const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/'));
    if (f) useCover(f);
  });

  /* ── 내보내기, 모드 ─────────────────── */
  function exportJson() {
    const data = { exported_at: new Date().toISOString(), mode: S.mode, collections: S.collections, records: S.records.map(r => { const { _row, res, meta, ...rest } = r; return rest; }) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `kept-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`기록 ${S.records.length}건을 내보냈어요.`);
  }
  let liveProblem = '';
  function renderMode() {
    const live = S.mode === 'live';
    $('#modebar').hidden = live;
    $('#modeText').textContent = liveProblem
      ? `내 보관함을 열지 못해서 예시 보관함을 보여 드려요. (${liveProblem})`
      : '예시 보관함을 구경하는 중이에요. 저장, 분석, 편집을 모두 해 볼 수 있고 바꾼 내용은 이 브라우저에만 남아요.';
    $('#modeBack').hidden = !!liveProblem || !AUTH_OK;
    $('#footNote').textContent = live ? '' : '예시 기록으로 구경하는 중이에요.';
    $('#reset').hidden = live;
    $('#footDemo').hidden = !live;
  }
  let AUTH_OK = false;

  /* ── 시작 ───────────────────────────── */
  async function init() {
    setBarH();
    let cfg = {};
    try { const res = await fetch('/api/config', { cache: 'no-store' }); if (res.ok) cfg = await res.json(); } catch (e) { /* 정적 파일로 열면 설정이 없다 */ }
    const wantDemo = store.get('kept-mode', null) === 'demo';
    AUTH_OK = !!cfg.supabaseUrl;
    if (cfg.supabaseUrl && !wantDemo) {
      try { AUTH = await createAuth(cfg); }
      catch (e) {
        console.error(e);
        AUTH = null;
        liveProblem = /anonymous/i.test(e.message || '') ? 'Supabase에서 익명 로그인이 꺼져 있어요' : (e.message || '연결 오류');
      }
    }
    S = AUTH && AUTH.session ? createLiveStore(AUTH) : createDemoStore();
    S.onChange = (r, fx) => {
      patch(r, fx);
      if (fx.filed) { if (atHome()) renderHome(); else renderColrow(); } // 새 서랍이 생겼을 수 있다
      const into = fx.filed ? ` ‘${fx.filed.map(colName).filter(Boolean).join('’, ‘')}’ 서랍에 넣었어요.` : '';
      if (fx.done) toast(r.status === 'FAILED' ? `${acc(r)} 분석하지 못했어요. 링크는 보관돼 있어요.` : r.error ? `${acc(r)} 다시 분석하지 못했어요. 기존 요약은 그대로예요.` : `${acc(r)} ${r.status === 'PARTIAL' ? '일부만 분석해서 보관했어요.' : '보관했어요.'}${into}`, { label: '열기', fn: () => openDetail(r.id) });
    };
    renderMode();
    stage.innerHTML = '<div class="empty"><p>보관함을 여는 중이에요.</p></div>';
    try { await S.load(); }
    catch (e) {
      console.error(e);
      stage.innerHTML = `<div class="empty"><h2>보관함을 불러오지 못했어요</h2><p>${esc(e.message || '')} Supabase에서 schema.sql을 실행했는지 확인해 주세요.</p><button type="button" class="btn-line" data-act="toDemo">예시 보관함 구경하기</button></div>`;
      return;
    }
    render({ flip: false });
    showHome();
    dataReady = true;
    introFeed(S.records);
    if (introGone) afterIntro(); // 불러오는 동안 이미 첫 화면을 닫았다면 바로 서랍장
  }
  init();
}
