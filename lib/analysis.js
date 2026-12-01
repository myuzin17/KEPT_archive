// Gemini에 줄 지시문, 응답 형식, 응답 검증 (PRD 6.2). 외부 의존성 없음.

export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: '원본의 제목. 확인할 수 없으면 빈 문자열' },
    one_line: { type: 'STRING', description: '한 줄 요약, 60자 이내' },
    summary: { type: 'STRING', description: '상세 요약, 2~4문장' },
    key_points: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          start_seconds: { type: 'INTEGER', description: '영상 구간 시작(초). 영상이 아니거나 알 수 없으면 -1' },
          title: { type: 'STRING' },
          body: { type: 'STRING' }
        },
        required: ['start_seconds', 'title', 'body']
      }
    },
    tags: { type: 'ARRAY', items: { type: 'STRING' } },
    suggested_collections: { type: 'ARRAY', items: { type: 'STRING' } },
    new_collection: { type: 'STRING', description: '맞는 기존 컬렉션이 없을 때만 새 서랍 이름 하나. 아니면 빈 문자열' },
    coverage: { type: 'STRING', enum: ['full', 'partial'], description: '원본 전체를 보고 정리했으면 full, 일부만 봤으면 partial' },
    coverage_note: { type: 'STRING', description: 'partial일 때 무엇을 바탕으로 정리했는지 한 문장' }
  },
  required: ['title', 'one_line', 'summary', 'key_points', 'tags', 'suggested_collections', 'new_collection', 'coverage', 'coverage_note']
};

export function buildPrompt({ platform, collections = [], sourceNote = '' }) {
  const video = platform === 'youtube' || platform === 'shorts' || platform === 'reel';
  return [
    '너는 개인 기록 보관소의 정리 담당이다. 주어진 원본을 읽고 한국어로 기록 카드를 채운다.',
    '규칙:',
    '- 원본에서 확인한 내용만 쓴다. 확인할 수 없는 항목은 빈 문자열이나 빈 배열로 둔다. 추측해서 채우지 않는다.',
    '- one_line은 60자 이내 한 문장, summary는 2~4문장. 광고 문구나 과장 없이 담백하게.',
    video
      ? '- key_points는 3~6개. 각 구간이 시작하는 시각을 초 단위 start_seconds로 적는다. 시각을 확신할 수 없으면 -1.'
      : '- key_points는 2~5개. 영상이 아니므로 start_seconds는 모두 -1.',
    '- tags는 3~6개의 짧은 한국어 명사. # 기호는 붙이지 않는다.',
    collections.length
      ? `- suggested_collections는 다음 목록에서만 0~2개 고른다: ${collections.map(c => JSON.stringify(c)).join(', ')}. 맞는 것이 없으면 빈 배열.`
      : '- suggested_collections는 빈 배열.',
    '- new_collection: suggested_collections가 빈 배열일 때만, 이 기록을 담을 새 서랍(카테고리) 이름 하나를 짓는다. tags를 참고해 너무 좁지 않은 범주로, 2~8자 한국어 명사 (예: 요리, 여행, 재테크, 운동). 기존 목록과 뜻이 같으면 새로 만들지 말고 그 이름을 suggested_collections에 넣는다. 그 밖에는 빈 문자열.',
    '- 원본 전체가 아니라 일부(캡션, 앞부분, 메타데이터 등)만 보고 정리했다면 coverage를 partial로 하고 coverage_note에 무엇을 봤는지 적는다.',
    sourceNote ? `참고: ${sourceNote}` : ''
  ].filter(Boolean).join('\n');
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export class BadAnalysis extends Error {}

export function parseResult(raw, { collections = [], durationSec = null } = {}) {
  let j;
  try { j = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { throw new BadAnalysis('Gemini 응답을 읽지 못했어요.'); }
  if (!j || typeof j !== 'object') throw new BadAnalysis('Gemini 응답 형식이 맞지 않아요.');
  const summary = str(j.summary, 2000), one = str(j.one_line, 200);
  if (!summary && !one) throw new BadAnalysis('요약이 비어 있어요.');
  const names = new Map(collections.map(c => [c.name, c.id]));
  const points = (Array.isArray(j.key_points) ? j.key_points : []).slice(0, 8).map(p => {
    let s = Number.isInteger(p?.start_seconds) ? p.start_seconds : -1;
    if (s < 0 || (durationSec && s > durationSec)) s = -1;
    return { start_seconds: s, title: str(p?.title, 120), body: str(p?.body, 400) };
  }).filter(p => p.title || p.body);
  const tags = [...new Set((Array.isArray(j.tags) ? j.tags : []).map(t => str(t, 30).replace(/^#+/, '')).filter(Boolean))].slice(0, 8);
  const suggested = (Array.isArray(j.suggested_collections) ? j.suggested_collections : []).map(n => names.get(str(n, 40))).filter(Boolean).slice(0, 2);
  // 새 서랍 이름: 맞는 서랍이 없을 때만. 이미 있는 이름이면 그 서랍으로 넣는다
  let fresh = str(j.new_collection, 20).replace(/^#+/, '').trim();
  if (fresh) {
    const same = collections.find(c => c.name.toLowerCase() === fresh.toLowerCase());
    if (same) { if (!suggested.includes(same.id)) suggested.push(same.id); fresh = ''; }
  }
  if (suggested.length) fresh = '';
  return {
    title: str(j.title, 300),
    one_line: one,
    summary,
    key_points: points,
    tags,
    suggested_collections: suggested.slice(0, 2),
    new_collection: fresh,
    partial: j.coverage === 'partial',
    coverage_note: str(j.coverage_note, 300)
  };
}
