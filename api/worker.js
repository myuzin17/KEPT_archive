// /api/worker  대기 중인 분석 작업을 처리한다.
// 링크를 저장한 화면이 바로 부르고, 하루 한 번 Vercel 크론이 남은 작업을 다시 확인한다.
import { handle, isCron, requireUser, send } from '../lib/server.js';
import { runJobs } from '../lib/jobs.js';


export default handle(async (req, res) => {
  if (req.method !== 'POST' && req.method !== 'GET') return send(res, 405, { error: '지원하지 않는 요청이에요.' });
  if (!isCron(req)) await requireUser(req);
  const processed = await runJobs({ budgetMs: 280_000 });
  send(res, 200, { processed });
});
