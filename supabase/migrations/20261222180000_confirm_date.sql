-- 월별 확인서의 확인일을 발행일로 채운다(2026-12-22 사용자 요청).
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select v.template_id, 2, v.title_field, v.required_company, v.fields_schema,
  replace(v.body_html, '<td>{{row.left}}</td><td></td><td></td>', '<td>{{row.left}}</td><td>{{doc.issued_on | dots}}</td><td></td>')
from public.template_versions v join public.document_templates t on t.id = v.template_id
where t.key = 'leave_monthly_confirm' and v.version = 1;
