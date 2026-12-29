-- 구글 캘린더와 자동으로 맞추기. 켜고 끄는 것과 가져올 범위는 calendar_links(변경 기록이 남는다)에 둔다.
alter table public.calendar_links
  add column auto boolean not null default false,
  -- 연결한 사람의 기본 캘린더도 가져온다. 끄면 '디엠 ERP 일정'에 직접 넣은 것만 가져온다.
  add column mine boolean not null default false,
  -- 쉼표로 나눈 말. 제목에 들어 있으면 가져오지 않는다.
  add column skip text not null default '' check (char_length(skip) <= 1000);
grant update (auto, mine, skip) on public.calendar_links to authenticated;

-- 구글에서 읽어 온 일정의 사본과 맞춘 때. 몇 분마다 통째로 바뀌는 사본이고 개인 일정이 들어 있어 변경 기록(audit_logs)에는 남기지 않는다.
-- 관리자라도 연결한 본인만 본다.
create table public.calendar_sync (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  link_id uuid not null unique references public.calendar_links (id),
  -- 구글에 붙여 넣은 코드의 판. 2부터 가져오기를 할 수 있다.
  version integer not null default 1,
  events jsonb not null default '[]' check (jsonb_typeof(events) = 'array' and octet_length(events::text) < 1000000),
  sent_at timestamptz,
  sent_count integer not null default 0,
  sent_hash text not null default '',
  pulled_at timestamptz,
  -- 이때까지는 다시 맞추지 않는다. 두 창이 함께 보내는 것을 막고, 실패하면 잠시 쉰다.
  next_at timestamptz not null default now(),
  error text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create trigger calendar_sync_updated_at before update on public.calendar_sync for each row execute function public.set_updated_at();
alter table public.calendar_sync enable row level security;
revoke all on public.calendar_sync from anon, authenticated;
grant select, insert on public.calendar_sync to authenticated;
grant update (version, events, sent_at, sent_count, sent_hash, pulled_at, next_at, error, deleted_at) on public.calendar_sync to authenticated;
create policy calendar_sync_select on public.calendar_sync for select to authenticated using ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy calendar_sync_insert on public.calendar_sync for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy calendar_sync_update on public.calendar_sync for update to authenticated
  using ((select public.has_role('admin')) and created_by = (select auth.uid())) with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
