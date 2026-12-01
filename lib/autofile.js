// 자동 분류 (외부 의존성 없음). db는 Supabase 클라이언트처럼 from().insert/select/upsert를 가진 객체.
const MAX_AUTO_COLLECTIONS = 12; // 서랍이 이만큼 차면 새 서랍은 더 만들지 않고 미정리로 둔다

// Gemini가 고른 서랍에 넣고, 맞는 서랍이 없으면 Gemini가 지은 이름으로 새 서랍을 만든다
export async function autoFile(db, content, r, collections) {
  let ids = (r.suggested_collections || []).slice(0, 2);
  if (!ids.length && r.new_collection && collections.length < MAX_AUTO_COLLECTIONS) {
    const name = r.new_collection;
    const { data: made, error } = await db.from('collections')
      .insert({ owner_id: content.owner_id, name, sort_order: collections.length }).select('id').single();
    if (made) ids = [made.id];
    else if (error && error.code === '23505') { // 같은 이름이 방금 생겼다면 그 서랍으로
      const { data: ex } = await db.from('collections').select('id').eq('owner_id', content.owner_id).eq('name', name).maybeSingle();
      if (ex) ids = [ex.id];
    } else if (error) { console.warn('auto collection', error.message); }
  }
  if (!ids.length) return [];
  const { error } = await db.from('content_collections')
    .upsert(ids.map(id => ({ content_id: content.id, collection_id: id, owner_id: content.owner_id })), { onConflict: 'content_id,collection_id', ignoreDuplicates: true });
  if (error) { console.warn('auto file', error.message); return []; }
  return ids;
}
