// Gemini 호출. 모델 이름은 GEMINI_MODEL 환경변수로 바꿀 수 있다.
import { GoogleGenAI } from '@google/genai';
import { RESPONSE_SCHEMA, buildPrompt, parseResult, BadAnalysis } from './analysis.js';

export const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.6-flash';

let client;
function ai() {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) throw Object.assign(new Error('서버에 GEMINI_API_KEY가 설정되지 않았어요.'), { permanent: true });
  return client || (client = new GoogleGenAI({ apiKey: key }));
}

function withTimeout(p, ms) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error('분석 시간이 너무 오래 걸렸어요.'), { transient: true })), ms); })])
    .finally(() => clearTimeout(t));
}

/* input: { platform, url, text?, title?, sourceNote?, collections, durationSec } */
export async function analyze(input, { timeoutMs = 200_000 } = {}) {
  const prompt = buildPrompt(input);
  const parts = [];
  if (input.platform === 'youtube' || input.platform === 'shorts') {
    parts.push({ fileData: { fileUri: input.url } });
  } else {
    parts.push({ text: `원본 주소: ${input.url}\n제목: ${input.title || '(없음)'}\n\n원본 내용:\n${input.text || '(본문 없음)'}` });
  }
  parts.push({ text: prompt });
  try {
    const res = await withTimeout(ai().models.generateContent({
      model: MODEL(),
      contents: [{ role: 'user', parts }],
      config: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, temperature: 0.3 }
    }), timeoutMs);
    return parseResult(res.text, input);
  } catch (e) {
    throw friendly(e);
  }
}

export function friendly(e) {
  if (e.permanent || e.transient) return e;
  if (e instanceof BadAnalysis) return Object.assign(e, { transient: true });
  const msg = String(e?.message || e);
  const status = e?.status || Number((msg.match(/\b(4\d\d|5\d\d)\b/) || [])[1]) || 0;
  const out = (m, kind) => Object.assign(new Error(m), { [kind]: true, cause: e });
  if (status === 429 || /quota|rate limit|RESOURCE_EXHAUSTED/i.test(msg)) return out('Gemini 사용 한도를 넘었어요. 잠시 뒤 다시 시도해요.', 'transient');
  if (status >= 500 || /UNAVAILABLE|INTERNAL|fetch failed|ECONNRESET|ETIMEDOUT/i.test(msg)) return out('Gemini 서버가 잠시 응답하지 않아요. 잠시 뒤 다시 시도해요.', 'transient');
  if (status === 401 || status === 403 || /API key|PERMISSION_DENIED/i.test(msg)) return out('Gemini API 키를 확인해 주세요.', 'permanent');
  if (/not found|NOT_FOUND|model/i.test(msg) && status === 404) return out(`모델 ${MODEL()}을 찾지 못했어요. GEMINI_MODEL 값을 확인해 주세요.`, 'permanent');
  if (status === 400 && /video|youtube|file/i.test(msg)) return out('영상에 접근하지 못했어요. 공개 영상인지 확인해 주세요.', 'permanent');
  return out('분석 중 문제가 생겼어요. 다시 시도해 주세요.', 'permanent');
}
