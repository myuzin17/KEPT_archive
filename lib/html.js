// HTML에서 메타데이터와 본문 텍스트를 뽑는다. 외부 의존성 없음.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export function decodeEntities(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

function metaContent(html, attr, name) {
  const re = new RegExp(`<meta[^>]+${attr}\\s*=\\s*["']${name}["'][^>]*>`, 'i');
  const tag = html.match(re);
  if (!tag) return '';
  const c = tag[0].match(/content\s*=\s*["']([^"']*)["']/i);
  return c ? decodeEntities(c[1]).trim() : '';
}

export function extractMeta(html) {
  const h = String(html || '');
  const titleTag = (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  return {
    title: metaContent(h, 'property', 'og:title') || metaContent(h, 'name', 'twitter:title') || decodeEntities(titleTag).replace(/\s+/g, ' ').trim(),
    description: metaContent(h, 'property', 'og:description') || metaContent(h, 'name', 'description'),
    image: metaContent(h, 'property', 'og:image') || metaContent(h, 'name', 'twitter:image'),
    siteName: metaContent(h, 'property', 'og:site_name'),
    author: metaContent(h, 'name', 'author') || metaContent(h, 'property', 'article:author')
  };
}

// 본문 텍스트: 스크립트, 스타일, 메뉴, 꼬리말을 걷어 내고 남은 글자만
export function extractText(html, max = 60000) {
  let h = String(html || '');
  const main = h.match(/<(article|main)[\s>][\s\S]*?<\/\1>/i);
  if (main && main[0].length > 2000) h = main[0];
  h = h.replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe|template)[\s\S]*?<\/\1>/gi, ' ')
       .replace(/<!--[\s\S]*?-->/g, ' ')
       .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
       .replace(/<[^>]+>/g, ' ');
  const text = decodeEntities(h)
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  return text.length > max ? text.slice(0, max) : text;
}
