import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseLink } from '../lib/link.js';
import { extractMeta, extractText, decodeEntities } from '../lib/html.js';
import { parseResult, buildPrompt, BadAnalysis } from '../lib/analysis.js';
import { isPrivateIp } from '../lib/safe-fetch.js';

test('유튜브 링크 변형은 같은 기록으로 묶인다', () => {
  const keys = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'youtube.com/watch?v=dQw4w9WgXcQ&t=30s',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share'
  ].map(u => parseLink(u).key);
  assert.deepEqual(new Set(keys), new Set(['yt:dQw4w9WgXcQ']));
  assert.equal(parseLink('https://youtu.be/dQw4w9WgXcQ').url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('쇼츠, 릴스, 게시물, 웹을 구분한다', () => {
  assert.equal(parseLink('https://www.youtube.com/shorts/abcDEF12345').platform, 'shorts');
  assert.equal(parseLink('https://www.instagram.com/reel/C1abcDEF/?igsh=xx').platform, 'reel');
  assert.equal(parseLink('https://instagram.com/p/C1abcDEF/').platform, 'instagram');
  assert.equal(parseLink('https://instagram.com/p/C1abcDEF/').key, parseLink('https://www.instagram.com/p/C1abcDEF').key);
  const w = parseLink('https://example.com/a/b/?utm_source=x&id=3');
  assert.equal(w.platform, 'web');
  assert.equal(w.key, 'web:example.com/a/b?id=3');
});

test('잘못된 링크는 거절한다', () => {
  for (const bad of ['', 'hello', 'ftp://x.com/a', 'javascript:alert(1)', 'https://user:pw@example.com', 'https://www.youtube.com/watch?v=<script>']) {
    assert.equal(parseLink(bad), null, bad);
  }
});

test('브라우저용 링크 해석이 서버와 같다', () => {
  const ctx = { window: {}, URL, URLSearchParams };
  vm.runInNewContext(fs.readFileSync(new URL('../js/link.js', import.meta.url), 'utf8'), ctx);
  const urls = ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/shorts/abcDEF12345', 'https://www.instagram.com/reel/C1abcDEF/', 'https://example.com/x?b=2&a=1&utm_medium=y', 'nope'];
  for (const u of urls) assert.deepEqual(JSON.parse(JSON.stringify(ctx.window.parseLink(u))), JSON.parse(JSON.stringify(parseLink(u))), u);
});

test('HTML에서 메타데이터와 본문을 뽑는다', () => {
  const html = `<html><head><title>Fallback</title><meta property="og:title" content="진짜 &amp; 제목"><meta name="description" content="설명"><meta property="og:image" content="https://x.com/i.png"></head>
  <body><nav>메뉴</nav><article><h1>머리말</h1><p>첫 문단&nbsp;입니다.</p><script>alert(1)</script><p>둘째 문단</p>${'<p>채움</p>'.repeat(300)}</article><footer>꼬리</footer></body></html>`;
  const m = extractMeta(html);
  assert.equal(m.title, '진짜 & 제목');
  assert.equal(m.description, '설명');
  assert.equal(m.image, 'https://x.com/i.png');
  const t = extractText(html);
  assert.match(t, /첫 문단 입니다/);
  assert.doesNotMatch(t, /alert|메뉴|꼬리/);
  assert.equal(decodeEntities('&#xAC00;&#44032;&lt;'), '가가<');
});

test('Gemini 응답을 검증하고 정리한다', () => {
  const cols = [{ id: 'c1', name: '요리' }, { id: 'c2', name: '여행' }];
  const r = parseResult(JSON.stringify({
    title: ' 제목 ', one_line: '한 줄', summary: '요약',
    key_points: [{ start_seconds: 30, title: 'a', body: 'b' }, { start_seconds: 99999, title: 'c', body: 'd' }, { start_seconds: -1, title: '', body: '' }],
    tags: ['#발효', '발효', '반죽'], suggested_collections: ['요리', '없는것'], coverage: 'partial', coverage_note: '캡션만'
  }), { collections: cols, durationSec: 600 });
  assert.equal(r.title, '제목');
  assert.deepEqual(r.key_points.map(p => p.start_seconds), [30, -1]);
  assert.deepEqual(r.tags, ['발효', '반죽']);
  assert.deepEqual(r.suggested_collections, ['c1']);
  assert.equal(r.partial, true);
  assert.throws(() => parseResult('not json'), BadAnalysis);
  assert.throws(() => parseResult({ summary: '', one_line: '' }), BadAnalysis);
});

test('지시문에 컬렉션 목록과 영상 규칙이 들어간다', () => {
  const p = buildPrompt({ platform: 'youtube', collections: [{ name: '요리' }] });
  assert.match(p, /"요리"/);
  assert.match(p, /start_seconds/);
  assert.match(buildPrompt({ platform: 'web' }), /모두 -1/);
});

test('내부망 주소를 막는다', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1', '100.64.0.1']) assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '142.250.1.1', '2606:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
});

test('키포인트 시각 입력을 초로 바꾼다', () => {
  const ctx = { window: {}, URL, URLSearchParams };
  vm.runInNewContext(fs.readFileSync(new URL('../js/link.js', import.meta.url), 'utf8'), ctx);
  const p = ctx.window.parseClock;
  assert.equal(p(''), null);
  assert.equal(p('  '), null);
  assert.equal(p('83'), 83);
  assert.equal(p('1:23'), 83);
  assert.equal(p('1:02:03'), 3723);
  assert.equal(p(' 0:05 '), 5);
  for (const bad of ['1:60', 'abc', '1:2:3:4', '-5', '1.5', '1:']) assert.ok(Number.isNaN(p(bad)), bad);
});

test('서랍 색상 코드를 정리한다', () => {
  const ctx = { window: {}, URL, URLSearchParams };
  vm.runInNewContext(fs.readFileSync(new URL('../js/link.js', import.meta.url), 'utf8'), ctx);
  const h = ctx.window.normHex;
  assert.equal(h('#C8463A'), '#c8463a');
  assert.equal(h('c8463a'), '#c8463a');
  assert.equal(h(' #ABC '), '#aabbcc');
  for (const bad of ['', '#12', '#12345', '#ggg000', 'red', '#1234567', null]) assert.equal(h(bad), null, String(bad));
});

test('맞는 서랍이 없을 때만 새 서랍 이름을 받는다', () => {
  const cols = [{ id: 'c1', name: '요리' }];
  const base = { one_line: '한 줄', summary: '요약', key_points: [], tags: [], coverage: 'full', coverage_note: '' };
  const fresh = parseResult({ ...base, suggested_collections: [], new_collection: ' #재테크 ' }, { collections: cols });
  assert.equal(fresh.new_collection, '재테크');
  assert.deepEqual(fresh.suggested_collections, []);
  // 기존 서랍과 같은 이름이면 새로 만들지 않고 그 서랍으로
  const same = parseResult({ ...base, suggested_collections: [], new_collection: '요리' }, { collections: cols });
  assert.equal(same.new_collection, '');
  assert.deepEqual(same.suggested_collections, ['c1']);
  // 기존 서랍을 골랐으면 새 이름은 버린다
  const both = parseResult({ ...base, suggested_collections: ['요리'], new_collection: '여행' }, { collections: cols });
  assert.equal(both.new_collection, '');
  assert.match(buildPrompt({ platform: 'web', collections: cols }), /new_collection/);
});

test('자동 분류: 고른 서랍에 넣고, 없으면 새 서랍을 만든다', async () => {
  const { autoFile } = await import('../lib/autofile.js');
  // 쓰기만 기록하는 가짜 DB
  const fakeDb = (existingName) => {
    const log = { inserted: [], linked: [] };
    const db = {
      log,
      from(table) {
        return {
          insert(row) { log.inserted.push({ table, row }); return { select: () => ({ single: async () => (row.name === existingName ? { data: null, error: { code: '23505' } } : { data: { id: 'new-' + row.name }, error: null }) }) }; },
          select() { const q = { eq: () => q, maybeSingle: async () => ({ data: { id: 'old-' + existingName }, error: null }) }; return q; },
          async upsert(rows) { log.linked.push(...rows.map(x => x.collection_id)); return { error: null }; }
        };
      }
    };
    return db;
  };
  const content = { id: 'k1', owner_id: 'u1' };
  let db = fakeDb();
  assert.deepEqual(await autoFile(db, content, { suggested_collections: ['c1'], new_collection: '' }, [{ id: 'c1', name: '요리' }]), ['c1']);
  assert.equal(db.log.inserted.length, 0);
  db = fakeDb();
  assert.deepEqual(await autoFile(db, content, { suggested_collections: [], new_collection: '재테크' }, []), ['new-재테크']);
  assert.deepEqual(db.log.linked, ['new-재테크']);
  db = fakeDb('여행'); // 같은 이름이 이미 있으면 그 서랍으로
  assert.deepEqual(await autoFile(db, content, { suggested_collections: [], new_collection: '여행' }, []), ['old-여행']);
  db = fakeDb(); // 서랍이 가득 차면 새로 만들지 않는다
  const full = Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, name: 'n' + i }));
  assert.deepEqual(await autoFile(db, content, { suggested_collections: [], new_collection: '새것' }, full), []);
  assert.equal(db.log.inserted.length, 0);
});

test('Gemini가 붐비면 간격을 늘려 가며 오래 다시 시도한다', async () => {
  const { retryPlan, tooMany, MAX_BUSY_ATTEMPTS } = await import('../lib/retry.js');
  const busy = { busy: true, message: 'x' };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(n => retryPlan(busy, n).delayMs / 1000), [30, 60, 120, 240, 480, 960, 1800]);
  assert.match(retryPlan(busy, 3).message, /붐벼서 2분 뒤/);
  assert.equal(retryPlan(busy, MAX_BUSY_ATTEMPTS).retry, false);
  // 한도 초과가 끝까지 이어지면 오늘 사용량을 다 쓴 것
  assert.match(retryPlan({ busy: true, quota: true, message: 'x' }, MAX_BUSY_ATTEMPTS).message, /내일 다시/);
  // 일반 일시 오류는 세 번까지, 영구 오류는 바로 멈춘다
  assert.equal(retryPlan({ transient: true, message: 'net' }, 2).retry, true);
  assert.equal(retryPlan({ transient: true, message: 'net' }, 3).retry, false);
  assert.equal(retryPlan({ permanent: true, message: 'key' }, 1).retry, false);
  assert.equal(tooMany(MAX_BUSY_ATTEMPTS), false);
  assert.equal(tooMany(MAX_BUSY_ATTEMPTS + 1), true);
});
