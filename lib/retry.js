// 분석 재시도 규칙 (외부 의존성 없음).
// Gemini가 붐빌 때(503)나 잠깐 한도에 걸렸을 때(429)는 간격을 늘려 가며 오래 기다리고,
// 그 밖의 일시 오류는 짧게 세 번까지만 다시 해 본다.

export const MAX_ATTEMPTS = 3;       // 일반 일시 오류
export const MAX_BUSY_ATTEMPTS = 8;  // Gemini가 붐빌 때: 30초부터 두 배씩, 최대 30분 간격 (모두 합쳐 약 1시간)
const BUSY_CAP_MS = 30 * 60_000;

const mins = ms => ms < 60_000 ? `${Math.round(ms / 1000)}초` : `${Math.round(ms / 60_000)}분`;

// err: { permanent?, transient?, busy?, quota?, message }, attempts: 이번까지 시도한 횟수(1부터)
export function retryPlan(err, attempts) {
  if (err.permanent) return { retry: false, message: err.message };
  if (err.busy) {
    if (attempts >= MAX_BUSY_ATTEMPTS) {
      return { retry: false, message: err.quota
        ? '오늘 쓸 수 있는 Gemini 무료 사용량을 다 썼어요. 내일 다시 시도해 주세요.'
        : 'Gemini가 한 시간 가까이 붐벼서 분석하지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
    }
    const delayMs = Math.min(30_000 * 2 ** (attempts - 1), BUSY_CAP_MS);
    return { retry: true, delayMs, message: `${err.quota ? 'Gemini 사용 한도에 걸려서' : 'Gemini가 붐벼서'} ${mins(delayMs)} 뒤 다시 시도해요.` };
  }
  if (attempts >= MAX_ATTEMPTS) return { retry: false, message: err.message };
  return { retry: true, delayMs: 30_000 * attempts, message: err.message };
}

// 처음 시도 전에 이미 너무 많이 시도한 작업인지 (작업이 중간에 끊겨 다시 잡힌 경우)
export const tooMany = attempts => attempts > MAX_BUSY_ATTEMPTS;
