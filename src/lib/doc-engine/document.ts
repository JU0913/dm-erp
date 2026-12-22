import { renderTemplate, type RenderContext } from "./render";

/** A4 공통 스타일. 미리보기·인쇄·PDF 가 모두 이 문서를 쓴다. */
export function baseCss(fontBase: string, brandColor: string) {
  return `
@font-face { font-family: "Pretendard"; font-weight: 400; src: url("${fontBase}/fonts/Pretendard-Regular.woff2") format("woff2"); }
@font-face { font-family: "Pretendard"; font-weight: 500; src: url("${fontBase}/fonts/Pretendard-Medium.woff2") format("woff2"); }
@font-face { font-family: "Pretendard"; font-weight: 700; src: url("${fontBase}/fonts/Pretendard-Bold.woff2") format("woff2"); }
@page { size: A4; margin: 0; }
:root { --brand: ${brandColor}; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #e7e5e4; }
body { font-family: "Pretendard", "Noto Sans KR", sans-serif; color: #111; font-size: 10.5pt; line-height: 1.55;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; word-break: keep-all; }
.page { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; padding: 22mm 20mm 20mm; position: relative; display: flex; flex-direction: column; }
.page > * { flex: 1; }
.dm-missing { color: #dc2626; background: #fef2f2; border-radius: 2px; padding: 0 2px; font-weight: 700; }
.dm-watermark { position: absolute; top: 10mm; right: 12mm; font-size: 9pt; color: #dc2626; border: 1px solid #dc2626; padding: 1mm 3mm; border-radius: 2mm; }
.dm-void { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none;
  font-size: 60pt; font-weight: 700; color: rgba(220,38,38,0.18); transform: rotate(-24deg); }
@media print { html, body { background: #fff; } .page { margin: 0; } }
`;
}

export interface BuildDocumentOptions {
  body: string;
  css: string;
  ctx: RenderContext;
  /** 폰트 URL 앞부분 (예: http://127.0.0.1:3000). PDF 는 내부 주소를 쓴다. */
  fontBase: string;
  preview?: boolean;
  /** 초안, 폐기 등 표시 */
  stamp?: "draft" | "void" | "superseded" | null;
}

export function buildDocumentHtml(opts: BuildDocumentOptions): string {
  const brand = (opts.ctx.brand as { primary_color?: string } | undefined)?.primary_color || "#F97316";
  const inner = renderTemplate(opts.body, opts.ctx, {
    markMissing: opts.preview,
    emptyText: opts.preview ? { "doc.no": "(발행 시 부여)" } : undefined,
  });
  const stamp =
    opts.stamp === "draft"
      ? `<div class="dm-watermark">미리보기 · 발행 전</div>`
      : opts.stamp === "void"
        ? `<div class="dm-void">폐 기</div>`
        : opts.stamp === "superseded"
          ? `<div class="dm-watermark">개정됨 · 최신본 아님</div>`
          : "";
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${baseCss(opts.fontBase, safeColor(brand))}</style>
<style>${opts.css.replace(/<\/style/gi, "")}</style>
</head><body><div class="page">${stamp}${inner}</div></body></html>`;
}

function safeColor(c: string) {
  return /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : "#F97316";
}
