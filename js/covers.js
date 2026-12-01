/* 썸네일이 없을 때 쓰는 기본 표지 (PRD 9: 외부 썸네일이 없으면 문서 기본 표지).
   기록 번호를 시드로 단순한 도형 구성을 만든다. 실제 썸네일이 생기면 thumbnail_url이 우선한다. */
(function () {
  const PAL = {
    c1: ['#E6D7BC', '#C2592C', '#3D2A1F', '#EDB04A'],
    c2: ['#CDDBE1', '#2C5D78', '#ECE4D2', '#D4553A'],
    c3: ['#E7E5DF', '#1C1F23', '#3A3DB0', '#E3B52F'],
    c4: ['#D7DDE3', '#22314A', '#5B8C67', '#F1F1EC'],
    c5: ['#D9E1CB', '#4B6A3A', '#F2EEE1', '#C5544A'],
    c6: ['#E8DCCF', '#6A4842', '#2E3250', '#F3EEE5'],
    none: ['#DAD9D3', '#4F5455', '#B3AD9C', '#F1F0EB']
  };
  const RATIO = { youtube: [16, 9], shorts: [9, 16], reel: [9, 16], instagram: [4, 5], web: [16, 10] };

  function rng(seed) {
    let a = seed * 2654435761 >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function build(rec) {
    const [rw, rh] = RATIO[rec.platform] || RATIO.web;
    const W = rw * 20, H = rh * 20;
    const ck = (rec.cols && rec.cols[0]) || 'none';
    let p = PAL[ck];
    if (!p) { // 실제 컬렉션 ID(uuid)는 문자열 해시로 팔레트를 고른다
      let h = 0; for (const ch of String(ck)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      p = PAL['c' + (h % 6 + 1)];
    }
    const r = rng(rec.no * 7 + 3);
    const kind = Math.floor(r() * 6);
    const m = Math.min(W, H);
    let body = '';
    const [a, b, c, d] = p;
    if (kind === 0) {
      const R = m * (0.32 + r() * 0.12);
      body = `<rect width="${W}" height="${H}" fill="${a}"/><circle cx="${W * (0.35 + r() * 0.3)}" cy="${H * (0.4 + r() * 0.2)}" r="${R}" fill="${b}"/><rect x="${W * 0.62}" y="${H * 0.62}" width="${m * 0.22}" height="${m * 0.22}" fill="${d}"/>`;
    } else if (kind === 1) {
      const sx = W * (0.4 + r() * 0.2);
      body = `<rect width="${W}" height="${H}" fill="${a}"/><rect width="${sx}" height="${H}" fill="${b}"/><circle cx="${sx}" cy="${H * 0.5}" r="${m * 0.2}" fill="${d}"/>`;
    } else if (kind === 2) {
      let s = `<rect width="${W}" height="${H}" fill="${a}"/>`;
      const n = 5 + Math.floor(r() * 3), bh = H / (n * 2);
      for (let i = 0; i < n; i++) s += `<rect x="${(i % 2) * W * 0.12}" y="${bh * (i * 2 + 0.5)}" width="${W * 0.88}" height="${bh}" fill="${b}"/>`;
      body = s + `<rect x="${W * 0.7}" y="${H * 0.08}" width="${m * 0.18}" height="${m * 0.18}" fill="${d}"/>`;
    } else if (kind === 3) {
      const aw = W * 0.46, ax = (W - aw) / 2, ay = H * 0.34;
      body = `<rect width="${W}" height="${H}" fill="${a}"/><rect x="${ax}" y="${ay}" width="${aw}" height="${H - ay}" fill="${b}"/><circle cx="${W / 2}" cy="${ay}" r="${aw / 2}" fill="${b}"/><circle cx="${W * 0.8}" cy="${H * 0.2}" r="${m * 0.09}" fill="${d}"/>`;
    } else if (kind === 4) {
      const ch = esc((rec.title || '기록').trim().charAt(0));
      body = `<rect width="${W}" height="${H}" fill="${b}"/><text x="${W * 0.06}" y="${H * 0.86}" font-family="Wanted Sans Variable, Wanted Sans, Gothic A1, sans-serif" font-weight="700" font-size="${m * 0.82}" fill="${a}">${ch}</text><rect x="${W * 0.72}" y="${H * 0.1}" width="${W * 0.2}" height="${m * 0.06}" fill="${d}"/>`;
    } else {
      let s = `<rect width="${W}" height="${H}" fill="${a}"/>`;
      const cols = 4, rows = Math.round(4 * H / W) || 3, gx = W / (cols + 1), gy = H / (rows + 1);
      const pick = Math.floor(r() * cols * rows);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        s += `<circle cx="${gx * (x + 1)}" cy="${gy * (y + 1)}" r="${Math.min(gx, gy) * 0.3}" fill="${i === pick ? d : b}"/>`;
      }
      body = s;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
    return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), ratio: rw / rh };
  }

  const cache = new Map();
  window.coverFor = function (rec) {
    const R = RATIO[rec.platform] || RATIO.web;
    if (rec.cover_url) return { url: rec.cover_url, ratio: rec.cover_ratio || R[0] / R[1], custom: true };
    if (rec.thumbnail_url) return { url: rec.thumbnail_url, ratio: (RATIO[rec.platform] || RATIO.web)[0] / (RATIO[rec.platform] || RATIO.web)[1] };
    const key = rec.no + '|' + (rec.cols && rec.cols[0]) + '|' + rec.title;
    if (!cache.has(key)) cache.set(key, build(rec));
    return cache.get(key);
  };
})();
