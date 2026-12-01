// 링크를 저장할 때 바로 채우는 메타데이터 (제목, 작성자, 썸네일). 실패해도 저장은 계속된다.
import { safeFetch } from './safe-fetch.js';
import { extractMeta, extractText } from './html.js';
import { tempTitle } from './link.js';

const GENERIC_TITLES = /^(instagram|youtube|login|log in|로그인)$/i;

async function youtubeMeta(p) {
  const r = await safeFetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(p.url)}`, { timeout: 5000, accept: 'application/json' });
  const j = JSON.parse(r.text);
  return {
    title: j.title || '',
    author: j.author_name || '',
    thumbnail: p.platform === 'youtube' ? `https://i.ytimg.com/vi/${p.videoId}/mqdefault.jpg` : (j.thumbnail_url || `https://i.ytimg.com/vi/${p.videoId}/hqdefault.jpg`)
  };
}

export async function fetchPage(url) {
  const r = await safeFetch(url);
  if (!/html|xml|text\/plain/i.test(r.contentType)) throw new Error('웹 페이지가 아니라 본문을 읽을 수 없어요.');
  return { finalUrl: r.url, meta: extractMeta(r.text), text: extractText(r.text) };
}

export async function fetchMeta(p) {
  const fallback = { title: tempTitle(p), author: p.platform === 'web' ? p.host : '', thumbnail: null, temp: true };
  try {
    if (p.platform === 'youtube' || p.platform === 'shorts') {
      const m = await youtubeMeta(p);
      return { ...fallback, ...m, title: m.title || fallback.title, temp: !m.title };
    }
    const { meta } = await fetchPage(p.url);
    const title = meta.title && !GENERIC_TITLES.test(meta.title.trim()) ? meta.title.slice(0, 300) : '';
    return {
      title: title || fallback.title,
      author: meta.author || meta.siteName || fallback.author,
      thumbnail: /^https:\/\//.test(meta.image) ? meta.image : null,
      temp: !title
    };
  } catch {
    return fallback;
  }
}
