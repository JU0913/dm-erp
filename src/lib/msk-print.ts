// 근골격계 유해요인조사 보고서와 증상조사표. 사용자가 보낸 2026년 양식(18쪽)의 칸과 크기를 그대로 옮겼다.
// 값은 모두 이스케이프한다. data-fit이 붙은 칸은 글이 넘치면 화면에서 통째로 줄인다(components/print/print-frame.tsx).
import { BURDENS, CHANGES, COMPLIANCE, FREQS, LOADS, PART_KEYS, PARTS, type Part } from '@/config/msk';
import { escapeHtml as e } from '@/lib/doc-engine/render';
import {
  assessed, BURDEN_FEEL, burdenText, DURATIONS, EDU_TYPES, LEVELS, OFTEN, PAINS, priorities, rebaLevel, rebaScore, total, yearsText,
  type Content, type Handout, type Job, type Level, type Photo, type Stat, type Target, type Unit,
} from '@/lib/msk';
import { FIGURE_SVG, photoSvg, svgOf, svgUrl } from '@/lib/msk-figures';

export type ReportInput = {
  content: Content; stats: Stat[] | null; company: string; site: string; address: string; staff: number;
  /** 보내주신 양식에서 떼어 저장해 둔 그림. 없으면 직접 그린 것으로 대신한다. */ reba?: string; tasks?: string;
};
const PX = 0.25395; // 양식을 827×1169로 그렸을 때의 1픽셀(mm)
const mm = (px: number) => `${Math.round(px * PX * 100) / 100}mm`;
const nl = (text: string) => e(text).replaceAll('\n', '<br>');
const sp = (n: number) => '&nbsp;'.repeat(n);
const box = (on: boolean) => `<i class="box">${on ? '✓' : ''}</i>`;
const opt = (on: boolean, text: string) => `<span class="opt">${box(on)}${text}</span>`;
const fit = (html: string, px: number, cls = '') => `<div class="fit ${cls}" data-fit style="height:${mm(px)}"><div>${html}</div></div>`;
const img = (src: string, alt: string, cls = '') => `<img src="${e(src)}" alt="${e(alt)}" class="${cls}">`;
const cols = (...px: number[]) => `<colgroup>${px.map((w) => `<col style="width:${mm(w)}">`).join('')}</colgroup>`;
const korDay = (day: string, year: number) => { const [y, m, d] = day.split('-').map(Number); return day ? `${y}년 ${m}월 ${d}일` : `${year}년${sp(8)}월${sp(8)}일`; };
const photoCell = (photo: Photo | undefined, px: number) => `<div class="pic" style="height:${mm(px)}">${photo ? photoSvg(photo) : '<span>사진 또는 그림 첨부</span>'}</div>`;

export const MSK_CSS = `
@page { size: A4 portrait; margin: 0; } @page wide { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; } body { width: max-content; color: #26282b; font: 9.7pt/1.42 Pretendard, "Malgun Gothic", sans-serif; word-break: keep-all; overflow-wrap: anywhere; }
@media screen { html { overflow: hidden; } body { background: #e7e1d9; } .sheet { margin: 0 auto 6mm; } }
.sheet { position: relative; width: 210mm; height: 297mm; padding: 40.9mm 11.7mm 0; overflow: hidden; background: #fff; break-after: page; } .sheet:last-child { break-after: auto; }
.sheet.wide { page: wide; width: 297mm; height: 210mm; }
@media print { body { width: auto; } .sheet, .sheet.wide { width: 100%; } }
.top { position: absolute; inset: 9.4mm 11.7mm auto; height: 9.2mm; border-bottom: 0.3mm solid #a9adb0; } .top b { display: block; height: 8.4mm; padding: 1mm 0 0 2.3mm; border-left: 2mm solid #b5501f; font-size: 10pt; } .top span { position: absolute; right: 0; top: 0.8mm; font-size: 8.6pt; color: #666a6d; }
.foot { position: absolute; inset: auto 11.7mm 3.6mm; display: flex; justify-content: space-between; padding-top: 2.6mm; border-top: 0.3mm solid #a9adb0; font-size: 7.9pt; color: #666a6d; }
h1 { position: absolute; left: 11.7mm; top: 23.4mm; margin: 0; font-size: 21pt; line-height: 1.2; letter-spacing: -0.01em; } .sub { position: absolute; left: 11.7mm; top: 33.3mm; font-size: 9pt; color: #666a6d; }
h2 { height: 5.3mm; margin: 0 0 2.8mm; padding-left: 2.1mm; border-left: 1.3mm solid #b5501f; font-size: 12.6pt; line-height: 5.3mm; } * + h2 { margin-top: 7.4mm; } h1 + h2, .sub + h2 { margin-top: 0; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; } td, th { padding: 0 1.6mm; border: 0.35mm solid #a9adb0; text-align: center; vertical-align: middle; } th { background: #eeeff2; font-weight: 700; } td.l { text-align: left; } td.t { vertical-align: top; } td.p0 { padding: 0; }
p { margin: 0; } ul { margin: 0; padding: 0; list-style: none; } li { position: relative; padding-left: 4.2mm; } li::before { content: "•"; position: absolute; left: 0.3mm; color: #666a6d; }
.fit { overflow: hidden; } .fit.mid { display: grid; align-content: center; } .fit.pre { text-align: left; }
.box { display: inline-grid; place-items: center; width: 3.1mm; height: 3.1mm; margin-right: 1.1mm; border: 0.25mm solid #55595c; font: 700 9pt/1 sans-serif; vertical-align: -0.35mm; } .opt { display: inline-block; margin-right: 2.6mm; white-space: nowrap; }
.pic { display: grid; place-items: center; overflow: hidden; background: #f6f7f9; color: #9a9fa3; font-size: 8.6pt; } .pic svg, .pic img { width: 100%; height: 100%; object-fit: contain; min-height: 0; } .pic.white { background: #fff; }
.gap { margin-top: 3.8mm; } .big { font-size: 12pt; } .small { font-size: 8pt; line-height: 1.3; } .at { position: absolute; transform: translate(-50%, -50%); font-weight: 800; font-size: 13pt; color: #111; } .note { font-size: 8.6pt; color: #666a6d; }
.cover > div:not(.top) { text-align: center; } .cover > p { text-align: center; } .cover .y { position: absolute; left: 0; right: 0; top: 53.5mm; font-size: 26pt; font-weight: 800; line-height: 1.2; color: #b5501f; } .cover .n { position: absolute; left: 0; right: 0; top: 69.5mm; font-size: 34.5pt; font-weight: 800; line-height: 15.5mm; letter-spacing: -0.01em; } .cover .s { position: absolute; left: 0; right: 0; top: 104.4mm; font-size: 14pt; color: #666a6d; } .cover hr { position: absolute; left: 34.5mm; right: 34.2mm; top: 120.4mm; margin: 0; border: 0; border-top: 0.5mm solid #b5501f; }
.law div { margin-bottom: 1.3mm; border: 0.35mm solid #a9adb0; background: #eeeff2; text-align: center; font-size: 11pt; font-weight: 700; line-height: 8mm; } .law strong { display: block; margin-left: 1.2mm; font-size: 10.4pt; } .law li { margin: 1.4mm 0; } .law section { margin-bottom: 3.2mm; }
.check td, .check th { border-color: #44484a; padding: 0 0.8mm; font-size: 8pt; line-height: 1.2; } .check th { background: #e9edeb; font-size: 9.6pt; } .check .off { background: #f5f7f6; } .check .mark { font-size: 13pt; font-weight: 800; } .pictures { position: absolute; } .unit { font-size: 7.6pt; line-height: 1.15; } .ruled { margin-top: 0.8mm; font-size: 9pt; line-height: 6.35mm; background: repeating-linear-gradient(#fff 0 6.1mm, #dcdfe0 6.1mm 6.35mm); }
.ask { margin-top: 3.3mm; font-size: 9.1pt; line-height: 1.5; } .ask p + p { margin-left: 3.9mm; } .part td, .part th { font-size: 8pt; line-height: 1.28; } .part td.l { font-size: 7.8pt; } .part .q { font-size: 8.8pt; } .part .box { width: 2.5mm; height: 2.5mm; margin-right: 0.7mm; font-size: 7pt; } .cross { background: linear-gradient(to bottom right, transparent calc(50% - 0.18mm), #a9adb0 calc(50% - 0.18mm), #a9adb0 calc(50% + 0.18mm), transparent calc(50% + 0.18mm)); }
.edu td, .edu th { font-size: 8.5pt; line-height: 1.3; } .edu .in { padding: 0.8mm 1.5mm; text-align: left; vertical-align: top; } .edu h3 { margin: 0.5mm 0 0.6mm; border-bottom: 0.25mm solid #a9adb0; font-size: 9pt; line-height: 1.35; } .edu .in p { font-size: 8pt; line-height: 1.36; }
.hand { padding-top: 36mm; } .hand .lead { margin-bottom: 4mm; padding: 2.6mm 4mm; background: #fbeee5; font-size: 12pt; font-weight: 600; text-align: center; } .hand section { margin-bottom: 4.2mm; break-inside: avoid; } .hand h2 { margin: 0 0 1.8mm; height: auto; font-size: 14pt; line-height: 1.35; } .hand li { margin: 0.9mm 0; font-size: 11.6pt; line-height: 1.5; } .hand .figs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; } .hand figure { margin: 0; border: 0.3mm solid #a9adb0; text-align: center; font-size: 9.6pt; font-weight: 600; } .hand figure img { display: block; width: 100%; height: 33mm; object-fit: contain; } .hand figcaption { padding: 1mm; background: #eeeff2; }`;

type Sheet = { body: string; wide?: boolean; cls?: string };
const head = (title: string, sub = '') => `<h1>${title}</h1>${sub && `<p class="sub">${sub}</p>`}`;
const bind = (sheets: Sheet[], foot: string) => sheets.map((s, i) => `<section class="sheet ${s.wide ? 'wide' : ''} ${s.cls ?? ''}"><div class="top"><b>DM&nbsp; /&nbsp; 안전보건관리</b><span>근골격계부담작업 유해요인조사</span></div>${s.body}<div class="foot"><span>${foot}</span><b>${String(i + 1).padStart(2, '0')}</b></div></section>`).join('');

function cover(v: ReportInput): Sheet {
  const c = v.content;
  const row = (name: string, value: string) => `<tr style="height:${mm(49)}"><th>${name}</th><td>${value}</td></tr>`;
  return { cls: 'cover', body: `<p class="y">${c.year}년</p><p class="n">근골격계부담작업<br>유해요인 조사보고서</p><p class="s">자체조사 · 사업장 보관용</p><hr>
<div style="position:absolute;left:11.7mm;right:11.7mm;top:${mm(527)}"><table>${cols(177, 558)}${row('사업장명', e(v.company))}${row('사업소명', e(v.site))}${row('소재지', e(v.address))}${row('업종', '자동차정비업')}
${row('조사구분', (['정기', '수시', '최초'] as const).map((k) => opt(c.kind === k, k)).join('&nbsp;'))}${row('조사일', korDay(c.on, c.year))}</table>
<table style="margin-top:${mm(37)}"><tr style="height:${mm(35)}"><th>담당</th><th>검토</th><th>승인</th></tr><tr style="height:${mm(84)}"><td></td><td></td><td></td></tr></table><p style="margin-top:${mm(33)};font-size:15.5pt;font-weight:700">${e(v.company)}</p></div>` };
}
const laws = ({ content: c }: ReportInput): Sheet => ({ body: head('관련 법규 및 관련 규칙', `근골격계부담작업 유해요인조사 · ${c.law.checked.replaceAll('-', '.')} 기준`)
  + fit(`<div class="law">${c.law.sections.map((s, i) => `<section><div>0${i + 1}&nbsp; ${e(s.title)}</div><strong>${e(s.law)}</strong><ul>${s.items.map((t) => `<li>${nl(t)}</li>`).join('')}</ul></section>`).join('')}</div>`, 950) });

function checklist(v: ReportInput, job: Job): Sheet {
  const c = v.content;
  const cell = (text: string) => text.split('|').map(e).join('<br>');
  const bar = (from: number, to: number) => `<td colspan="${to - from + 1}" class="off">-</td>`;
  const rows = [...job.units, ...Array<null>(Math.max(0, 4 - job.units.length)).fill(null)];
  const col = cols(48, 88, ...Array<number>(11).fill(85.3));
  return { wide: true, cls: 'check', body: `${head('근골격계부담작업 체크리스트', '[서식 2-1]&nbsp; 실제 단위작업별 해당 여부를 확인 · KOSHA GUIDE E-G-1-2025 부록 3 참조')}
<div style="margin-top:-1.4mm"><table>${cols(136, 240, 127, 227, 158, 187)}<tr style="height:${mm(30)}"><th>사업장명</th><td>${e(v.company)}</td><th>조사 일자</th><td>${c.on ? korDay(c.on, c.year) : ''}</td><th>조사자</th><td>${e(c.investigator)}</td></tr>
<tr style="height:${mm(30)}"><th>공정명</th><td>${e(job.process)}</td><th>공정 내용</th><td>${fit(e(job.desc), 28, 'mid')}</td><th>사업장 담당자</th><td>${e(c.manager)}</td></tr></table>
<table style="margin-top:${mm(17)}">${col}<tr style="height:${mm(70)}"><th colspan="2">구 &nbsp;분</th>${v.tasks ? '<td></td>'.repeat(11) : BURDENS.map((b) => `<td class="p0">${img(svgUrl(FIGURE_SVG[b.figure]), b.short)}</td>`).join('')}</tr>
<tr style="height:${mm(37)}"><th colspan="2">노출시간</th>${BURDENS.slice(0, 7).map((b) => `<td>${cell(b.hours)}</td>`).join('')}${bar(8, 9)}${BURDENS.slice(9).map((b) => `<td>${cell(b.hours)}</td>`).join('')}</tr>
<tr style="height:${mm(36)}"><th colspan="2">노출빈도</th>${bar(1, 7)}${BURDENS.slice(7).map((b) => `<td>${cell(b.count)}</td>`).join('')}</tr>
<tr style="height:${mm(35)}"><th colspan="2">신체부위</th>${BURDENS.map((b) => `<td>${cell(b.body)}</td>`).join('')}</tr>
<tr style="height:${mm(81)}"><th colspan="2">작업자세<br>및 내용</th>${BURDENS.map((b) => `<td${b.act.length > 4 ? ' style="font-size:7.3pt"' : ''}>${b.act.map(e).join('<br>')}</td>`).join('')}</tr>
<tr style="height:${mm(54)}"><th colspan="2">무 &nbsp;게</th>${bar(1, 5)}${BURDENS.slice(5, 10).map((b) => `<td${b.weight.length > 2 ? ' style="font-size:7.3pt"' : ''}>${b.weight.map(e).join('<br>')}</td>`).join('')}<td class="off">-</td></tr>
${rows.map((u, i) => `<tr style="height:${mm(27.5)}">${i ? '' : `<th rowspan="${rows.length}" style="font-size:8.2pt;line-height:1.9">단위<br>작업명</th>`}<td>${u ? fit(`${e(u.name)} (${u.people || sp(2)}명)`, 26, 'mid unit') : `<div style="text-align:right">(${sp(4)}명)</div>`}</td>${BURDENS.map((b) => `<td class="mark">${u?.burdens.includes(b.no) ? '✓' : ''}</td>`).join('')}</tr>`).join('')}
<tr style="height:${mm(114)}"><td colspan="13" class="l t" style="padding:1.2mm 2mm;font-size:9pt"><b>[특이사항]</b>${fit(nl(job.note), 76, 'pre ruled')}</td></tr></table></div>
${v.tasks ? img(v.tasks, '부담작업 그림', 'pictures').replace('<img', `<img style="left:46.6mm;top:59.6mm;width:238.4mm;height:17mm"`) : ''}` };
}

function survey(v: ReportInput, job: Job): Sheet {
  const c = v.content;
  const line = (on: boolean, name: string, text: string, open = '(언제부터') => `<p style="display:flex;height:${mm(38.5)};align-items:center"><span style="flex:none">${box(on)}${name}${open}</span><span style="flex:1;padding:0 2mm">${on ? e(text) : ''}</span>)</p>`;
  const rows = CHANGES.map(({ key, label }) => {
    const x = job.changes[key];
    const right = key === 'equip' ? `<p style="display:flex;width:${mm(252)}"><span style="flex:none">${box(x.kind === 'more' || x.kind === 'less' || x.kind === 'etc')}변화 있음 (언제부터</span><span style="flex:1;padding:0 2mm">${x.kind !== 'none' ? e(x.text) : ''}</span>)</p>`
      : line(x.kind === 'less', '줄음', x.text) + line(x.kind === 'more', '늘어남', x.text) + line(x.kind === 'etc', '기타', x.text, '(');
    return `<tr style="height:${mm(key === 'equip' ? 107 : 147)}"><th>${label}</th><td class="l t" style="padding:${key === 'equip' ? mm(22) : mm(12)} ${mm(18)} 0;font-size:10.2pt"><div style="display:grid;grid-template-columns:${mm(155)} 1fr"><p style="${key === 'equip' ? '' : `height:${mm(38.5)};display:flex;align-items:center`}"><span>${box(x.kind === 'none')}변화 없음</span></p><div>${right}</div></div></td></tr>`;
  }).join('');
  return { body: `${head('유해요인조사표', '[서식 2-2]')}<h2>가. 조사 개요 (${c.kind} 유해요인조사)</h2><table>${cols(140, 228, 141, 227)}<tr style="height:${mm(53)}"><th>조사 일시</th><td>${c.on ? korDay(c.on, c.year) : ''}</td><th>조사자</th><td>${e(c.investigator)}</td></tr>
${([['부서명', job.dept], ['작업공정명', job.process], ['작업명', job.job]] as const).map(([n, t]) => `<tr style="height:${mm(53)}"><th>${n}</th><td colspan="3">${e(t)}</td></tr>`).join('')}</table>
<h2>나. 작업장 상황 조사</h2><table>${cols(140, 595)}${rows}</table>` };
}
function load(job: Job): Sheet {
  const units = [...job.units, ...Array<null>(Math.max(0, 3 - job.units.length)).fill(null)];
  const rows = [...job.units, ...Array<null>(Math.max(0, 4 - job.units.length)).fill(null)];
  return { body: `${head('3단계 : 유해요인평가', '다. 작업조건 조사 (인간공학적인 측면을 고려한 조사)')}<h2>1단계 : 작업별 주요 작업내용 (유해요인 조사자)</h2>
<table>${cols(135, 600)}<tr style="height:${mm(49)}"><th>작업명</th><td>${e(job.job)}</td></tr><tr style="height:${mm(31)}"><th colspan="2">작업내용 (단위작업명)</th></tr>
${units.map((u, i) => `<tr style="height:${mm(units.length > 3 ? 53 : 71)}"><td colspan="2" class="l t" style="padding:${mm(9)} ${mm(11)}">${i + 1})${u ? ` ${e(u.name)}${u.burdens.length ? ` <span class="note">(부담작업 ${burdenText(u)})</span>` : ''}` : ''}</td></tr>`).join('')}</table>
<h2>2단계 : 작업별 작업부하 및 작업빈도 (근로자 면담)</h2><table>${cols(233, 73, 357, 72)}<tr style="height:${mm(37)}"><th>작업부하(A)</th><th>점수</th><th>작업빈도(B)</th><th>점수</th></tr>
${LOADS.map((l, i) => `<tr style="height:${mm(37.5)}"><td>${l}</td><td>${i + 1}</td><td>${FREQS[i]}</td><td>${i + 1}</td></tr>`).join('')}</table>
<table style="margin-top:${mm(25)}">${cols(148, 147, 147, 147, 147)}<tr style="height:${mm(42)}"><th>단위작업명</th><th>부담작업(호)</th><th>작업부하(A)</th><th>작업빈도(B)</th><th>총점수(A×B)</th></tr>
${rows.map((u) => `<tr style="height:${mm(47)}"><td>${u ? `${e(u.name)}${u.people ? `<br>(${u.people}명)` : ''}` : ''}</td><td>${u ? burdenText(u) || '해당 없음' : ''}</td><td>${u?.load || ''}</td><td>${u?.freq || ''}</td><td><b>${u && total(u) ? total(u) : ''}</b></td></tr>`).join('')}</table>` };
}
function evaluation(job: Job | null, u: Unit | null, first: boolean): Sheet {
  const two = (u?.photos.length ?? 0) > 1 || (!u && first);
  const rows = [...(u?.hazards ?? []), ...Array<null>(Math.max(0, 3 - (u?.hazards.length ?? 0))).fill(null)];
  const height = 376 / rows.length;
  return { body: `${head(first ? '3단계 : 유해요인평가' : '유해요인평가', '작업별로 관찰된 유해요인에 대한 원인분석')}<table>${cols(120, 248, 120, 247)}<tr style="height:${mm(39)}"><th>작업명</th><td>${e(job?.job ?? '')}</td><th>근로자명</th><td>${e(u?.worker ?? '')}</td></tr></table>
<div style="margin-top:${mm(15)};border:0.35mm solid #a9adb0;border-bottom:0;padding:${mm(12)} ${mm(14.5)}"><table><tr style="height:${mm(37)}"><td colspan="2">${e(u?.title ?? '')}</td></tr><tr>${two ? `<td class="p0">${photoCell(u?.photos[0], 285)}</td><td class="p0">${photoCell(u?.photos[1], 285)}</td>` : `<td colspan="2" class="p0">${photoCell(u?.photos[0], 285)}</td>`}</tr></table></div>
<table>${cols(138, 53, 227, 53, 74, 63, 127)}<tr style="height:${mm(37)}"><th colspan="7">작업별로 관찰된 유해요인에 대한 원인분석</th></tr><tr style="height:${mm(41)}"><th>단위작업명</th><td colspan="2">${e(u?.name ?? '')}</td><th colspan="2">부담작업(호)</th><td colspan="2">${u ? burdenText(u) : ''}</td></tr>
<tr style="height:${mm(39)}"><th colspan="2">유해요인</th><th colspan="4">유해요인의 발생 원인 또는 노출특성</th><th>비고</th></tr>
${rows.map((h, i) => `<tr style="height:${mm(height)}"><td colspan="2">${h ? e(h.kind) : ''}</td><td colspan="4" class="l">${fit(h ? nl(h.cause) : '', height - 8, 'mid')}</td>${i ? '' : `<td rowspan="${rows.length}">${fit(nl(u?.note ?? ''), 360, 'mid')}</td>`}</tr>`).join('')}</table>` };
}
const guide: Sheet = { body: `<h1>유해요인조사표 작성방법</h1><h2>가. 조사 개요</h2><ul class="g"><li>작업공정명에는 해당 작업의 포괄적인 공정명을 기재(예, 도장공정, 포장공정 등)</li><li>작업명은 해당 작업공정에서 수행하는 단위 작업이 구분되는 경우에는 각각의 단위작업 모두를 포괄할 수 있는 작업명을 기재. 만약, 단위작업이 구분되지 않은 경우에는 해당 작업명 또는 작업공정명과 동일하게 기재</li></ul>
<h2 style="margin-top:3.6mm">나. 작업장 상황 조사</h2><ul class="g"><li>근로자와의 면담 및 작업관찰을 통해 작업설비, 작업량, 작업속도 등 기재</li><li>작업장 상황에 대한 작업설비, 작업량, 작업속도, 업무형태의 변화 유무를 체크하고, 변화가 있을 경우 언제부터/얼마나 변화가 있었는지를 구체적으로 기재</li></ul>
<h2 style="margin-top:3.6mm">다. 작업조건 조사</h2><ul class="g"><li>(1단계) 가. 조사개요에 기재한 작업명을 적고, 작업내용을 기재. 각각의 근로자가 수행하는 작업을 단위작업으로 구분할 수 있는 경우 1), 2), 3) 단위작업으로 구분하여 기재.</li><li>(2단계) 단위작업명에는 해당 단위작업의 근로자수를 적고, 각 단위작업별 해당 부담작업 보유 현황 기재. 근로자와의 면담을 통하여 5단계 중 해당하는 작업부하(A)와 작업빈도(B) 기재. 총점수(A×B)는 두 값을 곱하여 기재.</li><li>(3단계) 작업명 또는 단위작업명을 잘 설명하는 대표사진 또는 그림 표시. 유해요인은 아래 설명을 참고하여 반복동작, 부자연스런 자세, 과도한 힘, 접촉스트레스, 진동, 기타로 구분하여 기재. 유해요인의 발생 원인 또는 노출특성은 해당 유해요인에 대한 원인 및 특성 기재.</li></ul>
<table class="gap">${cols(142, 593)}<tr style="height:${mm(31)}"><th colspan="2">유해요인 설명</th></tr><tr style="height:${mm(31)}"><th>유해요인</th><th>설명</th></tr>${([['반복동작', '같은 근육, 힘줄 또는 관절을 사용하여 반복 수행되는 동일한 유형의 동작', 33], ['부자연스런, 부적절한 자세', '각 신체 부위가 취할 수 있는 중립자세를 벗어난 자세. 신체부위가 굽히거나 비틀림, 뒤로 젖힘, 머리 위 자세, 무릎 꿇기, 쪼그려 앉기, 한발로 서기, 장시간 서서 일하는 자세, 정적 자세 등', 67], ['과도한 힘', '물체를 취급하거나 사람 등을 다룰 때 근육을 과도하게 사용하거나 큰 힘을 사용', 33], ['접촉스트레스', '작업대 모서리, 키보드, 작업공구, 가위사용 등으로 손목, 손바닥, 팔 등이 지속적으로 눌리거나 손바닥 또는 무릎 등으로 물체에 압력을 가하여 충격을 받는 것', 63], ['진동', '동력기구, 장비 등으로 신체가 진동에 노출되거나 버스, 트럭 등 운전으로 인한 전신 진동 등', 44], ['기타요인', '극심한 저온, 너무 밝거나 어두운 조명 등', 31]] as const).map(([k, t, h]) => `<tr style="height:${mm(h)}"><th style="font-size:8.6pt">${k}</th><td class="l" style="font-size:8.6pt">${t}</td></tr>`).join('')}</table>` };

function precise(job: Job | null, u: Unit | null): Sheet {
  const r = u?.reba ? rebaScore(u.reba) : null;
  const level = r && rebaLevel(r.total);
  const cells = (list: (number | undefined)[]) => list.map((n) => `<td><b>${n ?? ''}</b></td>`).join('');
  const figure = u?.drawings[0];
  return { body: `${head('인간공학적 정밀조사표', '[서식 2-3]')}<table>${cols(146, 222, 146, 221)}<tr style="height:${mm(39)}"><th>작업(공정)명</th><td>${e(job?.process ?? '')}</td><th>단위작업명</th><td>${e(u?.name ?? '')}</td></tr></table>
<table style="margin-top:${mm(15)}">${cols(364, 371)}<tr style="height:${mm(33)}"><th colspan="2">현실태</th></tr><tr><td class="p0">${photoCell(u?.photos[0], 304)}</td><td class="l">${fit(nl(u?.state ?? ''), 290, 'mid')}</td></tr></table>
<table style="margin-top:${mm(13)}"><tr style="height:${mm(34)}"><th colspan="3">인간공학적 평가도구를 활용한 평가 결과</th></tr><tr style="height:${mm(39)}"><th>작업분석·평가도구</th><th>평가결과</th><th>판정</th></tr><tr style="height:${mm(43)}"><td>${r ? 'REBA' : ''}</td><td><b>${r ? `${r.total}점` : ''}</b></td><td>${level ? `<b>${level.risk}</b> · ${level.act}` : ''}</td></tr></table>
<table style="margin-top:-0.35mm"><tr style="height:${mm(29)}"><th colspan="6">A. 몸통, 목, 다리 평가</th></tr><tr style="height:${mm(30)}">${['몸통평가', '목평가', '다리평가', '무게평가', '갑작스런 힘', '평가점수'].map((t) => `<th style="font-size:8.6pt">${t}</th>`).join('')}</tr><tr style="height:${mm(32)}">${cells([r?.trunk, r?.neck, r?.legs, r?.weight, r?.shock, r?.a])}</tr></table>
<table style="margin-top:-0.35mm"><tr style="height:${mm(29)}"><th colspan="5">B. 윗팔, 아래팔, 손목 평가</th></tr><tr style="height:${mm(30)}">${['윗팔평가', '아래팔평가', '손목평가', '손잡이평가', '평가점수'].map((t) => `<th style="font-size:8.6pt">${t}</th>`).join('')}</tr><tr style="height:${mm(32)}">${cells([r?.upper, r?.lower, r?.wrist, r?.coupling, r?.b])}</tr></table>
<table style="margin-top:${mm(12)}">${cols(figure ? 515 : 735, ...(figure ? [220] : []))}<tr style="height:${mm(29)}"><th colspan="2">개선의견</th></tr><tr><td class="l"${figure ? ' style="border-right:0"' : ' colspan="2"'}>${fit(nl(u?.opinion ?? ''), 154, 'mid')}</td>${figure ? `<td class="p0" style="border-left:0"><div class="pic white" style="height:${mm(154)}">${img(svgUrl(svgOf(figure)), figure.label)}</div></td>` : ''}</tr></table>` };
}

/** 양식 그림 위의 점수 자리(1169×827로 그렸을 때의 픽셀). */
const SPOTS = { neck: [424, 262], trunk: [427, 394], legs: [426, 460], postureA: [423, 560], load: [423, 606], a: [422, 646], upper: [928, 308], lower: [928, 381], wrist: [927, 462], postureB: [928, 519], coupling: [929, 570], b: [930, 626], table: [512, 660], activity: [630, 659], total: [571, 701] } as const;
function reba(v: ReportInput, u: Unit | null): Sheet {
  const c = v.content;
  const r = u?.reba ? rebaScore(u.reba) : null;
  const score = r && { ...r, load: r.weight + r.shock };
  const title = head('REBA Employee Assessment Worksheet', `인간공학적 작업 자세 평가표 · 원본 Practical Ergonomics 서식`);
  if (v.reba) {
    const text = (x: number, y: number, t: string) => `<span style="position:absolute;left:${mm(x)};top:${mm(y)};transform:translateY(-100%);font-size:9pt;white-space:nowrap">${e(t)}</span>`;
    const [y, m, d] = c.on.split('-');
    return { wide: true, body: `${title}${img(v.reba, 'REBA 평가표').replace('<img', `<img style="position:absolute;left:${mm(194)};top:${mm(158)};width:${mm(780)};height:${mm(614)}"`)}
${score ? Object.entries(SPOTS).map(([k, [x, t]]) => `<span class="at" style="left:${mm(x)};top:${mm(t)}">${score[k as keyof typeof SPOTS]}</span>`).join('') : ''}${u ? text(254, 753, u.name) + text(480, 753, c.investigator) : ''}${u && c.on ? text(645, 753, y) + text(690, 753, m) + text(718, 753, d) : ''}` };
  }
  const row = (name: string, n: number | undefined, how: string) => `<tr style="height:${mm(33)}"><td class="l">${name}</td><td><b class="big">${n ?? ''}</b></td><td class="l small">${how}</td></tr>`;
  const table = (label: string, rows: string) => `<table>${cols(150, 80, 290)}<tr style="height:${mm(33)}"><th colspan="3">${label}</th></tr>${rows}</table>`;
  return { wide: true, body: `${title.replace('원본 Practical Ergonomics 서식', '점수 요약')}<table><tr style="height:${mm(34)}"><th style="width:12%">단위작업명</th><td>${e(u?.name ?? '')}</td><th style="width:12%">평가자</th><td>${e(c.investigator)}</td><th style="width:12%">평가일</th><td>${c.on}</td></tr></table>
<div class="gap" style="display:grid;grid-template-columns:1fr 1fr;gap:6mm">${table('A. 목, 몸통, 다리', row('목', r?.neck, '굽힌 각도, 비틂, 옆으로 굽힘') + row('몸통', r?.trunk, '굽힌 각도, 비틂, 옆으로 굽힘') + row('다리', r?.legs, '지지 상태, 무릎 굽힘') + row('자세 점수(표 A)', r?.postureA, '목·몸통·다리를 표 A에서 찾음') + row('무게·힘', score?.load, '무게와 갑작스런 힘') + row('점수 A', r?.a, '표 A + 무게·힘'))}
${table('B. 윗팔, 아래팔, 손목', row('윗팔', r?.upper, '든 각도, 어깨 들림, 벌림, 받침') + row('아래팔', r?.lower, '굽힌 각도') + row('손목', r?.wrist, '굽힌 각도, 비틂') + row('자세 점수(표 B)', r?.postureB, '윗팔·아래팔·손목을 표 B에서 찾음') + row('손잡이', r?.coupling, '좋음 0 ~ 부적절 3') + row('점수 B', r?.b, '표 B + 손잡이'))}</div>
<table class="gap"><tr style="height:${mm(34)}"><th>표 C 점수</th><th>행동 점수</th><th>REBA 총점</th><th>판정</th></tr><tr style="height:${mm(50)}"><td class="big"><b>${r?.table ?? ''}</b></td><td class="big"><b>${r?.activity ?? ''}</b></td><td class="big"><b>${r?.total ?? ''}</b></td><td>${r ? `${rebaLevel(r.total).risk} · ${rebaLevel(r.total).act}` : ''}</td></tr></table>
<p class="note gap">1점: 무시할 만함 · 2~3점: 낮음 · 4~7점: 보통 · 8~10점: 높음 · 11점 이상: 매우 높음 &nbsp;(Hignett &amp; McAtamney, 2000)</p>` };
}

function compliance(v: ReportInput): Sheet {
  const c = v.content;
  const units = c.jobs.flatMap((job) => job.units.filter(assessed).map((unit) => ({ job, unit })));
  const uniq = (list: string[]) => [...new Set(list.filter(Boolean))].map(e).join('<br>');
  /** 자리가 좁아 첫 문장만 넣는다. 전체는 개선계획에 있다. */
  const sentence = (text: string) => text.replace(/^·\s*/, '').split(/\n|(?<=다\.)\s/)[0];
  return { body: `${head('근골격계질환 예방 법규 이행 및 작업환경 개선', '&lt;갑지&gt; / &lt;을지&gt;')}<h2>1. 근골격계질환 관련 법적 사항 준수여부</h2><table>${cols(227, 380, 128)}<tr style="height:${mm(47)}"><th>산업안전보건기준에 관한 규칙</th><th>주요내용</th><th style="padding:0">이행여부 (해당 체크)</th></tr>
${COMPLIANCE.map((k, i) => `<tr style="height:${mm(i === 3 ? 80 : 59.5)}"><td>${k.law}</td><td class="l">${nl(k.text)}</td><td><div style="display:inline-block;text-align:left">${box(c.compliance[k.key] === 'good')}양호<br>${box(c.compliance[k.key] === 'poor')}미흡</div></td></tr>`).join('')}
<tr style="height:${mm(156)}"><td colspan="3" class="l t" style="padding:${mm(8)} ${mm(9)};line-height:1.92">${['근골격계질환 징후 교육 및 초기질환 발생 시 근로자 건강센터 방문 안내', '올바른 작업자세 및 근골격계부담 완화 방법 안내', '규칙적인 휴식시간 제공 및 필요시 신체 부담을 줄이는 적절한 보호구 활용 안내 (근골격계보호대, 근골격계부담예방 테이핑 등)', '중량물의 무게표시 및 중량물 취급주의 표지 부착 안내', '적정한 높이의 작업대 활용 및 인력 운반 시 운반 보조도구 활용 안내'].map((t) => `○ ${t}`).join('<br>')}</td></tr></table>
<h2 style="margin-top:6.2mm">2. 근골격계질환 예방 개선의견</h2><table>${cols(130, 130, 475)}<tr style="height:${mm(36)}"><th>작업(공정)명</th><th>단위작업명</th><th>현실태 및 개선의견</th></tr>
<tr><td rowspan="2">${fit(uniq(units.map((x) => x.job.process)), 235, 'mid')}</td><td rowspan="2">${fit(uniq(units.map((x) => x.unit.name)), 235, 'mid')}</td><td class="l">${fit(units.map(({ unit }) => `<b>${e(unit.name)}</b>: ${e(unit.burdens.map((n) => BURDENS[n - 1].short).join(', '))}`).join('<br>'), 138, 'mid')}</td></tr>
<tr><td class="l">${fit(units.map(({ unit }) => `<b>${e(unit.name)}</b>: ${e(sentence(unit.solution || unit.opinion))}`).join('<br>'), 102, 'mid')}</td></tr></table>` };
}
function ideas(job: Job | null, units: Unit[]): Sheet {
  const rows = units.length ? units : [null, null, null];
  return { body: `<h1>근골격계질환 예방 개선의견</h1><table>${cols(78, 88, 569)}<tr style="height:${mm(46)}"><th style="padding:0">작업(공정)</th><th>단위작업</th><th>현실태 및 개선의견</th></tr>
${rows.map((u, i) => {
    const drawings = u?.drawings ?? [];
    const cells = Math.max(!u && i === 2 ? 3 : 2, drawings.length);
    return `<tr style="height:${mm(38)}">${i ? '' : `<td rowspan="${rows.length * 3}">${e(job?.process ?? '')}</td>`}<td rowspan="2">${e(u?.name ?? '')}</td><td class="l">${fit(e(u ? u.hazards.map((h) => h.cause).join('. ') || u.state.split('\n')[0] : ''), 34, 'mid')}</td></tr>
<tr><td class="p0"><div style="display:grid;grid-template-columns:repeat(${cells},1fr)">${Array.from({ length: cells }, (_, n) => `<div style="${n ? 'border-left:0.35mm solid #a9adb0' : ''}">${drawings[n] ? `<div class="pic white" style="height:${mm(186)}">${img(svgUrl(svgOf(drawings[n])), drawings[n].label)}</div><p class="small" style="height:${mm(24)};font-weight:600">${e(drawings[n].label)}</p>` : photoCell(undefined, 210)}</div>`).join('')}</div></td></tr>
<tr style="height:${mm(38)}"><th>대책</th><td class="l">${fit(e(u?.solution || u?.opinion.replaceAll('\n', ' ') || ''), 34, 'mid')}</td></tr>`;
  }).join('')}</table>` };
}
function plan(rows: (ReturnType<typeof priorities>[number] | null)[]): Sheet {
  const height = rows[0] ? Math.min(180, 500 / rows.length) : 500;
  return { wide: true, body: `<h1>작업환경 개선계획</h1><table>${cols(98, 94, 260, 80, 190, 80, 71, 65, 71, 70)}<tr style="height:${mm(29)}"><th rowspan="2">작업(공정)명</th><th rowspan="2">단위작업명</th><th rowspan="2">문제점<br>(유해요인의 발생 원인 등)</th><th rowspan="2" style="padding:0">근로자 의견</th><th rowspan="2">개선방안</th><th rowspan="2">추진 일정</th><th rowspan="2" style="padding:0">개선 비용<br>(천원)</th><th colspan="3">개선우선순위</th></tr>
<tr style="height:${mm(44)}"><th>종합</th><th>총점수<br>(A×B)</th><th style="font-size:8.6pt">증상호소 비율</th></tr>
${rows.map((r) => `<tr style="height:${mm(height)}"><td>${e(r?.job.process ?? '')}</td><td>${e(r?.unit.name ?? '')}</td><td class="l">${fit(nl(r?.unit.problem ?? ''), height - 6, 'mid')}</td><td class="l">${fit(nl(r?.unit.says ?? ''), height - 6, 'mid')}</td><td class="l">${fit(nl(r?.unit.solution ?? ''), height - 6, 'mid')}</td><td>${e(r?.unit.schedule ?? '')}</td><td>${e(r?.unit.cost ?? '')}</td><td><b>${r?.rank ? `${r.rank}순위` : ''}</b></td><td>${r?.score || ''}</td><td>${r?.rate === null || r?.rate === undefined ? '' : `${r.rate}%`}</td></tr>`).join('')}</table>` };
}
const blankTo = <T,>(list: T[], min: number): (T | null)[] => [...list, ...Array<null>(Math.max(0, min - list.length)).fill(null)];
function basics(stats: Stat[] | null): Sheet {
  const rows = blankTo(stats?.length ? stats : [], 4);
  const name = (s: Stat | null, i: number) => (i ? e(s?.dept ?? '') : '전체');
  const n = (v: number | null | undefined) => v ?? '';
  const h = `style="height:${mm(rows.length > 4 ? 166 / rows.length : 41.5)}"`;
  return { body: `${head('근골격계질환 증상조사표 분석결과', '[서식 2-6]')}<h2>1. 기초현황</h2><table>${cols(144, 119, 119, 118, 119, 116)}<tr style="height:${mm(29)}"><th rowspan="2">작업부서</th><th colspan="2">나이</th><th colspan="3">성별</th></tr><tr style="height:${mm(33)}"><th>응답자(명)</th><th>평균(세)</th><th>남자(명)</th><th>여자(명)</th><th>합계</th></tr>
${rows.map((s, i) => `<tr ${h}><td>${name(s, i)}</td><td>${n(s?.count)}</td><td>${n(s?.age)}</td><td>${n(s?.men)}</td><td>${n(s?.women)}</td><td>${s ? s.men + s.women : ''}</td></tr>`).join('')}</table>
<h2 style="margin-top:6.6mm">2. 작업경력 및 기간</h2><table>${cols(140, 134, 93, 92, 93, 92, 91)}<tr style="height:${mm(31)}"><th rowspan="2">작업부서</th><th rowspan="2">현 직장경력<br>(평균)</th><th colspan="5">현재 작업 기간</th></tr><tr style="height:${mm(33)}"><th>3년미만</th><th>5년미만</th><th>10년미만</th><th>10년이상</th><th>합계</th></tr>
${rows.map((s, i) => `<tr ${h}><td>${name(s, i)}</td><td>${s ? yearsText(s.career) : ''}</td>${[0, 1, 2, 3].map((k) => `<td>${n(s?.months[k])}</td>`).join('')}<td>${s ? s.months.reduce((a, b) => a + b, 0) : ''}</td></tr>`).join('')}</table>
<h2 style="margin-top:6.6mm">3. 현재 하는 일에 대한 육체적 부담정도</h2><table>${cols(140, 115, 109, 93, 88, 104, 86)}<tr style="height:${mm(49)}"><th>작업부서</th>${BURDEN_FEEL.map((t) => `<th style="padding:0;font-size:8.8pt">${t}</th>`).join('')}<th>합계</th></tr>
${rows.map((s, i) => `<tr ${h}><td>${name(s, i)}</td>${BURDEN_FEEL.map((_, k) => `<td>${n(s?.feel[k])}</td>`).join('')}<td>${s ? s.feel.reduce((a, b) => a + b, 0) : ''}</td></tr>`).join('')}</table>` };
}
function pains(stats: Stat[] | null): Sheet {
  const rows = blankTo(stats?.length ? stats : [], 4);
  const h = rows.length > 4 ? 425 / (rows.length * 3) : 35.4;
  const rule = (title: string, lines: string[]) => `<p style="margin:${mm(20)} 0 ${mm(8)};font-size:10.4pt;font-weight:700">□ ${title}</p>${lines.map((t) => `<p style="margin-left:${mm(18)};line-height:${mm(22.7)}">• ${t}</p>`).join('')}`;
  return { body: `${head('4. 지난 1년간 근골격계질환 통증호소자 분포', '[서식 2-6]')}<table>${cols(95, 130, 73, 73, 73, 73, 73, 73, 72)}<tr style="height:${mm(28)}"><th colspan="2" rowspan="2">작업부서</th><th colspan="7">통증부위</th></tr><tr style="height:${mm(35)}">${[...PART_KEYS.map((p) => PARTS[p]), '전체'].map((t) => `<th style="padding:0;font-size:8.6pt">${t.replace('손목/손가락', '손목/손가<br>락')}</th>`).join('')}</tr>
${rows.map((s, i) => (['good', 'watch', 'pain'] as Level[]).map((l, k) => `<tr style="height:${mm(h)}">${k ? '' : `<${i ? 'td' : 'th'} rowspan="3">${i ? e(s?.dept ?? '') : '전체'}</${i ? 'td' : 'th'}>`}<td>${LEVELS[l]}</td>${Array.from({ length: 7 }, (_, n) => `<td>${s ? s.levels[l][n] : ''}</td>`).join('')}</tr>`).join('')).join('')}</table>
<div style="margin-top:${mm(41)};height:${mm(359)};padding:${mm(20)} ${mm(19)};border:0.35mm solid #a9adb0"><p style="text-align:center;font-size:12.6pt;font-weight:700">[근골격계질환 관리대상자, 통증호소자 분류 기준]</p><p style="margin-top:${mm(20)}">※ 관리대상자, 통증호소자 분류기준은 미국 NIOSH Symptom Survey 기준을 적용하여 각 신체부위별 통증기간, 통증빈도, 통증강도를 조합하여 아래와 같이 판정됨</p>
${rule('관리대상자', ['통증기간이 적어도 1주일 이상 지속되거나', '통증빈도가 1달에 한 번 이상 통증이 발생 되면서', '통증강도가 중간 정도인 경우'])}${rule('통증호소자', ['통증기간이 적어도 1주일 이상 지속되고', '통증빈도가 1달에 한 번 이상 통증이 발생 되면서', '통증강도가 심한 통증 또는 매우 심한 통증인 경우'])}</div>` };
}

function lesson(v: ReportInput, people: (Target | null)[], from: number): Sheet {
  const c = v.content;
  const x = c.education;
  const [done, target] = [x.doneMen + x.doneWomen, x.men + x.women];
  const n = (k: number) => k || '';
  const [y, m, d] = x.on.split('-').map(Number);
  const p = (...lines: string[]) => `<p>${lines.join('<br>')}</p>`;
  return { cls: 'edu', body: `${head('교육지원보고서', '근골격계질환 예방 교육')}<p style="position:absolute;top:${mm(186)};color:#666a6d">팩스 번호 : ____________________</p><table style="width:${mm(267)};margin-left:auto">${cols(57, 70, 70, 70)}<tr style="height:${mm(23)}"><th rowspan="2">결재</th><th>담당</th><th></th><th>대표</th></tr><tr style="height:${mm(38)}"><td></td><td></td><td></td></tr></table>
<table style="margin-top:${mm(9)}">${cols(114, 78, 52, 25, 78, 53, 71, 39, 48, 10, 47, 120)}
<tr style="height:${mm(29)}"><th rowspan="7">사업장내<br>안전보건교육</th><th colspan="2">사업장명</th><td colspan="5">${e(v.company)}</td><th colspan="3">총근로자수</th><td>${v.staff || sp(4)}명</td></tr><tr style="height:${mm(29)}"><th colspan="2">교육일자</th><td colspan="9">${x.on ? `${y}년 ${m}월 ${d}일` : `${sp(8)}년${sp(5)}월${sp(5)}일`} (${sp(1)}${e(x.hours) || sp(4)}${sp(1)}시간)</td></tr>
<tr style="height:${mm(29)}"><th colspan="2">지원기관</th><td colspan="9">${e(x.agency)}</td></tr><tr style="height:${mm(29)}"><th colspan="2">교육제목</th><td colspan="9">근골격계질환 예방</td></tr>
<tr style="height:${mm(24)}">${EDU_TYPES.map((t, i) => `<th colspan="${[3, 2, 4, 2][i]}">${t.replace('변경시', '변경시')} (${x.type === t ? ' ○ ' : sp(3)})</th>`).join('')}</tr>
<tr style="height:${mm(25)}"><td>생산직</td><td colspan="2">사무직</td>${EDU_TYPES.slice(1).map((t, i) => `<td rowspan="2" colspan="${[2, 4, 2][i]}">${x.type === t && done ? `${done}명` : ''}</td>`).join('')}</tr><tr style="height:${mm(22)}"><td>${x.type === '정기교육' && done ? `${done}명` : ''}</td><td colspan="2"></td></tr>
<tr style="height:${mm(26)}"><th rowspan="3">교육인원</th><th colspan="2">구분</th><th colspan="2">계</th><th colspan="2">남</th><th colspan="4">여</th><th style="padding:0">교육 불참 사유</th></tr><tr style="height:${mm(26)}"><td colspan="2">교육 대상자 수</td><td colspan="2">${n(target)}</td><td colspan="2">${n(x.men)}</td><td colspan="4">${n(x.women)}</td><td rowspan="2">${e(x.absent)}</td></tr><tr style="height:${mm(26)}"><td colspan="2">교육 실시자 수</td><td colspan="2">${n(done)}</td><td colspan="2">${n(x.doneMen)}</td><td colspan="4">${n(x.doneWomen)}</td></tr>
<tr style="height:${mm(402)}"><th>교육내용</th><td colspan="11" class="in"><h3>1. 근골격계질환이란?</h3>${p('특정 신체부위 및 근육의 부적절하고 과도한 사용으로 근육, 관절, 혈관, 신경 등에 미세한 손상이 발생하여 목, 어깨, 팔, 손목, 손가락, 허리, 다리 등에 나타나는 만성적인 건강장해')}
<h3>2. 근골격계질환 발생원인 및 관련질환</h3><table><tr style="height:${mm(21)}"><th>발생원인</th><th>관련질환</th></tr><tr style="height:${mm(52)}"><td class="l">${p('• 단순반복 &nbsp;• 부적절한 자세 &nbsp;• 정적 자세', '• 과도한 힘 &nbsp;• 접촉스트레스 &nbsp;• 개인적 특성', '• 작업환경(진동, 추운 기온 등)')}</td><td class="l">${p('• 건활막염 • 수근관증후군 • 건염', '• 테니스엘보 • 트리거핑거 • 백지병(white finger) 등')}</td></tr></table>
<h3 style="margin-top:1.4mm">3. 근골격계질환의 특성</h3><table><tr style="height:${mm(85)}"><td class="l">${p('• 다양한 요인이 질환을 유발한다', '- 유전성, 연령, 생활습관, 체력, 면역력, 음주, 흡연, 식생활 습관, 가사노동 등', '• 없어질 수 있는 병이 아니다', '- 지속적 관리에 의한 질환 발생 예방/최소화가 목표')}</td><td class="l">${p('• 조기발견을 통한 조기 대책 실시만이 대안', '- 조기발견→조기개선→작업부담의 경감 및 완화', '- 조기발견→조기치료→조기복귀', '• 근로자 참여에 의한 자기관리 노력 중요', '- 예방운동, 근력강화운동, 자기관리 능력 강화')}</td></tr></table>
<h3 style="margin-top:1.2mm">4. 근골격계부담 작업 유해요인 조사내용</h3>${p('• 작업장 상황조사: 작업량, 작업설비, 작업속도 및 최근 업무의 변화', '• 작업조건 조사: 반복성, 부자연스러운 취하기 어려운 자세, 과도한 힘, 접촉스트레스, 진동 등', '• 근골격계질환 증상조사: 증상과 징후, 직업력, 근무형태, 취미생활 및 과거질병력')}
<h3>5. 근골격계질환의 예방·스트레칭 시 주의사항</h3>${p('• 긴장을 푼다. 반동을 쓰지 말고 천천히 움직인다. 적당한 자극을 유지한다.', '• 호흡을 멈추지 않는다. 옆사람과 자신을 비교하지 않는다. 매일 운동한다.', '• 간단한 동작부터 실시한다. 관련 스트레칭 자료 참고.')}</td></tr></table>
<table style="margin-top:-0.35mm">${cols(475, 146, 114)}<tr style="height:${mm(26)}"><td rowspan="2" style="font-size:8pt">향후에도 지속적인 안전보건교육을 실시하여 산업재해가 발생되지 않도록 조치하시길 바랍니다.</td><th>교육지원 담당자</th><td>${e(x.teacher)} (서명)</td></tr><tr style="height:${mm(26)}"><th>사업장 담당자</th><td>${e(c.manager)} (서명)</td></tr></table>
<table style="margin-top:-0.35mm">${cols(45, 104, 110, 109, 45, 104, 110, 108)}<tr style="height:${mm(24)}"><th colspan="8">&lt;교육 참석자 명단&gt;</th></tr><tr style="height:${mm(23.5)}">${'<th>연번</th><th>소속</th><th>성명</th><th>날인</th>'.repeat(2)}</tr>${[0, 1, 2, 3, 4].map((i) => `<tr style="height:${mm(21.8)}">${[i, i + 5].map((k) => `<td>${from + k + 1}</td><td>${e(people[k]?.dept ?? '')}</td><td>${e(people[k]?.name ?? '')}</td><td></td>`).join('')}</tr>`).join('')}</table>` };
}
function photos(v: ReportInput): Sheet {
  const x = v.content.education;
  const day = x.on ? `${korDay(x.on, v.content.year)}${x.hours ? ` (${e(x.hours)}시간)` : ''}` : '';
  return { body: `${head('근골격계질환 예방 교육사진 첨부', '교육지원보고서와 동일한 교육 일시 및 교육명으로 연결')}<table>${cols(109, 259, 109, 258)}<tr style="height:${mm(37)}"><th>사업장명</th><td>${e(v.company)}</td><th>교육일시</th><td>${day}</td></tr><tr style="height:${mm(37.5)}"><th>교육장소</th><td>${e(x.place)}</td><th>교육진행자</th><td>${e(x.teacher)}</td></tr><tr style="height:${mm(35)}"><th>교육제목</th><td colspan="3">근골격계질환 예방</td></tr></table>
${[0, 1].map((i) => { const p = x.photos[i]; return `<table style="margin-top:${mm(13)}">${cols(109, 626)}<tr style="height:${mm(31)}"><th colspan="2">교육사진 ${i + 1}</th></tr><tr><td colspan="2" class="p0">${p ? photoCell({ ...p, marks: [] }, 275) : `<div class="pic" style="height:${mm(275)}"><span>실제 교육사진 첨부</span></div>`}</td></tr><tr style="height:${mm(33)}"><th>사진 설명</th><td>${e(p?.text ?? '')}</td></tr></table>`; }).join('')}` };
}

const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
/** 보고서 한 권. 부담작업으로 체크한 단위작업마다 평가표, 정밀조사표, REBA가 한 장씩 들어간다. */
export function report(v: ReportInput): string {
  const c = v.content;
  const main = c.jobs.flatMap((job) => job.units.filter(assessed).map((unit) => ({ job, unit })));
  const people = chunk(blankTo(c.targets, 10), 10);
  const plans = chunk(priorities(c, v.stats ?? []), 6);
  return bind([
    cover(v), laws(v), ...c.jobs.map((j) => checklist(v, j)),
    ...c.jobs.flatMap((job) => [survey(v, job), load(job), ...job.units.filter(assessed).map((u, i) => evaluation(job, u, i === 0))]), ...(main.length ? [] : [evaluation(null, null, true)]),
    guide, ...(main.length ? main.flatMap(({ job, unit }) => [precise(job, unit), reba(v, unit)]) : [precise(null, null), reba(v, null)]),
    compliance(v), ...(main.length ? c.jobs.flatMap((job) => chunk(job.units.filter(assessed), 3).map((units) => ideas(job, units))) : [ideas(null, [])]), ...(plans.length ? plans.map(plan) : [plan([null])]),
    basics(v.stats), pains(v.stats), ...people.map((list, i) => lesson(v, list, i * 10)), photos(v),
  ], `디엠공업사 &nbsp;|&nbsp; ${e(v.site)}`);
}

// ── 증상조사표 ──────────────────────────────────────────────
const line = (n: number) => '_'.repeat(n);
function symptom(t: Target | null): Sheet[] {
  const o = (text: string) => opt(false, text);
  const col = (items: readonly string[], skip = false) => PART_KEYS.map((p: Part) => (skip && (p === 'neck' || p === 'back') ? '<td class="cross"></td>' : `<td class="l">${items.map((i) => `${box(false)}${i}`).join('<br>')}</td>`)).join('');
  const row = (h: number, q: string, items: readonly string[], skip = false) => `<tr style="height:${mm(h)}"><td class="l q">${q}</td>${col(items, skip)}</tr>`;
  const ask = (q: string, ...lines: string[]) => `<div class="ask"><p>${q}</p>${lines.map((l) => `<p>${l}</p>`).join('')}</div>`;
  return [
    { body: `${head('근골격계질환 증상조사표', '[서식 3]')}<p style="margin:-0.4mm 0 1.6mm;font-size:10.8pt;font-weight:700">I. 아래 사항을 직접 기입해 주시기 바랍니다.</p><table>${cols(120, 248, 120, 247)}<tr style="height:${mm(30)}"><th>성명</th><td>${e(t?.name ?? '')}</td><th>연령</th><td>만${sp(9)}세</td></tr><tr style="height:${mm(30)}"><th>성별</th><td>${o('남')}&nbsp;&nbsp;${o('여')}</td><th>휴대폰 번호</th><td></td></tr>
<tr style="height:${mm(31)}"><th rowspan="2">작업부서</th><td rowspan="2">${t?.dept ? `<b>${e(t.dept)}</b><br>작업(수행작업) :${sp(24)}` : `공정${sp(18)}부<br>작업(수행작업)${sp(16)}`}</td><th>현 직장경력</th><td>${sp(9)}년${sp(8)}월</td></tr><tr style="height:${mm(31)}"><th>결혼여부</th><td>${o('기혼')}${o('미혼')}</td></tr>
<tr style="height:${mm(55)}"><th>현재하고 있는<br>작업(구체적으로)</th><td colspan="3" class="l">작업내용 : ${line(47)}<br>작업기간 : ${line(6)} 년 ${line(10)} 월</td></tr><tr style="height:${mm(33)}"><th>1일 근무시간</th><td colspan="3" class="l">${line(6)} 시간 &nbsp; 근무 중 휴식시간(식사시간 제외) ${line(4)} 분씩 ${line(4)} 회 휴식</td></tr><tr style="height:${mm(56)}"><th>현작업을 하기<br>전에 했던 작업</th><td colspan="3" class="l">작업내용 : ${line(47)}<br>작업기간 : ${line(6)} 년 ${line(10)} 월</td></tr></table>
${ask('1. 규칙적인(한번에 30분 이상, 1주일에 적어도 2~3회 이상) 여가 및 취미활동을 하고 계시는 곳에 표시(∨)하여 주십시오.', ['게임 등 컴퓨터 관련 활동', '피아노, 드럼펫 등 악기연주', '뜨개질, 붓글씨 등'].map(o).join(''), ['테니스, 축구, 농구, 골프 등 스포츠 활동', '해당사항 없음'].map(o).join(''))}
${ask('2. 귀하의 하루 평균 가사노동시간(밥하기, 빨래하기, 청소하기, 2살 미만의 아이 돌보기 등)은 얼마나 됩니까?', ['거의 하지 않는다', '1시간 미만', '1~2시간 미만', '2~3시간 미만', '3시간 이상'].map(o).join(''))}
${ask('3. 귀하는 의사로부터 다음과 같은 질병에 대해 진단을 받은 적이 있습니까? (해당 질병에 체크)', `(보기 : ${['류머티스 관절염', '당뇨병', '루푸스병', '통풍', '알코올중독'].map(o).join('')})`, `${o('아니오')}<span class="opt">${box(false)}예(예인 경우 현재상태는?</span>${o('완치')}${o('치료나 관찰 중')})`)}
${ask('4. 과거에 운동 중 혹은 사고(교통사고, 넘어짐, 추락 등)로 인해 손/손가락/손목, 팔/팔꿈치, 어깨, 목, 허리, 다리/발 부위를 다친 적이 있습니까?', `${o('아니오')}${o('예')}`, `(예인 경우 상해 부위는? ${['손/손가락/손목', '팔/팔꿈치', '어깨', '목', '허리', '다리/발'].map(o).join('')})`)}
${ask('5. 현재 하시는 일의 육체적 부담 정도는 어느 정도라고 생각 합니까?', BURDEN_FEEL.map(o).join(''))}
<div class="ask"><p style="font-weight:700">II. 지난 1년 동안 손/손가락/손목, 팔/팔꿈치, 어깨, 목, 허리, 다리/발 중 어느 한 부위에서라도 귀하의 작업과 관련하여 통증이나 불편함(통증, 쑤시는 느낌, 뻣뻣함, 화끈거리는 느낌, 무감각 혹은 찌릿찌릿함 등)을 느끼신 적이 있습니까?</p><p>${o('아니오(수고하셨습니다. 설문을 다 마치셨습니다.)')}</p><p>${o('예(“예”라고 답하신 분은 아래 표의 통증부위에 체크(∨)하고, 해당 통증부위의 세로줄로 내려가며 해당사항에 체크(∨)해 주십시오.)')}</p></div>` },
    { cls: 'part', body: `${head('근골격계질환 증상조사표', `[서식 3]&nbsp; 통증부위별 상세응답${t ? ` &nbsp;·&nbsp; ${e(t.name)}` : ''}`)}<table>${cols(146, 98.2, 98.2, 98.2, 98.2, 98.2, 98)}<tr style="height:${mm(36)}"><th>통증 부위</th>${PART_KEYS.map((p) => `<th style="padding:0">${PARTS[p]}<br>(${sp(5)})</th>`).join('')}</tr>
${row(62, '1. 통증의 구체적<br>부위는?', ['오른쪽', '왼쪽', '양쪽 모두'], true)}${row(94, '2. 한번 아프기 시작하면 통증기간은 얼마 동안 지속됩니까?', DURATIONS)}${row(76, '3. 그때의 아픈 정도는 어느 정도입니까? (보기 참조)', PAINS)}
<tr style="height:${mm(81)}"><th colspan="2">&lt;보기&gt;</th><td colspan="5" class="l" style="font-size:8.6pt;line-height:1.5">약한 통증 : 약간 불편한 정도이나 작업에 열중할 때는 못 느낀다<br>중간 통증 : 작업 중 통증이 있으나 귀가 후 휴식을 취하면 괜찮다<br>심한 통증 : 작업 중 통증이 비교적 심하고 귀가 후에도 통증이 계속된다<br>매우 심한 통증 : 통증 때문에 작업은 물론 일상생활을 하기가 어렵다</td></tr>
${row(89, '4. 지난 1년 동안 이러한 증상을 얼마나 자주 경험하셨습니까?', OFTEN)}${row(61, '5. 지난 1주일 동안에도 이러한 증상이 있었습니까?', ['아니오', '예'])}${row(110, '6. 지난 1년 동안 이러한 통증으로 인해 어떤 일이 있었습니까?', ['병원·한의원 치료', '약국치료', '병가, 산재', '작업 전환', '해당사항 없음', `기타 (${sp(5)})`])}
<tr style="height:${mm(25)}"><th colspan="7" style="font-size:9.6pt">작성 시 유의사항</th></tr></table><p style="margin:1.2mm 1.2mm;font-size:8.6pt;line-height:1.6">• 부담작업을 수행하는 근로자가 직접 읽어보고 문항을 체크합니다.<br>• 증상조사표 작성 시 증상을 과대 또는 과소 평가해서는 안됩니다.<br>• 증상조사 결과는 근골격계질환의 이환을 부정 또는 입증하는 근거나 반증자료로 활용할 수 없습니다.</p>
<table><tr style="height:${mm(25)}"><th style="font-size:9.6pt">통증호소자 사후관리를 위한 개인정보 제공 및 활용 동의서</th></tr><tr style="height:${mm(138)}"><td class="l t" style="padding:1.8mm 2mm;font-size:8.3pt;line-height:1.62">본 동의서는 통증호소자 건강관리서비스 제공 등 사후관리 목적의 개인정보 및 증상조사 결과 제공에 관한 것입니다. 해당 외부기관의 사후관리 연계를 희망하는 경우에만 작성합니다.<br>■ 개인정보 제공 및 활용 동의<br>• 정보 활용기관 : 안전보건공단, 근로자건강센터<br>• 개인정보 수집·이용 목적 : 근골격계 통증호소자에 대한 건강관리서비스 지원<br>• 제공하는 개인정보 : 성명, 전화번호 등 개인정보 및 증상조사표<br>• 보유 및 이용기간 : 외부기관 안내에 따름<br>• 동의를 거부할 권리가 있으며, 동의하지 않는 경우 해당 서비스 제공에 제한될 수 있습니다.</td></tr>
<tr style="height:${mm(31)}"><td class="l" style="font-size:8.6pt"><div style="display:flex;justify-content:space-between"><span>개인정보 제공·활용에 동의하십니까? &nbsp; ${o('동의')}${o('동의하지 않음')}</span><span style="margin-right:30mm">년${sp(5)}월${sp(5)}일${sp(5)}성명${sp(18)}(서명)</span></div></td></tr></table>` },
  ];
}
/** 대상 직원 수만큼. 이름과 부서를 미리 넣고, 빈 장도 더 뽑을 수 있다. */
export const symptoms = (targets: Target[], blank: number, site: string) => bind([...targets, ...Array<null>(blank).fill(null)].flatMap(symptom), `디엠공업사 &nbsp;|&nbsp; ${e(site)}`);

/** 직원에게 나눠 주는 교육자료. A4 두 장. */
export function handout(h: Handout, year: number, company: string, site: string): string {
  const block = (b: Handout['blocks'][number]) => `<section><h2>${e(b.heading)}</h2><ul>${b.lines.map((l) => `<li>${e(l)}</li>`).join('')}</ul></section>`;
  const half = Math.ceil(h.blocks.length / 2);
  const figs = (keys: (keyof typeof FIGURE_SVG)[], names: string[]) => `<div class="figs">${keys.map((k, i) => `<figure>${img(svgUrl(FIGURE_SVG[k]), names[i])}<figcaption>${names[i]}</figcaption></figure>`).join('')}</div>`;
  const title = head(e(h.title || `${year}년 근골격계질환 예방교육`));
  return bind([
    { cls: 'hand', body: `${title}${fit(`<p class="lead">${e(h.lead)}</p>${h.blocks.slice(0, half).map(block).join('')}${figs(['table', 'stool', 'two'], ['허리 높이로 올려서', '앉아서 낮은 곳 작업', '큰 부품은 둘이서'])}`, 960)}` },
    { cls: 'hand', body: `${title}${fit(`${h.blocks.slice(half).map(block).join('')}${figs(['cart', 'stretch', 'rotate'], ['무거우면 대차로', '작업 전후 스트레칭', '번갈아 하고 쉬기'])}`, 960)}` },
  ], `${e(company)} &nbsp;|&nbsp; ${e(site)}`);
}

export function mskPage(title: string, body: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: http: https:; font-src 'self' data:"><title>${e(title)}</title><style>
@font-face { font-family: Pretendard; src: url("/fonts/PretendardVariable.woff2") format("woff2"); font-weight: 45 920; }${MSK_CSS}</style></head><body>${body}</body></html>`;
}
