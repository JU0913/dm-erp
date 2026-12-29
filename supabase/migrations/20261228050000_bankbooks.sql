-- 통장사본. 법인서류와 같은 표에 은행 이름을 붙여 둔다. 새로 올리면 예전 것은 이력으로 남는다.
-- 계좌번호는 파일 안에만 있고 여기에 따로 적지 않는다.
alter table public.corp_papers add column bank text not null default '' check (char_length(bank) <= 50);
alter table public.corp_papers drop constraint corp_papers_kind_check;
alter table public.corp_papers add constraint corp_papers_kind_check check (kind in ('articles', 'business', 'registry', 'repair', 'bankbook'));
alter table public.corp_papers add constraint corp_papers_bankbook_bank check ((kind = 'bankbook') = (bank <> ''));
