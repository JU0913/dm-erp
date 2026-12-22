-- 회신서의 '촉구서 받은 날'은 발행일, '회신 기한'은 발행일부터 10일 뒤로 채운다(2026-12-22 사용자 요청).
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select v.template_id, 2, v.title_field, v.required_company, v.fields_schema,
  regexp_replace(v.body_html,
    '<th>촉구서 받은 날</th><td>[^<]*</td><th>회신 기한\(10일\)</th><td>[^<]*</td>',
    '<th>촉구서 받은 날</th><td>{{doc.issued_on | date}}</td><th>회신 기한(10일)</th><td>{{doc.issued_on | after10days}}까지</td>')
from public.template_versions v join public.document_templates t on t.id = v.template_id
where t.key in ('leave_annual_1', 'leave_monthly_1') and v.version = 1;
