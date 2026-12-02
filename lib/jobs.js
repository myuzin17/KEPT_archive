// 분석 작업 실행기 (PRD 4.1, 8.1). 작업은 Supabase에 남아 있어서 브라우저를 닫아도, 실행이 끊겨도 다시 집어 온다.
import { admin } from './server.js';
import { analyze, MODEL } from './gemini.js';
import { fetchPage } from './meta.js';
import { autoFile } from './autofile.js';
import { retryPlan, tooMany } from './retry.js';


export async function enqueue(content, { prevStatus = null } = {}) {
  const db = admin();
  const { error } = await db.from('analysis_jobs').insert({ content_id: content.id, owner_id: content.owner_id, prev_status: prevStatus });
  if (error && error.code !== '23505') throw error; // 23505: 이미 대기 중인 작업이 있음
  const { error: e2 } = await db.from('contents').update({ analysis_status: 'PENDING', save_type: 'archive', last_error: '' }).eq('id', content.id);
  if (e2) throw e2;
}

// 시간 예산 안에서 작업을 하나씩 처리한다. 분석 한 건이 최대 200초라 시작 여유를 둔다.
export async function runJobs({ budgetMs = 270_000, perJobMs = 200_000 } = {}) {
  const db = admin();
  const start = Date.now();
  let processed = 0;
  while (Date.now() - start + perJobMs < budgetMs) {
    const { data, error } = await db.rpc('claim_analysis_job', { lease_seconds: Math.ceil(perJobMs / 1000) + 60 });
    if (error) throw error;
    const job = data && data[0];
    if (!job) break;
    await processJob(job, perJobMs);
    processed++;
  }
  return processed;
}

async function buildInput(content, collections) {
  const base = { platform: content.source_type, url: content.original_url, title: content.title, collections, durationSec: content.duration_seconds };
  if (content.source_type === 'youtube' || content.source_type === 'shorts') return { input: base };
  let page;
  try { page = await fetchPage(content.original_url); }
  catch (e) {
    throw Object.assign(new Error(content.source_type === 'web'
      ? `원본 페이지를 열지 못했어요. ${e.message || ''} 링크는 그대로 보관돼 있어요.`.trim()
      : '인스타그램에서 공개 정보를 가져오지 못했어요. 링크는 그대로 보관돼 있어요.'), { permanent: !e.status || e.status < 500, transient: e.status >= 500 });
  }
  if (content.source_type === 'web') {
    if (page.text.length >= 300) return { input: { ...base, text: page.text, title: page.meta.title || base.title }, image: page.meta.image };
    const text = [page.meta.title, page.meta.description].filter(Boolean).join('\n');
    if (!text) throw Object.assign(new Error('페이지에서 읽을 수 있는 본문을 찾지 못했어요. 로그인이나 결제가 필요한 페이지일 수 있어요.'), { permanent: true });
    return { input: { ...base, text, sourceNote: '페이지 본문을 가져오지 못해 제목과 설명만 제공된다.' }, image: page.meta.image, forcedScope: '본문을 가져오지 못해 제목과 설명만 분석했어요.' };
  }
  // 인스타그램: 공개 캡션과 메타데이터까지만 (접근 제한은 우회하지 않는다)
  const caption = page.meta.description || '';
  if (!caption && !page.meta.title) throw Object.assign(new Error('인스타그램에서 공개 정보를 가져오지 못했어요. 링크는 그대로 보관돼 있어요.'), { permanent: true });
  return {
    input: { ...base, text: [page.meta.title, caption].filter(Boolean).join('\n'), sourceNote: '인스타그램 게시물의 공개 제목과 캡션만 제공된다. 영상과 이미지는 보지 못했다.' },
    image: page.meta.image,
    forcedScope: '캡션과 공개 메타데이터만 분석했어요. 영상 내용은 확보하지 못했어요.'
  };
}

async function processJob(job, perJobMs) {
  const db = admin();
  const { data: content } = await db.from('contents').select('*').eq('id', job.content_id).maybeSingle();
  if (!content) { await db.from('analysis_jobs').update({ status: 'done', updated_at: new Date().toISOString() }).eq('id', job.id); return; }
  await db.from('contents').update({ analysis_status: 'PROCESSING', last_error: '' }).eq('id', content.id);

  let inputScope = content.source_type;
  try {
    if (tooMany(job.attempts)) throw Object.assign(new Error('여러 번 시도했지만 분석하지 못했어요.'), { permanent: true });
    const [{ data: collections }, { data: links }] = await Promise.all([
      db.from('collections').select('id,name').eq('owner_id', content.owner_id),
      db.from('content_collections').select('collection_id').eq('content_id', content.id)
    ]);
    const { input, image, forcedScope } = await buildInput(content, collections || []);
    inputScope = forcedScope ? 'partial-source' : (input.text ? 'page-text' : 'video');
    const r = await analyze(input, { timeoutMs: perJobMs - 10_000 });

    const edited = content.edited || {};
    const partial = !!forcedScope || r.partial;
    const linked = new Set((links || []).map(l => l.collection_id));
    // 자동 분류: 아직 어느 서랍에도 없는 기록만 (직접 정리한 건 건드리지 않는다)
    const filed = linked.size ? [] : await autoFile(db, content, r, collections || []);
    const patch = {
      one_line: edited.one ? content.one_line : r.one_line,
      summary: edited.sum ? content.summary : r.summary,
      tags: edited.tags ? content.tags : r.tags,
      key_points: r.key_points,
      suggested_collections: filed.length ? [] : r.suggested_collections.filter(id => !linked.has(id)),
      analysis_status: partial ? 'PARTIAL' : 'COMPLETED',
      analysis_scope: partial ? (forcedScope || r.coverage_note || '원본 일부만 분석했어요.') : '',
      last_error: '',
      save_type: 'archive'
    };
    if (content.title_is_temp && r.title && !edited.title) { patch.title = r.title; patch.title_is_temp = false; }
    if (!content.thumbnail_url && /^https:\/\//.test(image || '')) patch.thumbnail_url = image;
    await db.from('contents').update(patch).eq('id', content.id);
    await db.from('analyses').insert({ content_id: content.id, owner_id: content.owner_id, model: r.model || MODEL(), input_scope: inputScope, status: patch.analysis_status, result: r });
    await db.from('analysis_jobs').update({ status: 'done', last_error: null, updated_at: new Date().toISOString() }).eq('id', job.id);
  } catch (e) {
    const plan = retryPlan({ permanent: e.permanent, busy: e.busy, quota: e.quota, message: e.message || '분석하지 못했어요.' }, job.attempts);
    const msg = plan.message;
    if (plan.retry) {
      const next = new Date(Date.now() + plan.delayMs).toISOString();
      await db.from('analysis_jobs').update({ status: 'queued', next_run_at: next, last_error: msg, updated_at: new Date().toISOString() }).eq('id', job.id);
      await db.from('contents').update({ analysis_status: 'PENDING', last_error: msg }).eq('id', content.id);
      return;
    }
    await db.from('analysis_jobs').update({ status: 'failed', last_error: msg, updated_at: new Date().toISOString() }).eq('id', job.id);
    await db.from('analyses').insert({ content_id: content.id, owner_id: content.owner_id, model: MODEL(), input_scope: inputScope, status: 'FAILED', error: msg });
    // 재분석이 실패하면 기존 요약은 그대로 둔다 (PRD 6.3)
    const prev = job.prev_status;
    if (prev === 'COMPLETED' || prev === 'PARTIAL') {
      await db.from('contents').update({ analysis_status: prev, last_error: `다시 분석하지 못했어요. 기존 요약은 그대로 뒀어요. ${msg}` }).eq('id', content.id);
    } else {
      await db.from('contents').update({ analysis_status: 'FAILED', last_error: msg }).eq('id', content.id);
    }
  }
}
