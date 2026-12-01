/* 둘러보기 모드: 예시 기록으로 동작하고, 바꾼 내용은 이 브라우저(localStorage)에만 남는다.
   Gemini를 부르지 않고 미리 적어 둔 결과로 분석 흐름만 보여 준다. */
window.createDemoStore = function () {
  const KEY = 'pa-demo-v1';
  const pad4 = n => String(n).padStart(4, '0');
  const store = {
    get(k, f) { try { const v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장소가 없어도 동작 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
  };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const KIND = { youtube: '영상', shorts: '쇼츠', reel: '릴스', instagram: '게시물', web: '페이지' };

  const S = {
    mode: 'demo', records: [], collections: [],
    onChange: () => {}, // (record, fx)
    async load() {
      const s = store.get(KEY, null);
      if (s && Array.isArray(s.records) && Array.isArray(s.collections)) { S.records = s.records; S.collections = s.collections; }
      else seed();
      S.records.forEach(r => { if (r.status === 'PROCESSING') r.status = 'PENDING'; });
      boot();
    },
    persist() { store.set(KEY, { records: S.records, collections: S.collections }); },
    async add({ p, save }) {
      const demo = window.DEMO_LINKS.find(d => parseLink(d.url).key === p.key);
      const no = S.records.reduce((m, r) => Math.max(m, r.no), 0) + 1;
      const r = {
        id: 'r' + no + '-' + Date.now().toString(36), no, platform: p.platform, url: p.url, key: p.key, demo: true,
        title: `${p.host}의 ${KIND[p.platform]}`, tempTitle: true, author: '', date: today(), save,
        status: save === 'archive' ? 'PENDING' : 'NOT_REQUESTED', cols: [], fav: false, dur: null,
        tags: [], one: '', sum: '', points: [], note: '', edited: {},
        meta: demo ? demo.meta : { title: `${p.host}에서 보관한 ${KIND[p.platform]}`, author: p.host },
        res: demo ? JSON.parse(JSON.stringify(demo.res)) : null
      };
      S.records.unshift(r); S.persist();
      // 제목 같은 메타데이터가 먼저 채워진다
      setTimeout(() => { if (!S.records.includes(r) || !r.tempTitle) return; r.title = r.meta.title; r.author = r.meta.author || ''; r.dur = r.meta.dur || null; r.tempTitle = false; S.persist(); S.onChange(r, {}); }, 800);
      if (save === 'archive') { queue.push(r.id); setTimeout(pump, 400); }
      return r;
    },
    async update(r) { S.persist(); },
    async setCols(r) { S.persist(); },
    async remove(r) { const i = S.records.indexOf(r); if (i >= 0) S.records.splice(i, 1); S.persist(); return i; },
    async restore(r, i) { S.records.splice(Math.max(0, i), 0, r); S.persist(); },
    async analyze(r) {
      if (!r.res) r.res = { one: r.one, sum: r.sum, points: r.points, tags: r.tags, partial: r.scope };
      r.save = 'archive';
      if (!queue.includes(r.id)) queue.push(r.id);
      r.status = 'PENDING'; S.persist(); S.onChange(r, {});
      setTimeout(pump, 100);
    },
    async setCover(r, blob, ratio) {
      // 예시 보관함은 이미지를 이 브라우저에만 저장한다
      const url = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
      Object.assign(r, { cover_url: url, cover_ratio: ratio });
      S.persist();
    },
    async clearCover(r) { Object.assign(r, { cover_url: null, cover_ratio: null }); S.persist(); },
    name() { return store.get('pa-demo-name', ''); },
    async setName(n) { store.set('pa-demo-name', n); },
    colors() { return store.get('pa-demo-colors', {}) || {}; },
    async setColor(id, hex) { const m = { ...S.colors() }; if (hex) m[id] = hex; else delete m[id]; store.set('pa-demo-colors', m); },
    drawerNames() { return store.get('pa-demo-dnames', {}) || {}; },
    async setDrawerName(id, n) { const m = { ...S.drawerNames() }; if (n) m[id] = n; else delete m[id]; store.set('pa-demo-dnames', m); },
    async addCollection(name) { const c = { id: 'c' + Date.now().toString(36), name }; S.collections.push(c); S.persist(); return c; },
    async renameCollection(c, name) { c.name = name; S.persist(); },
    async deleteCollection(id) {
      S.collections = S.collections.filter(c => c.id !== id);
      S.records.forEach(x => { x.cols = x.cols.filter(c => c !== id); x.suggest = (x.suggest || []).filter(c => c !== id); });
      S.persist();
    },
    reset() { store.del(KEY); store.del('pa-demo-name'); store.del('pa-demo-colors'); store.del('pa-demo-dnames'); queue.length = 0; working = false; seed(); boot(); }
  };

  function fakeUrl(r) {
    const id = 'PA' + pad4(r.no) + 'demo';
    return { youtube: `https://www.youtube.com/watch?v=${id}`, shorts: `https://www.youtube.com/shorts/${id}`, reel: `https://www.instagram.com/reel/${id}/`, instagram: `https://www.instagram.com/p/${id}/`, web: `https://example.com/archive/${pad4(r.no)}` }[r.platform];
  }
  function seed() {
    S.collections = window.SEED_COLLECTIONS.map(c => ({ ...c }));
    S.records = window.SEED_RECORDS.map(r => {
      const url = fakeUrl(r);
      return { id: 'r' + r.no, demo: true, url, key: parseLink(url).key, edited: {}, fav: false, dur: null, ...JSON.parse(JSON.stringify(r)) };
    });
  }

  /* 분석 시뮬레이션: 대기 → 분석 중 → 보관 */
  const queue = [];
  let working = false;
  function genericResult(r) {
    return {
      one: '둘러보기용 가상 분석 결과예요. 로그인하면 Gemini가 원본을 읽고 요약해요.',
      sum: '둘러보기 모드는 Gemini를 부르지 않고 접수부터 보관까지의 흐름만 보여 줘요. 로그인한 보관함에서는 이 자리에 원본을 바탕으로 한 요약, 핵심 내용, 태그가 들어가요.',
      points: [], tags: ['새기록', KIND[r.platform]], suggest: []
    };
  }
  function pump() {
    if (working) return;
    const id = queue.shift(); if (!id) return;
    const r = S.records.find(x => x.id === id); if (!r) return pump();
    working = true;
    setTimeout(() => {
      if (!S.records.includes(r)) { working = false; return pump(); }
      r.status = 'PROCESSING'; S.persist(); S.onChange(r, {});
      setTimeout(() => {
        working = false;
        if (!S.records.includes(r)) return pump();
        const res = r.res || genericResult(r);
        const e = r.edited || {};
        if (r.tempTitle && r.meta) { r.title = r.meta.title; r.tempTitle = false; }
        if (!e.one) r.one = res.one;
        if (!e.sum) r.sum = res.sum;
        if (!e.tags) r.tags = res.tags.slice();
        r.points = res.points.map(p => p.slice());
        r.scope = res.partial || '';
        // 자동 분류: 아직 어느 서랍에도 없으면 추천 서랍에 바로 넣는다
        const sug = (res.suggest || []).filter(c => S.collections.some(k => k.id === c));
        let filed = null;
        if (!r.cols.length && sug.length) { r.cols = sug.slice(0, 2); r.suggest = []; filed = r.cols.slice(); }
        else r.suggest = sug.filter(c => !r.cols.includes(c));
        r.status = res.partial ? 'PARTIAL' : 'COMPLETED';
        r.error = '';
        S.persist(); S.onChange(r, { stamp: r.status === 'COMPLETED', done: true, filed });
        pump();
      }, 2600);
    }, 900);
  }
  function boot() {
    const waiting = S.records.filter(r => r.status === 'PENDING').sort((a, b) => b.no - a.no);
    waiting.forEach(r => { if (!queue.includes(r.id)) queue.push(r.id); });
    const first = waiting[0];
    if (first && first.no === 36 && !store.get('pa-demo-booted', false)) first.status = 'PROCESSING';
    store.set('pa-demo-booted', true);
    setTimeout(pump, 1600);
  }
  return S;
};
