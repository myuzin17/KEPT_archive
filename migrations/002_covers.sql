-- KEPT 002: 직접 올린 표지 이미지
-- 이미 schema.sql을 실행한 프로젝트에서 이 파일만 SQL Editor에 붙여 넣고 Run.
-- 여러 번 실행해도 안전하다.

alter table public.contents add column if not exists cover_url   text;   -- 사용자가 올린 표지 (있으면 썸네일보다 우선)
alter table public.contents add column if not exists cover_path  text;   -- Storage 안의 파일 경로 (바꾸거나 지울 때 사용)
alter table public.contents add column if not exists cover_ratio real;   -- 가로/세로 비율

-- 표지 파일 보관 버킷. 공개 주소로 이미지를 보여 주고, 올리기와 지우기는 본인 폴더만 가능하다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

drop policy if exists covers_select_own on storage.objects;
drop policy if exists covers_insert_own on storage.objects;
drop policy if exists covers_update_own on storage.objects;
drop policy if exists covers_delete_own on storage.objects;
create policy covers_select_own on storage.objects for select to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy covers_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy covers_update_own on storage.objects for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy covers_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);
