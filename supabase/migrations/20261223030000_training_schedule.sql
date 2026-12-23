-- 연간 일정마다 미리 정해 두는 날짜·시간·장소·강사·내용. 교육 기록과 교육일지를 만들 때 그대로 채운다.
-- slot: 매달 하는 교육 '2027-01', 해마다 하는 교육 '2027', 사람마다 기한이 있는 교육 '2027-03-01:<직원 id>'
create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.training_courses (id),
  slot text not null check (slot ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2}:[0-9a-f-]{36})?)?$'),
  held_on date,
  starts_at time,
  ends_at time,
  -- 비어 있으면 교육 종류의 기본 시간을 쓴다. 현장직과 사무직의 기준이 같은 교육은 field_minutes만 쓴다.
  field_minutes int check (field_minutes between 1 and 600),
  office_minutes int check (office_minutes between 1 and 600),
  method text check (method in ('집합교육', '온라인', '외부 위탁', '자료 배포')),
  place text not null default '' check (char_length(place) <= 100),
  instructor text not null default '' check (char_length(instructor) <= 100),
  content text not null default '' check (char_length(content) <= 2000),
  materials text not null default '' check (char_length(materials) <= 500),
  skipped boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slot),
  constraint training_plans_hours_valid check ((starts_at is null) = (ends_at is null) and ends_at > starts_at)
);
create trigger training_plans_updated_at before update on public.training_plans for each row execute function public.set_updated_at();
create trigger training_plans_audit after insert or update or delete on public.training_plans for each row execute function public.write_audit_log();
alter table public.training_plans enable row level security;
revoke all on public.training_plans from anon, authenticated;
grant select, insert on public.training_plans to authenticated;
grant update (held_on, starts_at, ends_at, field_minutes, office_minutes, method, place, instructor, content, materials, skipped) on public.training_plans to authenticated;
create policy training_plans_select on public.training_plans for select to authenticated using ((select public.has_role('admin')));
create policy training_plans_insert on public.training_plans for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy training_plans_update on public.training_plans for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

-- 여러 달을 한 번에 정할 때 하나라도 실패하면 모두 취소된다. security invoker라 RLS가 그대로 적용된다.
create function public.save_training_plans(rows jsonb)
returns void language sql security invoker set search_path = ''
as $$
  insert into public.training_plans (course_id, slot, held_on, starts_at, ends_at, field_minutes, office_minutes, method, place, instructor, content, materials, skipped)
  select r.course_id, r.slot, r.held_on, r.starts_at, r.ends_at, r.field_minutes, r.office_minutes, r.method, r.place, r.instructor, r.content, r.materials, r.skipped
  from jsonb_to_recordset(rows) as r(course_id uuid, slot text, held_on date, starts_at time, ends_at time, field_minutes int, office_minutes int,
    method text, place text, instructor text, content text, materials text, skipped boolean)
  on conflict (course_id, slot) do update set held_on = excluded.held_on, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
    field_minutes = excluded.field_minutes, office_minutes = excluded.office_minutes, method = excluded.method, place = excluded.place,
    instructor = excluded.instructor, content = excluded.content, materials = excluded.materials, skipped = excluded.skipped;
$$;
revoke execute on function public.save_training_plans(jsonb) from public, anon;
grant execute on function public.save_training_plans(jsonb) to authenticated;
