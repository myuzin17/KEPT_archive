// POST /api/contents  링크를 바로 저장하고, 아카이브면 분석 작업을 등록한다 (PRD 4.1, FR-01~04)
import { admin, handle, readJson, requireUser, send } from '../lib/server.js';
import { parseLink } from '../lib/link.js';
import { fetchMeta } from '../lib/meta.js';


export default handle(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST만 받아요.' });
  const user = await requireUser(req);
  const body = await readJson(req);
  const saveType = body.save_type === 'bookmark' ? 'bookmark' : 'archive';
  const p = parseLink(body.url);
  if (!p) return send(res, 400, { error: '링크 형식이 아니에요. https://로 시작하는 주소를 넣어 주세요.' });

  const db = admin();
  const dupOf = async () => (await db.from('contents').select('id,record_no').eq('owner_id', user.id).eq('source_key', p.key).maybeSingle()).data;
  const dup = await dupOf();
  if (dup) return send(res, 409, { error: '이미 보관한 링크예요.', id: dup.id, record_no: dup.record_no });

  const meta = await fetchMeta(p); // 실패해도 임시 제목으로 저장한다
  const { data: row, error } = await db.from('contents').insert({
    owner_id: user.id,
    source_type: p.platform,
    source_key: p.key,
    original_url: p.url,
    title: meta.title,
    title_is_temp: !!meta.temp,
    author: meta.author || '',
    thumbnail_url: meta.thumbnail,
    save_type: saveType,
    analysis_status: saveType === 'archive' ? 'PENDING' : 'NOT_REQUESTED',
    metadata: { host: p.host, video_id: p.videoId || null }
  }).select('*').single();

  if (error) {
    if (error.code === '23505') { const d = await dupOf(); return send(res, 409, { error: '이미 보관한 링크예요.', id: d?.id, record_no: d?.record_no }); }
    throw error; // 저장 실패를 성공으로 보이지 않는다
  }
  if (saveType === 'archive') {
    const { error: je } = await db.from('analysis_jobs').insert({ content_id: row.id, owner_id: user.id });
    if (je && je.code !== '23505') {
      // 작업 등록에 실패해도 링크는 남긴다. 상세 화면에서 다시 시도할 수 있게 실패로 표시.
      await db.from('contents').update({ analysis_status: 'FAILED', last_error: '분석 작업을 등록하지 못했어요. 다시 시도해 주세요.' }).eq('id', row.id);
      row.analysis_status = 'FAILED';
    }
  }
  send(res, 201, { content: { ...row, content_collections: [] } });
});
