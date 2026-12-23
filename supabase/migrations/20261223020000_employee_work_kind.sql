-- 직원을 등록하거나 고칠 때 근무 구분(현장직·사무직·대표)을 함께 저장한다. 나머지는 이전 정의와 같다.
create or replace function public.save_employees(rows jsonb)
returns setof uuid language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  target uuid;
begin
  for item in select * from jsonb_array_elements(rows) loop
    target := (item ->> 'id')::uuid;
    if target is null then
      insert into public.employees (site_id, user_id, name, department, position, duty, hired_on, left_on)
      values ((item ->> 'site_id')::uuid, (item ->> 'user_id')::uuid, item ->> 'name', coalesce(item ->> 'department', ''),
        coalesce(item ->> 'position', ''), coalesce(item ->> 'duty', ''), (item ->> 'hired_on')::date, (item ->> 'left_on')::date)
      returning id into target;
      insert into public.employee_private (id, birth, address, phone, note)
      values (target, (item ->> 'birth')::date, coalesce(item ->> 'address', ''), coalesce(item ->> 'phone', ''), coalesce(item ->> 'note', ''));
    else
      update public.employees set
        site_id = (item ->> 'site_id')::uuid, user_id = (item ->> 'user_id')::uuid, name = item ->> 'name',
        department = coalesce(item ->> 'department', ''), position = coalesce(item ->> 'position', ''), duty = coalesce(item ->> 'duty', ''),
        hired_on = (item ->> 'hired_on')::date, left_on = (item ->> 'left_on')::date
      where id = target and deleted_at is null;
      if not found then
        raise exception 'employee_not_found' using errcode = 'P0001';
      end if;
      update public.employee_private set
        birth = (item ->> 'birth')::date, address = coalesce(item ->> 'address', ''), phone = coalesce(item ->> 'phone', ''), note = coalesce(item ->> 'note', '')
      where id = target;
    end if;
    -- 근무 구분은 교육 대상·기준과 같은 값을 쓴다. 처음 정할 때는 교육을 빠뜨리지 않도록 개인정보·퇴직연금 교육의 대상으로 켜 둔다.
    if nullif(item ->> 'work_kind', '') is not null then
      insert into public.training_targets as t (id, work_kind, privacy, pension)
      values (target, item ->> 'work_kind', true, item ->> 'work_kind' <> '대표')
      on conflict (id) do update set work_kind = excluded.work_kind where t.work_kind <> excluded.work_kind;
    end if;
    return next target;
  end loop;
end;
$$;
