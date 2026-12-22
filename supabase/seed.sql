-- 개발용 가상 데이터만 둔다. 실제 직원 이메일은 여기에 넣지 않는다.
insert into public.allowed_emails (email, role) values
  ('admin@example.test', 'admin'),
  ('staff@example.test', 'staff')
on conflict (email) do nothing;
