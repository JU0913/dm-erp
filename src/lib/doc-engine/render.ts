// 양식 렌더러. 미리보기와 PDF가 같은 함수를 쓴다. 코드 실행은 없고, 값은 항상 HTML 이스케이프한다.
//   {{company.legal_name}}  {{input.birth | date}}  {{logo}}  {{seal}}
//   {{#if input.reference}} … {{/if}}      {{#each input.holders}} … {{row.name}} … {{/each}}
import { COMPANY_FIELDS, isDate } from '@/lib/company';
import { addDays } from '@/lib/dates';
import type { DocContext, DocField, DocInput, RowValue } from './types';

const TOKEN = /\{\{\s*(#if|#each|\/if|\/each)?\s*([\w.]*)\s*(?:\|\s*(\w+)\s*)?\}\}/g;

type Node =
  | { type: 'text'; text: string }
  | { type: 'value'; path: string; filter?: string }
  | { type: 'if' | 'each'; path: string; children: Node[] };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function parse(template: string): Node[] {
  const root: Node[] = [];
  const stack: { tag: string; children: Node[] }[] = [{ tag: '', children: root }];
  let last = 0;
  for (const match of template.matchAll(TOKEN)) {
    const [whole, tag, path, filter] = match;
    const top = stack[stack.length - 1];
    if (match.index > last) top.children.push({ type: 'text', text: template.slice(last, match.index) });
    last = match.index + whole.length;
    if (tag === '#if' || tag === '#each') {
      const node = { type: tag.slice(1) as 'if' | 'each', path, children: [] as Node[] };
      top.children.push(node);
      stack.push({ tag: tag.slice(1), children: node.children });
    } else if (tag) {
      if (top.tag !== tag.slice(1)) throw new Error(`양식 오류: ${whole}의 짝이 맞지 않습니다.`);
      stack.pop();
    } else {
      top.children.push({ type: 'value', path, filter });
    }
  }
  if (stack.length > 1) throw new Error(`양식 오류: {{#${stack[stack.length - 1].tag}}}가 닫히지 않았습니다.`);
  root.push({ type: 'text', text: template.slice(last) });
  return root;
}

const number = (v: unknown) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? '' : Number(v).toLocaleString('ko-KR'));
const koreanDate = (v: unknown) => String(v).replace(/^(\d{4})-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일');
/** 주식회사 가상 → (주)가상, 가상 주식회사 → 가상(주) */
export const corpName = (name: string) => name.trim().replace(/^주식회사\s*/, '(주)').replace(/\s*주식회사$/, '(주)');
const FILTERS: Record<string, (value: unknown) => string> = {
  date: koreanDate,
  after10days: (v) => (isDate(String(v)) ? koreanDate(addDays(String(v), 10)) : ''),
  dots: (v) => String(v).replaceAll('-', '.'),
  number,
  corp: (v) => corpName(String(v)),
  won: (v) => (number(v) ? `${number(v)}원` : ''),
};

/** rows 항목의 합계와 지분율처럼 입력값에서 계산되는 값을 더한다. */
function withComputed(fields: DocField[], input: DocInput): Record<string, unknown> {
  const result: Record<string, unknown> = { ...input };
  for (const field of fields) {
    if (field.type !== 'rows') continue;
    const rows = (Array.isArray(input[field.key]) ? input[field.key] : []) as RowValue[];
    const total = field.sum ? rows.reduce((acc, row) => acc + (Number(row[field.sum!]) || 0), 0) : 0;
    result[`${field.key}_sum`] = total;
    result[field.key] = rows.map((row, i) => ({
      ...row, index: i + 1,
      percent: field.sum && total ? `${((Number(row[field.sum]) / total) * 100).toFixed(2).replace(/\.?0+$/, '')}%` : '',
    }));
  }
  return result;
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

export type Missing = { source: 'company' | 'input'; key: string; label: string };

/** 발행을 막는 빈 항목. DB의 issue_document도 같은 기준으로 다시 확인한다. */
export function findMissing(fields: DocField[], requiredCompany: string[], ctx: Pick<DocContext, 'company' | 'input'>): Missing[] {
  return [
    ...requiredCompany.filter((key) => isEmpty(ctx.company[key])).map((key) => ({
      source: 'company' as const, key, label: COMPANY_FIELDS.find((f) => f.key === key)?.label ?? key,
    })),
    ...fields.filter((f) => f.required && isEmpty(ctx.input[f.key])).map((f) => ({ source: 'input' as const, key: f.key, label: f.label })),
  ];
}

export function renderBody(template: string, fields: DocField[], requiredCompany: string[], ctx: DocContext): string {
  const missing = new Set(findMissing(fields, requiredCompany, ctx).map((m) => `${m.source}.${m.key}`));
  const scope: Record<string, Record<string, unknown>> = {
    company: ctx.company, site: ctx.site, input: withComputed(fields, ctx.input), doc: { no: ctx.doc_no ?? '(발행 시 부여)', issued_on: ctx.issued_on },
  };
  const builtins: Record<string, string> = {
    logo: ctx.logoUrl ? `<img class="logo" alt="로고" src="${escapeHtml(ctx.logoUrl)}">` : '',
    seal: `<span class="seal">(인)${ctx.sealUrl ? `<img alt="직인" src="${escapeHtml(ctx.sealUrl)}">` : ''}</span>`,
  };
  const lookup = (path: string, row?: Record<string, unknown>) => {
    const [head, key] = path.split('.');
    return head === 'row' ? row?.[key] : scope[head]?.[key];
  };
  const run = (nodes: Node[], row?: Record<string, unknown>): string => nodes.map((node) => {
    if (node.type === 'text') return node.text;
    if (node.type !== 'value') {
      const value = lookup(node.path, row);
      if (isEmpty(value)) return '';
      return node.type === 'if' ? run(node.children, row) : (value as Record<string, unknown>[]).map((r) => run(node.children, r)).join('');
    }
    if (node.path in builtins) return builtins[node.path];
    if (missing.has(node.path)) return '<mark>[확인 필요]</mark>';
    const value = lookup(node.path, row);
    return isEmpty(value) ? '' : escapeHtml(node.filter ? FILTERS[node.filter](value) : String(value));
  }).join('');
  return run(parse(template));
}

/** 양식이 모르는 자리표시자나 필터를 쓰는지 검사한다. */
export function checkTemplate(template: string, fields: DocField[]): string[] {
  const known = new Set([
    'logo', 'seal', 'doc.no', 'doc.issued_on',
    ...COMPANY_FIELDS.map((f) => `company.${f.key}`),
    ...['name', 'address', 'address_detail', 'phone'].map((k) => `site.${k}`),
    ...fields.flatMap((f) => [`input.${f.key}`, ...(f.type === 'rows' ? [`input.${f.key}_sum`] : [])]),
  ]);
  const errors: string[] = [];
  const walk = (nodes: Node[], rowKeys: Set<string>) => nodes.forEach((node) => {
    if (node.type === 'text') return;
    if (!known.has(node.path) && !rowKeys.has(node.path)) errors.push(`모르는 자리표시자: ${node.path}`);
    if (node.type === 'value') {
      if (node.filter && !(node.filter in FILTERS)) errors.push(`모르는 필터: ${node.filter}`);
      return;
    }
    const field = fields.find((f) => `input.${f.key}` === node.path);
    walk(node.children, node.type === 'each' ? new Set(['row.index', 'row.percent', ...(field?.columns ?? []).map((c) => `row.${c.key}`)]) : rowKeys);
  });
  walk(parse(template), new Set());
  return errors;
}
