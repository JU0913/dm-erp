-- 양식의 회사 이름을 '(주)디엠공업사'처럼 줄여 쓰고 사업장 이름(서초정비사업소)을 뺀다.
-- 법인정보에는 등기된 상호를 그대로 두고, 양식에서 corp 필터로 줄인다. 이미 발행한 문서는 예전 버전을 써서 바뀌지 않는다.
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select template_id, version + 1, title_field, required_company, fields_schema, body
from (
  select distinct on (v.template_id) v.*,
    replace(replace(replace(v.body_html,
      '담당 사업장: {{site.name}} · {{site.address}}', '사업장 주소: {{site.address}}'),
      ' {{site.name}}', ''),
      '{{company.legal_name}}', '{{company.legal_name | corp}}') as body
  from public.template_versions v order by v.template_id, v.version desc
) latest
where body <> body_html;
