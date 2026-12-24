import { escapeHtml } from './render';

const CSS = `
@page { size: A4; margin: 18mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111; background: #fff; font: 11pt/1.65 Pretendard, "Malgun Gothic", sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
@media screen { html { overflow: hidden; } body { position: relative; width: 210mm; min-height: 297mm; padding: 18mm; } }
h1 { margin: 4mm 0 9mm; text-align: center; font-size: 22pt; font-weight: 700; }
h2 { margin: 5mm 0 2mm; font-size: 12pt; }
p { margin: 0; }
mark { padding: 0 1mm; background: #fee2e2; color: #b91c1c; font-weight: 600; }
table { width: 100%; border-collapse: collapse; }
tr { break-inside: avoid; }
thead { display: table-header-group; }
tfoot { display: table-row-group; }
.info th, .info td, .cert th, .cert td, .list th, .list td, .stamps th, .stamps td { border: 0.3mm solid #333; padding: 2.2mm 3mm; text-align: left; }
.info th, .list th, .stamps th { background: #f5f5f4; font-weight: 600; }
.info th { width: 21%; white-space: nowrap; }
.list { margin-top: 6mm; font-size: 9pt; }
.list th { text-align: center; white-space: nowrap; }
.list th, .list td { padding: 1.8mm 1.5mm; }
.c { text-align: center !important; } .r { text-align: right !important; white-space: nowrap; }
.frame { border: 0.4mm solid #111; }
.framed { margin: 0; padding: 16mm 0 15mm; font-size: 21pt; }
.cert { border-top: 0.3mm solid #111; border-bottom: 0.3mm solid #111; }
.cert th, .cert td { height: 14mm; border-color: #111; text-align: center; font-weight: 400; }
.cert tr > :first-child { border-left: 0; } .cert tr > :last-child { border-right: 0; }
.cert tr:first-child > * { border-top: 0; } .cert tr:last-child > * { border-bottom: 0; }
.cert tr:nth-child(4) > :first-child, .cert tr:nth-child(5) > :first-child, .cert tr:nth-child(6) > :first-child, .cert tr:nth-child(7) > :first-child { border-left: 0.3mm solid #111; }
.frame .sentence { margin: 13mm 0 0; }
.frame .sign { padding-bottom: 12mm; }
.sentence { margin: 8mm 0; text-align: center; font-size: 12pt; } .sentence.left { text-align: left; }
.sign { margin-top: 10mm; text-align: center; break-inside: avoid; }
.sign .date { margin-bottom: 7mm; font-size: 12pt; }
.sign .ceo { font-size: 13pt; }
.sign .company { margin: 5mm 0; font-size: 17pt; font-weight: 700; }
.seal { position: relative; display: inline-block; font-size: 11pt; color: #444; }
.seal img { position: absolute; left: 50%; top: 50%; width: 22mm; height: 22mm; object-fit: contain; transform: translate(-50%, -50%); }
.docno { margin-top: 4mm; text-align: right; font-size: 9pt; color: #555; }
.to { margin-top: 7mm; font-size: 14pt; font-weight: 700; }
.sub { margin-top: 6mm; text-align: center; font-size: 9pt; color: #555; }
.letterhead { display: flex; align-items: center; gap: 6mm; padding-bottom: 5mm; border-bottom: 0.6mm solid var(--brand); font-size: 9pt; line-height: 1.5; }
.letterhead strong { font-size: 16pt; } .letterhead .logo { max-width: 45mm; max-height: 18mm; object-fit: contain; }
.meta { margin: 6mm 0; border-bottom: 0.3mm solid #333; } .meta th { width: 24mm; padding: 1mm 0; text-align: left; font-weight: 600; vertical-align: top; } .meta td { padding: 1mm 0; } .meta tr:last-child > * { padding-bottom: 4mm; }
.text { margin: 6mm 0; white-space: pre-wrap; } .text.small { margin: 1mm 0 0; } .text.box { margin: 0 0 4mm; padding: 4mm; min-height: 28mm; border: 0.3mm solid #333; }
.attach { margin-top: 8mm; }
.stamps th { width: 50%; text-align: center; } .stamps td { height: 45mm; }
.notice { font-size: 10pt; line-height: 1.5; } .notice h1 { margin: 0 0 1mm; font-size: 17pt; } .notice .law { margin-bottom: 4mm; text-align: center; font-size: 9pt; color: #555; }
.notice h2 { margin: 3.5mm 0 1mm; font-size: 11pt; } .notice .info th, .notice .info td { padding: 1.4mm 2.5mm; } .notice .info + .info { margin-top: 2mm; }
.notice .days th, .notice .days td { width: auto; text-align: center; } .notice .sign { margin-top: 5mm; } .notice .sign p { margin-bottom: 1.5mm; }
.gap { margin-top: 5mm !important; } .tall td { height: 9.5mm; } .left { text-align: left !important; } .pre { white-space: pre-wrap; }
.agree { font-size: 11pt; line-height: 1.75; } .agree h1 { margin-bottom: 4mm; font-size: 20pt; } .items { padding-left: 6mm; } .signs { width: 130mm; margin: 6mm auto 0; } .signs th, .signs td { height: 13mm; text-align: left; font-weight: 400; }
.agree .days { line-height: 1.4; } .agree .tall td { height: 8.4mm; } .agree .plan { table-layout: fixed; font-size: 8.5pt; line-height: 1.45; } .plan th:nth-child(1) { width: 13mm !important; } .plan th:nth-child(2) { width: 34mm !important; } .plan th:nth-child(4) { width: 17mm !important; } .notice .plan th, .notice .plan td { padding: 1.4mm 1.5mm; } .confirm { margin-top: 4mm; font-size: 9pt; line-height: 1.35; } .notice .confirm th, .notice .confirm td { padding: 1mm; } .confirm th { white-space: normal; } .confirm th:nth-child(3) { width: 29mm; } .confirm th:last-child { width: 24mm; } .confirm th:nth-last-child(2) { width: 19mm; } .confirm td:nth-last-child(2) { white-space: nowrap; font-size: 8pt; }
.approve { width: 88mm !important; margin: 0 0 0 auto; } .approve td { height: 14mm; } .notice .yearplan th, .notice .yearplan td { padding: 1.1mm 2mm; } .yearplan { table-layout: fixed; font-size: 9pt; line-height: 1.35; } .yearplan th:nth-child(1) { width: 13mm !important; } .yearplan th:nth-child(2) { width: 58mm !important; } .yearplan th:nth-child(4) { width: 31mm !important; } .yearplan th:nth-child(5) { width: 22mm !important; } .yearplan tr { break-inside: avoid; }
.receipt { break-inside: avoid; } .cut { margin: 7mm 0 0; border-top: 0.3mm dashed #555; text-align: center; font-size: 8pt; color: #555; } .blanks { margin-top: 5mm; }
.next { break-before: page; } @media screen { .next { margin-top: 18mm; padding-top: 18mm; border-top: 0.3mm solid #ccc; } }
.photos { display: grid; grid-template-columns: 1fr; gap: 5mm; margin-top: 5mm; } .photo { break-inside: avoid; } .photo div { display: grid; place-items: center; height: 88mm; border: 0.3mm solid #333; color: #888; } .photo img { max-width: 100%; max-height: 87mm; object-fit: contain; } .photo p { padding: 1.2mm 2mm; border: 0.3mm solid #333; border-top: 0; font-size: 9pt; min-height: 6.5mm; }
.wide .photos { grid-template-columns: 1fr 1fr; } .wide .photo div { height: 100mm; } .wide .photo img { max-height: 99mm; }
.poster { font-size: 12.5pt; line-height: 1.6; } .poster h1 { margin: 0 0 2mm; font-size: 25pt; color: #7c3413; } .poster .lead { margin-bottom: 5mm; text-align: center; font-size: 12pt; color: #444; } .poster h2 { margin: 5.5mm 0 2mm; padding: 1.6mm 4mm; background: #f8e4d6; font-size: 14.5pt; } .poster ul { margin: 0; padding-left: 6mm; } .poster li { margin: 1.1mm 0; } .poster table th, .poster table td { border: 0.3mm solid #a3978a; padding: 2mm 3mm; text-align: left; font-size: 11.5pt; line-height: 1.5; } .poster table th { background: #faf8f5; } .poster .foot { margin-top: 6mm; padding-top: 2mm; border-top: 0.3mm solid #a3978a; display: flex; justify-content: space-between; font-size: 10pt; color: #555; }
[contenteditable] { outline: 0; } @media screen { [contenteditable]:focus { box-shadow: inset 0 0 0 0.6mm #dfa17c; } }
body[data-stamp]::after { content: attr(data-stamp); position: absolute; top: 110mm; left: 0; right: 0; text-align: center; font-size: 80pt; font-weight: 800; color: rgb(185 28 28 / 0.28); transform: rotate(-20deg); }
footer { margin-top: 14mm; padding-top: 3mm; border-top: 0.2mm solid #999; font-size: 9pt; color: #555; }
`;

/** 완성된 A4 HTML 문서. 스크립트는 CSP로 막는다. */
export function buildPage(title: string, body: string, options: { fontUrl?: string; color?: string; stamp?: string; /** 가로로 인쇄한다. */ landscape?: boolean } = {}): string {
  const { fontUrl = '/fonts/PretendardVariable.woff2', color = '#f97316', stamp, landscape } = options;
  const brand = /^#[0-9a-f]{6}$/i.test(color) ? color : '#f97316';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: http: https:; font-src 'self' data:">
<title>${escapeHtml(title)}</title><style>
@font-face { font-family: Pretendard; src: url("${fontUrl}") format("woff2"); font-weight: 45 920; }
:root { --brand: ${brand}; }${CSS}${landscape ? '@page { size: A4 landscape; } @media screen { body { width: 297mm; min-height: 210mm; } }' : ''}</style></head><body${landscape ? ' class="wide"' : ''}${stamp ? ` data-stamp="${escapeHtml(stamp)}"` : ''}>${body}</body></html>`;
}
