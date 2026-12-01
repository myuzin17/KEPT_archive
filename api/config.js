// GET /api/config  브라우저가 쓸 공개 설정. anon 키는 공개용이라 내보내도 되고, 데이터는 RLS가 지킨다.
import { send } from '../lib/server.js';

export default function handler(req, res) {
  // Vercel의 Supabase 연동이 자동으로 넣는 이름(NEXT_PUBLIC_...)도 받는다
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  send(res, 200, supabaseUrl && supabaseAnonKey ? { supabaseUrl, supabaseAnonKey } : {});
}
