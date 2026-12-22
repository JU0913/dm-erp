-- 할 일의 위험도. 늦었을 때의 피해로 정한다. 직접 적은 일은 시작일·위험도·연결 화면도 고칠 수 있다.
alter table public.tasks add column risk text not null default '보통' check (risk in ('높음', '보통', '낮음'));
grant update (start_on, risk, link) on public.tasks to authenticated;
