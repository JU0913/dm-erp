#!/usr/bin/env node
// templates/<key>/{meta.json, fields.json, body.html, style.css} → supabase/seed.templates.sql
// 이미 있는 양식은 건너뛴다 (운영 DB 의 양식은 화면에서 새 버전으로 관리).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "templates");
const q = (s) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const dollar = (s) => {
  let tag = "$tpl$";
  while (s.includes(tag)) tag = `$tpl${Math.random().toString(36).slice(2, 6)}$`;
  return `${tag}${s}${tag}`;
};

const keys = fs.readdirSync(dir).filter((k) => fs.statSync(path.join(dir, k)).isDirectory()).sort();
let sql = "-- 자동 생성 파일: npm run templates:seed (직접 수정 금지)\n\n";
for (const key of keys) {
  const read = (f) => fs.readFileSync(path.join(dir, key, f), "utf8");
  const meta = JSON.parse(read("meta.json"));
  const fields = JSON.parse(read("fields.json"));
  const roles = `array[${meta.issue_roles.map(q).join(",")}]::public.app_role[]`;
  const req = `array[${meta.required_context.map(q).join(",")}]::text[]`;
  sql += `with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values (${q(key)}, ${q(meta.name)}, ${q(meta.category)}, ${q(meta.number_prefix)}, ${meta.sensitive_area ? q(meta.sensitive_area) + "::public.sensitive_area" : "null"}, ${roles}, ${req}, ${q(meta.status)}::public.template_status, ${meta.sort}, ${q(meta.description)})
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, ${dollar(read("body.html"))}, ${dollar(JSON.stringify(fields))}::jsonb, ${dollar(read("style.css"))}, now() from t;

`;
}
fs.writeFileSync(path.join(root, "supabase", "seed.templates.sql"), sql);
console.log(`seed.templates.sql: ${keys.length}개 양식`);
