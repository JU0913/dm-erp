-- 할 일과 일정을 관리자의 구글 캘린더로 보낸다. 주소는 관리자가 자기 구글 계정에 만든 Apps Script 웹 앱이다.
-- 이 주소를 알면 '디엠 ERP 일정' 캘린더에 일정을 넣고 지울 수 있으므로 관리자만 본다.
create table public.calendar_links (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  url text not null check (url ~ '^https://script\.google\.com/(a/macros/[a-z0-9.-]+|macros)/s/[A-Za-z0-9_-]{20,200}/exec$'),
  sent_at timestamptz,
  sent_count integer check (sent_count >= 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- 연결은 한 번에 하나만 쓴다.
create unique index calendar_links_one on public.calendar_links ((true)) where deleted_at is null;
create trigger calendar_links_updated_at before update on public.calendar_links for each row execute function public.set_updated_at();
create trigger calendar_links_audit after insert or update or delete on public.calendar_links for each row execute function public.write_audit_log();
alter table public.calendar_links enable row level security;
revoke all on public.calendar_links from anon, authenticated;
grant select, insert on public.calendar_links to authenticated;
grant update (sent_at, sent_count, deleted_at) on public.calendar_links to authenticated;
create policy calendar_links_select on public.calendar_links for select to authenticated using ((select public.has_role('admin')));
create policy calendar_links_insert on public.calendar_links for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy calendar_links_update on public.calendar_links for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
