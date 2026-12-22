import { describe, expect, it } from "vitest";
import { collectPaths, renderTemplate, TemplateError } from "./render";
import { sanitizeTemplateHtml, validateTemplatePaths } from "./context";
import { buildDocumentHtml } from "./document";
import { normalizeInput, titleFrom, type Field } from "./fields";

const ctx = {
  company: { legal_name: "주식회사 디엠공업사", ceo_name: "", capital: 50000000 },
  site: { name: "서초정비사업소", address: "서울특별시 서초구 양재동" },
  input: { body: "첫 줄\n<b>둘째</b>", kind: "내용증명", items: [{ n: "A" }, { n: "B" }] },
  doc: { issued_on: "2026-12-16" },
};

describe("renderTemplate", () => {
  it("값을 치환하고 HTML 을 이스케이프한다", () => {
    expect(renderTemplate("{{company.legal_name}} {{input.body | nl2br}}", ctx)).toBe(
      "주식회사 디엠공업사 첫 줄<br>&lt;b&gt;둘째&lt;/b&gt;",
    );
  });

  it("필터: date, won", () => {
    expect(renderTemplate("{{doc.issued_on | date}} / {{company.capital | won}}", ctx)).toBe(
      "2026년 12월 16일 / 50,000,000원",
    );
  });

  it("빈 값은 미리보기에서만 [확인 필요]", () => {
    expect(renderTemplate("대표 {{company.ceo_name}}", ctx)).toBe("대표 ");
    expect(renderTemplate("대표 {{company.ceo_name}}", ctx, { markMissing: true })).toContain("[확인 필요]");
  });

  it("#if / else / 비교 / unless / each", () => {
    const t =
      '{{#if input.kind == "내용증명"}}증명{{else}}공문{{/if}}|{{#unless company.ceo_name}}없음{{/unless}}|{{#each input.items}}{{@index}}{{this.n}}{{/each}}';
    expect(renderTemplate(t, ctx)).toBe("증명|없음|1A2B");
  });

  it("깨진 블록과 모르는 필터는 오류", () => {
    expect(() => renderTemplate("{{#if a}}x", ctx)).toThrow(TemplateError);
    expect(() => renderTemplate("{{a | exec}}", ctx)).toThrow(TemplateError);
    expect(() => renderTemplate("{{constructor.constructor('x')()}}", ctx)).toThrow(TemplateError);
  });

  it("자리표시자 수집과 검증", () => {
    const body = "{{company.legal_name}} {{input.subject}} {{company.nope}}";
    expect(collectPaths(body)).toEqual(["company.legal_name", "input.subject", "company.nope"]);
    expect(validateTemplatePaths(body, ["subject"])).toEqual(["알 수 없는 자리표시자: {{company.nope}}"]);
  });
});

describe("sanitizeTemplateHtml", () => {
  it("스크립트와 이벤트 속성을 제거한다", () => {
    const out = sanitizeTemplateHtml('<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:x">b</a>');
    expect(out).toBe('<p>a</p><a href="">b</a>');
  });
});

describe("buildDocumentHtml", () => {
  it("미리보기에서 문서번호 자리에 안내를 넣는다", () => {
    const html = buildDocumentHtml({ body: "{{doc.no}}", css: "", ctx, fontBase: "", preview: true, stamp: "draft" });
    expect(html).toContain("(발행 시 부여)");
    expect(html).toContain("미리보기 · 발행 전");
  });
});

describe("normalizeInput", () => {
  const fields: Field[] = [
    { key: "kind", label: "구분", type: "select", options: ["일반 공문", "내용증명"], required: true },
    { key: "addr", label: "주소", type: "text", required: true, showIf: { key: "kind", equals: "내용증명" } },
    { key: "amount", label: "금액", type: "money" },
    { key: "subject", label: "제목", type: "text", required: true, titleSource: true },
  ];

  it("숨은 필수 항목은 요구하지 않는다", () => {
    const { input, missing } = normalizeInput(fields, { kind: "일반 공문", subject: "협조 요청", amount: "1,000원" });
    expect(missing).toEqual([]);
    expect(input).toEqual({ kind: "일반 공문", subject: "협조 요청", amount: 1000 });
    expect(titleFrom(fields, input, "공문")).toBe("협조 요청");
  });

  it("빠진 필수 항목을 알려준다", () => {
    const { missing } = normalizeInput(fields, { kind: "내용증명", subject: " " });
    expect(missing.map((f) => f.key)).toEqual(["addr", "subject"]);
  });
});
