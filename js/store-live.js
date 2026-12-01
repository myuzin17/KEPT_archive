/* 내 보관함: Supabase에 저장하고, 분석은 서버(/api)가 Gemini로 한다.
   처음 방문하면 로그인 화면 없이 익명 사용자가 만들어지고, 그 브라우저에 연결된 개인 보관함이 생긴다.
   읽기와 편집은 브라우저가 Supabase에 직접 하고 행 단위 보안(RLS)이 본인 기록만 허용한다. */
window.createAuth = async function (cfg) {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    session = data.session;
  }
  return { sb, session };
};

window.createLiveStore = function (auth) {
  const sb = auth.sb;
  const ymd = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const WORKING = s => s === 'PENDING' || s === 'PROCESSING';

  function toRecord(row) {
    return {
      id: row.id, no: row.record_no, platform: row.source_type, url: row.original_url, key: row.source_key,
      videoId: (row.metadata && row.metadata.video_id) || (row.source_key.startsWith('yt:') ? row.source_key.slice(3) : null),
      title: row.title, tempTitle: row.title_is_temp, author: row.author || '', date: ymd(row.created_at), createdAt: row.created_at,
      save: row.save_type, status: row.analysis_status,
      cols: (row.content_collections || []).map(c => c.collection_id), fav: row.is_favorite, dur: row.duration_seconds,
      tags: row.tags || [], one: row.one_line || '', sum: row.summary || '',
      points: (row.key_points || []).map(p => [p.start_seconds >= 0 ? p.start_seconds : null, p.title || '', p.body || '']),
      // 직접 추가한 키포인트. 표를 바꾸지 않으려고 metadata 안에 둔다. 재분석은 metadata를 건드리지 않는다.
      mine: ((row.metadata && row.metadata.my_points) || []).map(p => [p.start_seconds >= 0 ? p.start_seconds : null, p.title || '', p.body || '']),
      note: row.note || '', scope: row.analysis_scope || '', error: row.last_error || '',
      suggest: row.suggested_collections || [], edited: row.edited || {}, thumbnail_url: row.thumbnail_url || null,
      cover_url: row.cover_url || null, cover_ratio: row.cover_ratio || null, cover_path: row.cover_path || null,
      demo: false, _row: row
    };
  }
  const COLS = {
    title: r => ({ title: r.title, title_is_temp: !!r.tempTitle }),
    one: r => ({ one_line: r.one }), sum: r => ({ summary: r.sum }), tags: r => ({ tags: r.tags }),
    note: r => ({ note: r.note }), fav: r => ({ is_favorite: !!r.fav }), edited: r => ({ edited: r.edited || {} }),
    suggest: r => ({ suggested_collections: r.suggest || [] }),
    mine: r => ({ metadata: { ...((r._row && r._row.metadata) || {}), my_points: (r.mine || []).map(([s, t, b]) => ({ start_seconds: s == null ? -1 : s, title: t, body: b })) } }),
    cover: r => ({ cover_url: r.cover_url || null, cover_path: r.cover_path || null, cover_ratio: r.cover_ratio || null })
  };
  const removeFile = path => path ? sb.storage.from('covers').remove([path]).catch(() => {}) : null;
  const delTimers = new Map();
  const check = ({ error, data }) => { if (error) throw error; return data; };

  async function token() { const { data } = await sb.auth.getSession(); return data.session && data.session.access_token; }
  async function api(path, body) {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body || {}) });
    let j = {}; try { j = await res.json(); } catch (e) { /* 빈 응답 */ }
    if (!res.ok) throw Object.assign(new Error(j.error || '요청을 처리하지 못했어요.'), { status: res.status, body: j });
    return j;
  }

  let pollT = 0, lastKick = 0;
  async function kick(force) {
    if (!force && Date.now() - lastKick < 45_000) return;
    lastKick = Date.now();
    const t = await token();
    fetch('/api/worker', { method: 'POST', headers: { authorization: 'Bearer ' + t }, keepalive: true }).catch(() => {});
  }
  function schedulePoll() {
    clearTimeout(pollT);
    if (!S.records.some(r => WORKING(r.status))) return;
    pollT = setTimeout(poll, 4000);
  }
  async function poll() {
    const ids = S.records.filter(r => WORKING(r.status)).map(r => r.id);
    if (!ids.length) return;
    try {
      const rows = check(await sb.from('contents').select('*, content_collections(collection_id)').in('id', ids));
      // 분석이 끝나면 서버가 서랍에 자동으로 넣거나 새 서랍을 만들 수 있다. 모르는 서랍이 보이면 서랍 목록부터 새로 받는다
      if (rows.some(row => (row.content_collections || []).some(c => !S.collections.some(k => k.id === c.collection_id)))) {
        const cols = await sb.from('collections').select('*').order('sort_order').order('created_at').then(check);
        S.collections = cols.map(c => ({ id: c.id, name: c.name }));
      }
      rows.forEach(row => {
        const r = S.records.find(x => x.id === row.id); if (!r) return;
        if (row.updated_at === (r._row && r._row.updated_at)) return;
        const was = r.status, wasCols = r.cols.length;
        Object.assign(r, toRecord(row), { note: r.note }); // 메모는 입력 중일 수 있어 화면 값을 유지
        const done = WORKING(was) && !WORKING(r.status);
        S.onChange(r, { stamp: done && r.status === 'COMPLETED', done, failed: done && !!r.error, filed: done && !wasCols && r.cols.length ? r.cols.slice() : null });
      });
      if (S.records.some(r => WORKING(r.status))) kick(false); // 실행기가 멈췄으면 다시 깨운다
    } catch (e) { console.warn(e); }
    schedulePoll();
  }

  const S = {
    mode: 'live', records: [], collections: [],
    onChange: () => {},
    async load() {
      const [rows, cols] = await Promise.all([
        sb.from('contents').select('*, content_collections(collection_id)').order('record_no', { ascending: false }).then(check),
        sb.from('collections').select('*').order('sort_order').order('created_at').then(check)
      ]);
      S.records = rows.map(toRecord);
      S.collections = cols.map(c => ({ id: c.id, name: c.name }));
      if (S.records.some(r => WORKING(r.status))) { kick(true); schedulePoll(); }
    },
    async add({ p, save }) {
      try {
        const { content } = await api('/api/contents', { url: p.url, save_type: save });
        const r = toRecord(content);
        S.records.unshift(r);
        if (save === 'archive') { kick(true); schedulePoll(); }
        return r;
      } catch (e) {
        if (e.status === 409) throw Object.assign(new Error('이미 보관한 링크예요.'), { dup: e.body.id });
        throw e;
      }
    },
    async update(r, keys) {
      const patch = Object.assign({}, ...keys.map(k => COLS[k] ? COLS[k](r) : {}));
      const row = check(await sb.from('contents').update(patch).eq('id', r.id).select('updated_at').single());
      if (r._row) { r._row.updated_at = row.updated_at; if (patch.metadata) r._row.metadata = patch.metadata; }
    },
    async setCols(r) {
      check(await sb.from('content_collections').delete().eq('content_id', r.id));
      if (r.cols.length) check(await sb.from('content_collections').insert(r.cols.map(c => ({ content_id: r.id, collection_id: c }))));
      check(await sb.from('contents').update({ suggested_collections: r.suggest || [] }).eq('id', r.id));
    },
    async remove(r) {
      check(await sb.from('contents').delete().eq('id', r.id));
      const i = S.records.indexOf(r); if (i >= 0) S.records.splice(i, 1);
      // 되돌리기 시간이 지나면 표지 파일도 지운다
      if (r.cover_path) delTimers.set(r.id, setTimeout(() => { removeFile(r.cover_path); delTimers.delete(r.id); }, 8000));
      return i;
    },
    async restore(r, i) {
      // 같은 번호와 내용으로 다시 넣는다. 분석 이력은 함께 지워져 되돌릴 수 없다.
      clearTimeout(delTimers.get(r.id)); delTimers.delete(r.id);
      const row = { ...r._row }; delete row.content_collections;
      Object.assign(row, COLS.cover(r));
      Object.assign(row, COLS.title(r), COLS.one(r), COLS.sum(r), COLS.tags(r), COLS.note(r), COLS.fav(r), COLS.edited(r), COLS.suggest(r), COLS.mine(r));
      if (WORKING(row.analysis_status)) row.analysis_status = 'FAILED', row.last_error = '삭제했다 되돌린 기록이라 분석이 멈췄어요. 다시 시도해 주세요.';
      check(await sb.from('contents').insert(row));
      if (r.cols.length) check(await sb.from('content_collections').insert(r.cols.map(c => ({ content_id: r.id, collection_id: c }))));
      if (WORKING(r.status)) { r.status = 'FAILED'; r.error = row.last_error; }
      S.records.splice(Math.max(0, i), 0, r);
    },
    async analyze(r) {
      await api('/api/analyze', { id: r.id });
      r.status = 'PENDING'; r.save = 'archive'; r.error = '';
      S.onChange(r, {});
      kick(true); schedulePoll();
    },
    async setCover(r, blob, ratio) {
      const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
      const path = `${auth.session.user.id}/${r.id}-${Date.now().toString(36)}.${ext}`;
      const up = await sb.storage.from('covers').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (up.error) throw up.error;
      const { data } = sb.storage.from('covers').getPublicUrl(path);
      const old = r.cover_path;
      Object.assign(r, { cover_url: data.publicUrl, cover_path: path, cover_ratio: ratio });
      try { await S.update(r, ['cover']); }
      catch (e) { removeFile(path); Object.assign(r, { cover_url: null, cover_path: old }); throw e; }
      removeFile(old);
    },
    async clearCover(r) {
      const old = r.cover_path;
      Object.assign(r, { cover_url: null, cover_path: null, cover_ratio: null });
      await S.update(r, ['cover']);
      removeFile(old);
    },
    // 서랍장 이름과 서랍 색: 표를 바꾸지 않도록 로그인 사용자 정보(user_metadata)에 둔다
    pref(k) {
      const m = (auth.session && auth.session.user && auth.session.user.user_metadata) || {};
      if (m[k] != null) return m[k];
      try { return JSON.parse(localStorage.getItem('kept-pref-' + k)); } catch (e) { return null; }
    },
    async setPref(k, v) {
      const { data, error } = await sb.auth.updateUser({ data: { [k]: v } });
      if (error) { // 계정에 못 쓰면 이 브라우저에라도 남긴다
        console.warn(error);
        try { localStorage.setItem('kept-pref-' + k, JSON.stringify(v)); } catch (e) { throw error; }
        return;
      }
      auth.session.user = data.user;
    },
    name() { return S.pref('cabinet_name') || ''; },
    setName(n) { return S.setPref('cabinet_name', n); },
    colors() { return S.pref('drawer_colors') || {}; },
    setColor(id, hex) { const m = { ...S.colors() }; if (hex) m[id] = hex; else delete m[id]; return S.setPref('drawer_colors', m); },
    // 기본 서랍(전체 기록, YouTube 등)에 붙인 내 이름. 컬렉션 서랍은 컬렉션 이름을 바로 바꾼다
    drawerNames() { return S.pref('drawer_names') || {}; },
    setDrawerName(id, n) { const m = { ...S.drawerNames() }; if (n) m[id] = n; else delete m[id]; return S.setPref('drawer_names', m); },
    async addCollection(name) {
      const c = check(await sb.from('collections').insert({ name, sort_order: S.collections.length }).select('id,name').single());
      S.collections.push(c); return c;
    },
    async renameCollection(c, name) { check(await sb.from('collections').update({ name }).eq('id', c.id)); c.name = name; },
    async deleteCollection(id) {
      check(await sb.from('collections').delete().eq('id', id));
      S.collections = S.collections.filter(c => c.id !== id);
      S.records.forEach(x => { x.cols = x.cols.filter(c => c !== id); x.suggest = (x.suggest || []).filter(c => c !== id); });
    }
  };
  return S;
};
