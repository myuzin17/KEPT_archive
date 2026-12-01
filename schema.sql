-- KEPT: Supabase SQL Editor에 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하도록 if not exists / or replace를 썼다.

create extension if not exists pgcrypto;

-- ── 컬렉션 ─────────────────────────────────────
create table if not exists public.collections (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  color       text,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  unique (owner_id, name)
);

-- ── 기록 (PRD 8.2 contents) ────────────────────
create table if not exists public.contents (
  id                     uuid primary key default gen_random_uuid(),
  owner_id               uuid not null default auth.uid() references auth.users(id) on delete cascade,
  record_no              int  not null,
  source_type            text not null check (source_type in ('youtube','shorts','instagram','reel','web')),
  source_key             text not null,                 -- 정규화한 식별자 (yt:영상ID, ig:코드, web:주소)
  original_url           text not null,
  title                  text not null default '',
  title_is_temp          boolean not null default false,
  author                 text not null default '',
  thumbnail_url          text,
  duration_seconds       int,
  save_type              text not null default 'archive' check (save_type in ('archive','bookmark')),
  analysis_status        text not null default 'NOT_REQUESTED'
                         check (analysis_status in ('NOT_REQUESTED','PENDING','PROCESSING','COMPLETED','PARTIAL','FAILED')),
  one_line               text not null default '',
  summary                text not null default '',
  key_points             jsonb not null default '[]'::jsonb,   -- [{start_seconds, title, body}]
  tags                   text[] not null default '{}',
  analysis_scope         text not null default '',             -- 분석 범위 안내 (부분 분석일 때)
  last_error             text not null default '',
  suggested_collections  uuid[] not null default '{}',
  edited                 jsonb not null default '{}'::jsonb,   -- 사용자가 직접 고친 필드. 재분석이 덮어쓰지 않는다
  note                   text not null default '',
  is_favorite            boolean not null default false,
  metadata               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (owner_id, source_key),
  unique (owner_id, record_no)
);
create index if not exists contents_owner_created on public.contents (owner_id, created_at desc);

-- 기록 번호: 사용자별로 1부터. 한 번 붙으면 바뀌지 않는다.
create or replace function public.set_record_no() returns trigger language plpgsql as $$
begin
  if new.record_no is null then
    perform pg_advisory_xact_lock(hashtext(new.owner_id::text));
    select coalesce(max(record_no), 0) + 1 into new.record_no from public.contents where owner_id = new.owner_id;
  end if;
  return new;
end $$;
drop trigger if exists contents_record_no on public.contents;
create trigger contents_record_no before insert on public.contents for each row execute function public.set_record_no();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists contents_touch on public.contents;
create trigger contents_touch before update on public.contents for each row execute function public.touch_updated_at();

-- ── 기록과 컬렉션 (다대다) ─────────────────────
create table if not exists public.content_collections (
  content_id     uuid not null references public.contents(id) on delete cascade,
  collection_id  uuid not null references public.collections(id) on delete cascade,
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (content_id, collection_id)
);

-- ── 분석 이력 ──────────────────────────────────
create table if not exists public.analyses (
  id           bigserial primary key,
  content_id   uuid not null references public.contents(id) on delete cascade,
  owner_id     uuid not null references auth.users(id) on delete cascade,
  model        text,
  input_scope  text,
  status       text not null,
  result       jsonb,
  error        text,
  created_at   timestamptz not null default now()
);

-- ── 분석 작업 큐 (브라우저를 닫아도 남는다) ─────
create table if not exists public.analysis_jobs (
  id           bigserial primary key,
  content_id   uuid not null references public.contents(id) on delete cascade,
  owner_id     uuid not null references auth.users(id) on delete cascade,
  status       text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts     int  not null default 0,
  next_run_at  timestamptz not null default now(),
  lease_until  timestamptz,
  prev_status  text,
  last_error   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
-- 같은 기록에 진행 중인 작업은 하나만 (중복 실행 방지)
create unique index if not exists analysis_jobs_one_active on public.analysis_jobs (content_id) where status in ('queued','running');
create index if not exists analysis_jobs_due on public.analysis_jobs (status, next_run_at);

-- 작업 하나를 안전하게 집어 온다. 여러 실행기가 동시에 불러도 같은 작업을 두 번 잡지 않는다.
create or replace function public.claim_analysis_job(lease_seconds int default 290)
returns setof public.analysis_jobs language sql security definer set search_path = public as $$
  update public.analysis_jobs j
     set status = 'running', attempts = j.attempts + 1,
         lease_until = now() + make_interval(secs => lease_seconds), updated_at = now()
   where j.id = (
     select id from public.analysis_jobs
      where (status = 'queued' and next_run_at <= now())
         or (status = 'running' and lease_until < now())
      order by created_at
      limit 1
      for update skip locked)
  returning j.*;
$$;
revoke all on function public.claim_analysis_job(int) from public, anon, authenticated;
grant execute on function public.claim_analysis_job(int) to service_role;

-- ── 행 단위 보안: 본인 기록만 ───────────────────
alter table public.collections         enable row level security;
alter table public.contents            enable row level security;
alter table public.content_collections enable row level security;
alter table public.analyses            enable row level security;
alter table public.analysis_jobs       enable row level security;

do $$
declare t text;
begin
  foreach t in array array['collections','contents','content_collections'] loop
    execute format('drop policy if exists own_all on public.%I', t);
    execute format('create policy own_all on public.%I for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
  foreach t in array array['analyses','analysis_jobs'] loop
    execute format('drop policy if exists own_read on public.%I', t);
    execute format('create policy own_read on public.%I for select to authenticated using (owner_id = auth.uid())', t);
  end loop;
end $$;
-- analyses, analysis_jobs 쓰기는 서버(service_role)만 한다.

-- ── 직접 올린 표지 (migrations/002_covers.sql과 같은 내용) ──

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
