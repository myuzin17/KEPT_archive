// 외부 페이지 요청. 내부망 주소로 가지 않도록 막는다 (PRD 9: SSRF 방지).
import { lookup } from 'node:dns/promises';
import net from 'node:net';

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff');
}

async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('지원하지 않는 주소예요.');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('지원하지 않는 포트예요.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('내부 주소는 열 수 없어요.');
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) throw new Error('내부 주소는 열 수 없어요.');
}

export async function safeFetch(url, { timeout = 8000, maxBytes = 1_500_000, accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5' } = {}) {
  let current = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(current);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    let res;
    try {
      res = await fetch(current, {
        redirect: 'manual', signal: ctrl.signal,
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; KeptBot/1.0)', accept, 'accept-language': 'ko,en;q=0.8' }
      });
    } finally { clearTimeout(t); }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location'), current);
      continue;
    }
    if (!res.ok) throw Object.assign(new Error(`원본이 ${res.status} 응답을 보냈어요.`), { status: res.status });
    const reader = res.body.getReader();
    const chunks = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks.map(c => Buffer.from(c)));
    return { url: current.href, status: res.status, contentType: res.headers.get('content-type') || '', text: buf.toString('utf8') };
  }
  throw new Error('주소가 너무 여러 번 넘어갔어요.');
}
