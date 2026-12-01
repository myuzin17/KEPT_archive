// 링크 해석과 정규화 (PRD FR-01, FR-02). 외부 의존성 없음.
// 프론트(js/app.js)에도 같은 규칙의 parseLink가 있다. 규칙을 바꾸면 둘 다 바꾼다.

export const PLATFORMS = ['youtube', 'shorts', 'instagram', 'reel', 'web'];

export function parseLink(raw) {
  let s = String(raw || '').trim();
  if (!s || s.length > 2048) return null;
  if (!/^https?:\/\//i.test(s) && /^[\w-]+(\.[\w-]+)+/.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  let platform = 'web', key = '', videoId = null;

  if (host === 'youtu.be') {
    videoId = u.pathname.slice(1).split('/')[0];
    if (videoId) { platform = 'youtube'; key = 'yt:' + videoId; }
  } else if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    const sh = u.pathname.match(/^\/shorts\/([\w-]+)/);
    const live = u.pathname.match(/^\/live\/([\w-]+)/);
    if (sh) { platform = 'shorts'; videoId = sh[1]; }
    else if (live) { platform = 'youtube'; videoId = live[1]; }
    else if (u.searchParams.get('v')) { platform = 'youtube'; videoId = u.searchParams.get('v'); }
    if (videoId) key = 'yt:' + videoId;
  } else if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]+)/);
    if (m) { platform = m[1] === 'p' ? 'instagram' : 'reel'; key = 'ig:' + m[2]; }
  }

  if (videoId && !/^[\w-]{6,20}$/.test(videoId)) return null;

  if (!key) {
    platform = 'web';
    const q = new URLSearchParams(u.search);
    [...q.keys()].forEach(k => { if (/^utm_|^fbclid$|^gclid$|^igsh$|^si$/i.test(k)) q.delete(k); });
    q.sort();
    const qs = q.toString();
    key = 'web:' + host + (u.pathname.replace(/\/+$/, '') || '') + (qs ? '?' + qs : '');
  }

  // 정규 주소: 플랫폼별로 같은 콘텐츠면 같은 주소
  let canonical = u.href;
  if (platform === 'youtube') canonical = `https://www.youtube.com/watch?v=${videoId}`;
  if (platform === 'shorts') canonical = `https://www.youtube.com/shorts/${videoId}`;
  if (platform === 'reel' || platform === 'instagram') canonical = `https://www.instagram.com/${platform === 'reel' ? 'reel' : 'p'}/${key.slice(3)}/`;

  return { url: canonical, host, platform, key, videoId };
}

export const KIND = { youtube: '영상', shorts: '쇼츠', reel: '릴스', instagram: '게시물', web: '페이지' };
export const tempTitle = p => `${p.host}의 ${KIND[p.platform]}`;
