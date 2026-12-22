/**
 * 양식 렌더러 (순수 함수, 서버·브라우저 공용)
 *
 * 문법
 *   {{path}}                     값 출력 (항상 HTML 이스케이프)
 *   {{path | date}}              필터: date, date_dot, won, number, nl2br
 *   {{#if path}}…{{else}}…{{/if}}
 *   {{#if path == "값"}}…{{/if}}  문자열 비교 (!= 도 가능)
 *   {{#unless path}}…{{/unless}}
 *   {{#each path}}…{{this.x}}…{{@index}}…{{/each}}
 *
 * 임의 코드 실행은 없다. 알 수 없는 필터나 깨진 블록은 TemplateError.
 */

export type RenderContext = Record<string, unknown>;

export interface RenderOptions {
  /** 값이 비어 있으면 [확인 필요] 표시 (미리보기용). 발행본은 false. */
  markMissing?: boolean;
  /** 비어 있는 값 대신 보여 줄 문자열. 지정하면 markMissing 보다 우선. */
  emptyText?: Record<string, string>;
}

export class TemplateError extends Error {}

type Node =
  | { kind: "text"; value: string }
  | { kind: "var"; path: string; filters: string[] }
  | { kind: "if"; cond: Condition; negate: boolean; then: Node[]; else: Node[] }
  | { kind: "each"; path: string; body: Node[] };

interface Condition {
  path: string;
  op?: "==" | "!=";
  literal?: string;
}

const TAG = /\{\{\s*([^}]*?)\s*\}\}/g;
const PATH_RE = /^[@A-Za-z_][\w.]*$/;
const FILTERS = new Set(["date", "date_dot", "won", "number", "nl2br"]);

export function parseTemplate(source: string): Node[] {
  const root: Node[] = [];
  const stack: { node: Node | null; target: Node[]; tag: string }[] = [{ node: null, target: root, tag: "root" }];
  let last = 0;
  for (const m of source.matchAll(TAG)) {
    const idx = m.index ?? 0;
    const top = stack[stack.length - 1];
    if (idx > last) top.target.push({ kind: "text", value: source.slice(last, idx) });
    last = idx + m[0].length;
    const inner = m[1];

    if (inner.startsWith("#if ") || inner.startsWith("#unless ")) {
      const negate = inner.startsWith("#unless ");
      const cond = parseCondition(inner.slice(negate ? 8 : 4).trim());
      const node: Node = { kind: "if", cond, negate, then: [], else: [] };
      top.target.push(node);
      stack.push({ node, target: node.then, tag: negate ? "unless" : "if" });
    } else if (inner.startsWith("#each ")) {
      const path = inner.slice(6).trim();
      assertPath(path);
      const node: Node = { kind: "each", path, body: [] };
      top.target.push(node);
      stack.push({ node, target: node.body, tag: "each" });
    } else if (inner === "else") {
      if (top.node?.kind !== "if") throw new TemplateError("{{else}} 가 #if 밖에 있습니다.");
      top.target = top.node.else;
    } else if (inner.startsWith("/")) {
      const name = inner.slice(1).trim();
      if (top.tag !== name) throw new TemplateError(`{{/${name}}} 의 짝이 맞지 않습니다.`);
      stack.pop();
    } else {
      const [pathPart, ...filterParts] = inner.split("|").map((s) => s.trim());
      assertPath(pathPart);
      for (const f of filterParts) {
        if (!FILTERS.has(f)) throw new TemplateError(`알 수 없는 필터: ${f}`);
      }
      top.target.push({ kind: "var", path: pathPart, filters: filterParts });
    }
  }
  if (stack.length !== 1) throw new TemplateError(`{{/${stack[stack.length - 1].tag}}} 가 없습니다.`);
  if (last < source.length) root.push({ kind: "text", value: source.slice(last) });
  return root;
}

function parseCondition(expr: string): Condition {
  const m = expr.match(/^([@\w.]+)\s*(==|!=)\s*"([^"]*)"$/);
  if (m) {
    assertPath(m[1]);
    return { path: m[1], op: m[2] as "==" | "!=", literal: m[3] };
  }
  assertPath(expr);
  return { path: expr };
}

function assertPath(path: string) {
  if (!PATH_RE.test(path)) throw new TemplateError(`잘못된 자리표시자: ${path}`);
}

export function getPath(ctx: unknown, path: string): unknown {
  let cur: unknown = ctx;
  for (const key of path.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export function isEmpty(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v as object).length === 0;
  return false;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const KO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

export function formatDate(v: unknown, style: "ko" | "dot" = "ko"): string {
  const m = String(v).match(KO_DATE);
  if (!m) return String(v);
  const [, y, mo, d] = m;
  return style === "ko" ? `${y}년 ${Number(mo)}월 ${Number(d)}일` : `${y}. ${Number(mo)}. ${Number(d)}.`;
}

function applyFilters(value: unknown, filters: string[]): { html: string } {
  let text: string;
  let html: string | null = null;
  const num = Number(value);
  text = String(value);
  for (const f of filters) {
    switch (f) {
      case "date":
        text = formatDate(value, "ko");
        break;
      case "date_dot":
        text = formatDate(value, "dot");
        break;
      case "number":
        text = Number.isFinite(num) ? num.toLocaleString("ko-KR") : text;
        break;
      case "won":
        text = Number.isFinite(num) ? `${num.toLocaleString("ko-KR")}원` : text;
        break;
      case "nl2br":
        html = escapeHtml(text).replace(/\r?\n/g, "<br>");
        break;
    }
  }
  return { html: html ?? escapeHtml(text) };
}

function evalCondition(cond: Condition, ctx: unknown): boolean {
  const v = getPath(ctx, cond.path);
  if (!cond.op) return !isEmpty(v);
  const s = v == null ? "" : String(v);
  return cond.op === "==" ? s === cond.literal : s !== cond.literal;
}

function renderNodes(nodes: Node[], ctx: unknown, opts: RenderOptions, scope: Record<string, unknown>): string {
  let out = "";
  for (const node of nodes) {
    switch (node.kind) {
      case "text":
        out += node.value;
        break;
      case "var": {
        const v = node.path.startsWith("@") || node.path.startsWith("this")
          ? getPath(scope, node.path)
          : getPath(ctx, node.path);
        if (isEmpty(v) || typeof v === "object") {
          const placeholder = opts.emptyText?.[node.path];
          if (placeholder !== undefined) out += escapeHtml(placeholder);
          else if (opts.markMissing) out += `<span class="dm-missing" data-path="${escapeHtml(node.path)}">[확인 필요]</span>`;
          break;
        }
        out += applyFilters(v, node.filters).html;
        break;
      }
      case "if": {
        const target = node.cond.path.startsWith("this") || node.cond.path.startsWith("@") ? scope : ctx;
        const ok = evalCondition(node.cond, target) !== node.negate;
        out += renderNodes(ok ? node.then : node.else, ctx, opts, scope);
        break;
      }
      case "each": {
        const list = getPath(ctx, node.path);
        if (Array.isArray(list)) {
          list.forEach((item, i) => {
            out += renderNodes(node.body, ctx, opts, { this: item, "@index": i + 1 });
          });
        }
        break;
      }
    }
  }
  return out;
}

export function renderTemplate(source: string, ctx: RenderContext, opts: RenderOptions = {}): string {
  return renderNodes(parseTemplate(source), ctx, opts, {});
}

/** 템플릿이 쓰는 자리표시자 경로 목록 (검증용) */
export function collectPaths(source: string): string[] {
  const paths = new Set<string>();
  const walk = (nodes: Node[]) => {
    for (const n of nodes) {
      if (n.kind === "var") paths.add(n.path);
      else if (n.kind === "if") {
        paths.add(n.cond.path);
        walk(n.then);
        walk(n.else);
      } else if (n.kind === "each") {
        paths.add(n.path);
        walk(n.body);
      }
    }
  };
  walk(parseTemplate(source));
  return [...paths].filter((p) => !p.startsWith("this") && !p.startsWith("@"));
}
