// 서버 함수 공통: Supabase 관리자 클라이언트, 인증, JSON 응답.
import { createClient } from '@supabase/supabase-js';

let adminClient;
export function admin() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw Object.assign(new Error('서버에 SUPABASE_URL 또는 SUPABASE_SERVICE_ROLE_KEY가 없어요.'), { http: 500 });
  return adminClient || (adminClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 20_000) break; }
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

const bearer = req => (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

// 로그인한 본인만 통과. OWNER_EMAIL을 정하면 그 주소만 허용한다.
export async function requireUser(req) {
  const token = bearer(req);
  if (!token) throw Object.assign(new Error('로그인이 필요해요.'), { http: 401 });
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data?.user) throw Object.assign(new Error('로그인이 만료됐어요. 다시 로그인해 주세요.'), { http: 401 });
  const owner = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  if (owner && (data.user.email || '').toLowerCase() !== owner) throw Object.assign(new Error('이 보관함에 접근할 수 없어요.'), { http: 403 });
  return data.user;
}

// 크론 호출 확인 (Vercel이 CRON_SECRET을 Bearer로 보낸다)
export const isCron = req => !!process.env.CRON_SECRET && bearer(req) === process.env.CRON_SECRET;

export function handle(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) {
      const status = e.http || 500;
      if (status >= 500) console.error(e);
      send(res, status, { error: status >= 500 && !e.http ? '서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.' : e.message });
    }
  };
}
