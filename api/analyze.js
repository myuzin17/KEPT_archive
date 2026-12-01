// POST /api/analyze  { id }  북마크를 분석으로 전환, 실패한 분석 재시도, 재분석 (PRD 4.2, FR-03, FR-13)
import { admin, handle, readJson, requireUser, send } from '../lib/server.js';
import { enqueue } from '../lib/jobs.js';


export default handle(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST만 받아요.' });
  const user = await requireUser(req);
  const { id } = await readJson(req);
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return send(res, 400, { error: '기록을 찾지 못했어요.' });
  const { data: content } = await admin().from('contents').select('id,owner_id,analysis_status').eq('id', id).eq('owner_id', user.id).maybeSingle();
  if (!content) return send(res, 404, { error: '기록을 찾지 못했어요.' });
  if (content.analysis_status === 'PENDING' || content.analysis_status === 'PROCESSING') return send(res, 200, { status: content.analysis_status });
  await enqueue(content, { prevStatus: content.analysis_status });
  send(res, 202, { status: 'PENDING' });
});
