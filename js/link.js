/* 링크 해석. 서버의 lib/link.js와 같은 규칙. 바꿀 때는 둘 다 바꾼다. */
window.parseLink = function (raw) {
  let s = String(raw || '').trim();
  if (!s || s.length > 2048) return null;
  if (!/^https?:\/\//i.test(s) && /^[\w-]+(\.[\w-]+)+/.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  let platform = 'web', key = '', videoId = null;
  if (host === 'youtu.be') {
    videoId = u.pathname.slice(1).split('/')[0];
    if (videoId) { platform = 'youtube'; key = 'yt:' + videoId; }
  } else if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    const sh = u.pathname.match(/^\/shorts\/([\w-]+)/), live = u.pathname.match(/^\/live\/([\w-]+)/);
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
  let url = u.href;
  if (platform === 'youtube') url = `https://www.youtube.com/watch?v=${videoId}`;
  if (platform === 'shorts') url = `https://www.youtube.com/shorts/${videoId}`;
  if (platform === 'reel' || platform === 'instagram') url = `https://www.instagram.com/${platform === 'reel' ? 'reel' : 'p'}/${key.slice(3)}/`;
  return { url, host, platform, key, videoId };
};

/* 시각 입력 해석: "83", "1:23", "1:02:03" → 초. 빈 값은 null, 읽을 수 없으면 NaN. */
window.parseClock = function (raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (!/^\d{1,6}(:\d{1,2}){0,2}$/.test(s)) return NaN;
  const parts = s.split(':').map(Number);
  if (parts.slice(1).some(n => n > 59)) return NaN;
  return parts.reduce((t, n) => t * 60 + n, 0);
};

/* 색상 코드 해석: "#C8463A", "c8463a", "#abc" → "#c8463a". 읽을 수 없으면 null. */
window.normHex = function (raw) {
  let s = String(raw ?? '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map(c => c + c).join('');
  return /^[0-9a-f]{6}$/.test(s) ? '#' + s : null;
};
