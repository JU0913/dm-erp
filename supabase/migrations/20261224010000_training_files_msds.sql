-- 교육 사진·자료·증빙 파일. 교육 자료는 교육 종류에, 나머지는 한 번의 교육(session)에 붙는다.
create table public.training_files (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  course_id uuid not null references public.training_courses (id),
  session_id uuid references public.training_sessions (id),
  kind text not null check (kind in ('교육자료', '사진', '서명본', '수료증', '발송내역', '실시확인서', '기타')),
  file_id uuid not null references public.files (id),
  name text not null check (char_length(name) between 1 and 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint training_files_place_check check ((kind = '교육자료') = (session_id is null))
);
create index training_files_course_idx on public.training_files (course_id) where deleted_at is null;
create index training_files_session_idx on public.training_files (session_id) where deleted_at is null;
create trigger training_files_updated_at before update on public.training_files for each row execute function public.set_updated_at();
create trigger training_files_audit after insert or update or delete on public.training_files for each row execute function public.write_audit_log();
alter table public.training_files enable row level security;
revoke all on public.training_files from anon, authenticated;
grant select, insert on public.training_files to authenticated;
grant update (deleted_at) on public.training_files to authenticated;
create policy training_files_select on public.training_files for select to authenticated using ((select public.has_role('admin')));
create policy training_files_insert on public.training_files for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy training_files_update on public.training_files for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

-- 강의 자료는 커서 브라우저가 저장소로 바로 올린다. 형식은 올린 뒤 서버가 파일 앞부분을 보고 다시 확인한다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('training', 'training', false, 52428800, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/zip', 'application/x-ole-storage']);
create policy training_storage_select on storage.objects for select to authenticated using (bucket_id = 'training' and (select public.has_role('admin')));
create policy training_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'training' and (select public.has_role('admin')));

-- 화면에서 바꾸는 숫자 하나짜리 설정. 정비 자격인력 필요 인원처럼 코드에 못 박을 수 없는 값을 둔다.
create table public.app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('repair_staff')),
  value int not null check (value between 0 and 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger app_settings_updated_at before update on public.app_settings for each row execute function public.set_updated_at();
create trigger app_settings_audit after insert or update or delete on public.app_settings for each row execute function public.write_audit_log();
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
grant update (value) on public.app_settings to authenticated;
create policy app_settings_select on public.app_settings for select to authenticated using ((select public.has_role('admin')));
create policy app_settings_update on public.app_settings for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
-- 2026-12-24 사용자가 알려준 필요 인원
insert into public.app_settings (key, value, created_by) values ('repair_staff', 2, null);

-- 회사가 정한 교육 방식(2026-12-24 사용자 결정)
update public.training_courses set guide = '해마다 1회 전원이 받습니다. 우리 회사는 A4 2장짜리 자료를 게시하는 간이교육으로 하고, 게시한 사진을 3년 보관합니다. 교육일지와 서명은 받지 않습니다.' where code = 'disability';
update public.training_courses set guide = '퇴직연금(DB형) 가입자에게 해마다 1회 이상 합니다. 연금사업자에게 자료 발송 방식으로 위탁하고, 교육 실시확인서와 발송내역을 받아 보관합니다.' where code = 'pension';

-- MSDS 목록. 2026년 상반기 작업환경측정 결과표의 사용 화학물질 71종과 따로 받은 Reducer Standard. 이미 같은 이름이 있으면 넣지 않는다.
insert into public.work_records (menu, title, status, data, created_by)
select 'msds', v.title, '사용 중', v.data::jsonb, null from (values
  ('SM-70', '{"place": "판금", "use": "용접", "amount_text": "1 kg", "hazard": "용접흄,산화철,망간"}'),
  ('WT144', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0.1 - <0.1%"}'),
  ('WT342', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이소프로필 알코올 1 - <3%\n스티렌 <0.1%\n산화에틸렌 <0.1%"}'),
  ('WT343', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0.1%\n산화에틸렌 0.1%"}'),
  ('WT345', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이소프로필 알코올 1 - <3%\n스티렌 <0.1%\n산화에틸렌 <0.1%"}'),
  ('WT366', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%\n이산화티타늄 3 - <5%"}'),
  ('WT367', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 5 - <10%\n운모 1 - <3%"}'),
  ('WT369', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "산화철 3 - <5%\n운모 3 - <5%"}'),
  ('WT370', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%\n이산화티타늄 3 - <5%"}'),
  ('WT371', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%\n산화철 3 - <5%"}'),
  ('WT372', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 3 - <5%\n운모 3 - <5%"}'),
  ('WT373', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%\n산화철 3 - <5%"}'),
  ('WT374', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%\n이산화티타늄 3 - <5%"}'),
  ('WT375', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 - <5%"}'),
  ('WT376', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 3 - <5%\n운모 3 - <5%"}'),
  ('WT377', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "산화 알루미늄 5 - <10%"}'),
  ('WT378', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "측정 대상 물질 없음"}'),
  ('WT 188', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "메틸 이소부틸 케톤 0.1 ~ 0.3%\n스티렌 0 ~ 0.1%"}'),
  ('WT 321', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 40 ~ 50%\n산화규소 1 ~ 3%\n수산화알루미늄 1 ~ 3%\n이소프로필 알코올 1 ~ 3%\n스티렌 0 ~ 0.1%"}'),
  ('WT 323', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0.1미만%\n산화에틸렌 0.1미만%"}'),
  ('WT 357', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "aluminum 5 ~10%\n이소프로필 알코올 3 ~ 5%\n스티렌 0.1미만%\n산화에틸렌 0.1미만%"}'),
  ('WT 380', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 3 ~ 5%\n산화 알루미늄 1 ~ 3%"}'),
  ('WT 386', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0.1 ~ 0.3%\n산화에틸렌 0.1미만%"}'),
  ('WT 389', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "aluminum 5 ~ 10%\n이소프로필 알코올 3 ~ 5%\n스티렌 0.1미만%\n산화에틸렌 0.1미만%"}'),
  ('WT 390', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "aluminum 5 ~ 10%\n이소프로필 알코올 1 ~ 3%\n스티렌 0.1미만%\n산화에틸렌 0.1미만%"}'),
  ('SPIES HECKER WT 400', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "n-아밀 알코올 3 ~ 5%\nn,n-다이메틸에탄올아민 0.1 ~ 0.3%\nn,n-dimethylisopropylamine 0.1 ~ 0.3%"}'),
  ('WT 300', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "메틸 에틸 케톤 1 ~ 3%"}'),
  ('WT 303', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "aluminum 1 ~ 3%\n스티렌 0 ~ 0.1%"}'),
  ('WT 304', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "유리섬유 울(fiberglass wool) 3 ~ 5%\n은 1 ~ 3%"}'),
  ('WT 305', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이소프로필 알코올 3 ~ 5%"}'),
  ('WT 307', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "aluminum 1 ~ 3%"}'),
  ('WT 308', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0 ~ 0.1%"}'),
  ('WT 309', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0 ~ 0.1%"}'),
  ('WT 310', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0 ~ 0.1%"}'),
  ('WT 311', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "스티렌 0 ~ 0.1%"}'),
  ('WT 312', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "산화규소 3 ~ 5%\n이산화티타늄 1 ~ 3%"}'),
  ('WT352', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "이산화티타늄 5~10%\nn-아밀 알코올 3~5%\nn,n-다이메틸에탄올아민 0.1~0.3%\nn,n-dimethylisopropylamine 0.1~0.3%\n스티렌 0~0.1%"}'),
  ('WT353', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "n-아밀 알코올 1~3%\nn,n-다이메틸에탄올아민 0.1~0.3%\nn,n-dimethylisopropylamine 0.1~0.3%\n스티렌 <0.1%"}'),
  ('WT337', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "n,n-다이메틸에탄올아민 0.1~0.3%\n스티렌 <0.1%\n산화에틸렌 <0.1%"}'),
  ('WT336', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "c.i. pigment brown 025 10~20%\nn,n-다이메틸에탄올아민 0.3~<1%\n아세톤 0.1~0.3%\nn,n-dimethylisopropylamine 0.1~0.3%"}'),
  ('WT338', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "디프로필렌 글리콜메틸 에테르 1~<3%\nn,n-다이메틸에탄올아민 0.3~<1%\n스티렌 <0.1%\n산화에틸렌 <0.1%"}'),
  ('WT 320', '{"place": "도장·샌딩", "use": "도료", "amount_text": "5 L", "hazard": "운모 3 ~ 5%\n이산화티타늄 3 ~ 5%"}'),
  ('90-A 177', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 7 % - < 10"}'),
  ('90-A 201', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 15 % - < 20"}'),
  ('90-A 306', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30"}'),
  ('90-A 307', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 10 % - < 12,5"}'),
  ('98-M 319', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 12.5 % - < 15"}'),
  ('90-A 640', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 15 % - < 20"}'),
  ('90-A 695', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 12,5 % - < 15"}'),
  ('98-M 919', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 12,5 % - < 15"}'),
  ('90-A 924', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30"}'),
  ('90-A 927', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 12.5 % - < 15"}'),
  ('55-M 930', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "초산 부틸 >= 30 % - < 50\n메틸 이소부틸 케톤 >= 12,5 % - < 15\n크실렌 >= 7 % - < 10\no-크실렌 >= 3 % - < 5\n에틸벤젠 >= 1 % - < 2\n시클로헥산 >= 0,1 % - < 0,2"}'),
  ('98-M 930', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 12,5 % - < 15"}'),
  ('90-A 323', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25"}'),
  ('90-A 329', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 12,5 % - < 15"}'),
  ('90-A 347', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 10 % - < 12,5"}'),
  ('90-A 349', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 30-50%\nsec-부틸알코올 10-12.5%"}'),
  ('90-A 350', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 15 % - < 20"}'),
  ('90-A 359', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 25 % - < 30\nsec-부틸알코올 >= 15 % - < 20"}'),
  ('93-M 363', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "2-부톡시에탄올 >= 20 % - < 25\nsec-부틸알코올 >= 15 % - < 20"}'),
  ('93-E 3', '{"place": "도장·샌딩", "use": "수용성도료", "amount_text": "5 L", "hazard": "1,2-벤즈아이소티아졸린-3-온 0.1% 미만\n2-메틸-4-이소티아졸린-3-온 0.1% 미만"}'),
  ('T107 에코 표준 신나', '{"place": "도장·샌딩", "use": "신나", "amount_text": "18 L", "hazard": "크실렌 5-10%"}'),
  ('특 락카 희석제', '{"place": "도장·샌딩", "use": "신나", "amount_text": "18 L", "hazard": "아세톤 20 ± 25%\n톨루엔 35 ± 40%\n시클로헥산 0.5~0.9%\n헵탄 0.1~0.5%\n초산 부틸 30 ± 35%"}'),
  ('Autoclear HyPerform HS Fast', '{"place": "도장·샌딩", "use": "클리어코트 주제", "amount_text": "18 L", "hazard": "초산 부틸 ≥45 - <50%\ndioctyltin dilaurate ≥0.3 - <5%", "maker": "PT Akzo Nobel Car Refinishes Indonesia", "revised_on": "2024-02-21"}'),
  ('Autoclear HyPerform HS Hardener', '{"place": "도장·샌딩", "use": "클리어코트 경화제", "amount_text": "10 L", "hazard": "초산 부틸 ≥10 - <15%\n크실렌 ≥10 - <15%\n에틸벤젠 ≥0.1 - <5%\n헥사메틸렌 디이소시아네이트 <1%", "maker": "PT Akzo Nobel Car Refinishes Indonesia", "revised_on": "2024-02-21"}'),
  ('P5000', '{"place": "도장·샌딩", "use": "서페이서", "amount_text": "18 L", "hazard": "이산화티타늄 10-20%\n초산 부틸 10-20%\n활석 10-20%\n크실렌 5-10%\n메틸 이소부틸 케톤 1-5%\n톨루엔 1-5%\n에틸벤젠 0.1-<1%\n산화규소(결정체 석영) 0.1-<1%\n2-부톡시에탄올 0.1-<1%"}'),
  ('MAXILIGHT ULTRA', '{"place": "도장·샌딩", "use": "퍼티", "amount_text": "3 kg", "hazard": "스티렌"}'),
  ('BPO Paste Hardener', '{"place": "도장·샌딩", "use": "퍼티 경화제", "amount_text": "0.6 kg", "hazard": "과산화벤조일 (94-36-0) 45-52%\n디메틸프탈레이트 (131-11-3) 25-35%"}'),
  ('SAE 0W-30', '{"place": "일반정비", "use": "엔진오일", "amount_text": "10 kg", "hazard": ""}'),
  ('현대모비스 4계절용 부동액', '{"place": "일반정비", "use": "부동액", "amount_text": "10 kg", "hazard": "에틸렌글리콜"}'),
  ('Autoclear HyPerform HS Reducer Standard', '{"place": "도장·샌딩", "use": "클리어코트 희석제", "hazard": "1-도데케인싸이올 40~45%\n뷰틸 아세테이트 30~35%\n3-에톡시-프로피온산 에틸 에스터 15~20%\n2-헵타논 5% 이하\n스티렌(페닐 에틸렌) 5% 이하\n옥타메틸사이클로테트라실록산 5% 이하", "maker": "PT Akzo Nobel Car Refinishes Indonesia", "revised_on": "2024-02-21"}')
) as v (title, data)
where not exists (select 1 from public.work_records r where r.menu = 'msds' and r.title = v.title and r.deleted_at is null);
