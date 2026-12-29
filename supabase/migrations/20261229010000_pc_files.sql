-- 개인정보가 든 파일은 구글드라이브 화면이 아니라 이 PC의 C드라이브에서 연다. 구글시트로 열면 엑셀 양식이 바뀌기 때문이다.
-- ERP에는 위치만 적고 파일 내용은 넣지 않는다. 실제로 여는 일과 파일 종류 검사는 src/lib/pc-files.ts에 있다.
alter table public.drive_links alter column url drop not null;
alter table public.drive_links add column path text
  check (char_length(path) <= 400 and path ~ '^[A-Z]:\\[^<>:"/|?*[:cntrl:]]+$' and path !~ '(^|\\)\.\.?(\\|$)');
alter table public.drive_links add constraint drive_links_place check (url is not null or path is not null);
create unique index drive_links_path_key on public.drive_links (lower(path)) where deleted_at is null;
grant update (path) on public.drive_links to authenticated;
