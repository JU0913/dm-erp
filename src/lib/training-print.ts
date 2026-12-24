// 교육 서류의 본문 HTML. 값은 모두 이스케이프한다.
import type { FormKey } from '@/config/training-docs';
import { escapeHtml as e } from '@/lib/doc-engine/render';

export type PrintInput = {
  course: { code: string; name: string }; year: number; company: string; phone: string; address: string;
  held: string | null; place: string | null; count: number; photos: { url: string; name: string }[];
};
const BLANK_DAY = '20&nbsp;&nbsp;&nbsp;&nbsp;년&nbsp;&nbsp;&nbsp;&nbsp;월&nbsp;&nbsp;&nbsp;&nbsp;일';
const page = (body: string, first: boolean, kind = 'notice') => `<div class="${kind}${first ? '' : ' next'}">${body}</div>`;
const chunk = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** 한 장에 두 장씩. 올린 사진이 없으면 붙일 자리를 비워 둔다. */
function photoPages(v: PrintInput): string[] {
  const posted = v.course.code === 'disability';
  const sheets = v.photos.length ? chunk(v.photos, 2) : [[null, null]];
  return sheets.map((photos, i) => `<h1>교육 사진 첨부${sheets.length > 1 ? ` (${i + 1}/${sheets.length})` : ''}</h1><p class="law">${e(v.company)}</p>
<table class="info" style="table-layout:fixed"><tr><th>교육명</th><td colspan="3">${e(v.course.name)}</td></tr>
<tr><th>${posted ? '게시한 날' : '교육 일시'}</th><td>${v.held ? e(v.held) : BLANK_DAY}</td><th>${posted ? '게시한 곳' : '장소'}</th><td>${e(v.place ?? '')}</td></tr></table>
<div class="photos">${photos.map((p, n) => `<div class="photo"><div>${p ? `<img alt="${e(p.name)}" src="${e(p.url)}">` : '사진 붙이는 곳'}</div><p>사진 ${i * 2 + n + 1}</p></div>`).join('')}</div>`);
}

/** 시행령 제5조의2 제2항의 네 가지 내용을 A4 2장에 담은 게시물. */
function posterPages(v: PrintInput): string[] {
  const foot = (n: number) => `<div class="foot"><span>${e(v.company)} · ${v.year}년 직장 내 장애인 인식개선교육</span><span>${n} / 2</span></div>`;
  return [`<div contenteditable="true"><h1>함께 일하는 우리 일터</h1><p class="lead">${v.year}년 직장 내 장애인 인식개선교육 · 전 직원이 끝까지 읽어 주세요</p>
<h2>1. 장애를 이해하고 차이를 존중해요</h2><ul>
<li>장애는 신체적·정신적 장애로 오랫동안 일상생활이나 사회생활에서 상당한 제약을 받는 상태를 말합니다.</li>
<li>겉으로 보이는 장애도 있고, 신장·심장 장애나 청각장애처럼 보이지 않는 장애도 있습니다.</li>
<li>사고나 질병으로 누구나 장애를 가질 수 있습니다. 장애는 부족함이 아니라 ‘차이’입니다.</li>
<li>같은 장애라도 사람마다 할 수 있는 일과 필요한 도움이 다릅니다. 짐작하지 말고 본인에게 물어봅니다.</li></ul>
<h2>2. 이렇게 말하고 행동해요</h2><table><tr><th>이렇게는 하지 않아요</th><th>이렇게 해요</th></tr>
<tr><td>‘장애우’, ‘정상인’이라고 부르기</td><td>‘장애인’, ‘비장애인’이라고 부르기</td></tr>
<tr><td>묻지 않고 먼저 도와주거나 몸·휠체어 만지기</td><td>“도와드릴까요?” 하고 묻고 원하는 만큼만 돕기</td></tr>
<tr><td>옆 사람에게 대신 묻기</td><td>본인을 보고 직접 이야기하기</td></tr>
<tr><td>장애를 별명이나 농담거리로 삼기</td><td>이름과 직책으로 부르기</td></tr></table>
<h2>3. 상황별로 이렇게 도와요</h2><ul>
<li><b>시각장애:</b> 먼저 이름을 말하고, ‘저기’ 대신 ‘오른쪽 앞 두 걸음’처럼 알려 줍니다.</li>
<li><b>청각장애:</b> 얼굴을 보고 또박또박 말합니다. 글이나 문자로도 알려 주고, 위험 신호는 눈에 보이게 합니다.</li>
<li><b>지체장애:</b> 통로에 공구, 호스, 부품을 두지 않습니다. 리프트와 작업대 높이를 함께 맞춥니다.</li>
<li><b>발달장애:</b> 한 번에 한 가지씩 쉬운 말로 설명하고, 그림이나 순서표를 함께 씁니다.</li></ul></div>${foot(1)}`,
  `<div contenteditable="true"><h2 style="margin-top:0">4. 일터에서의 장애인 인권</h2><ul>
<li>모집, 채용, 임금, 교육, 배치, 승진, 퇴직에서 장애를 이유로 차별하면 안 됩니다.</li>
<li>본인이 원하지 않는데 다른 일로 바꾸거나, 본인 동의 없이 장애 사실을 다른 사람에게 말하면 안 됩니다.</li>
<li>따돌림, 모욕, 놀림, 괴롭힘은 장애인차별금지법이 금지하는 괴롭힘입니다.</li></ul>
<h2>5. 이런 것이 차별이에요</h2><table><tr><th>직접 차별</th><td>장애가 있다는 이유로 채용이나 일에서 빼거나 불리하게 대하는 것</td></tr>
<tr><th>간접 차별</th><td>똑같은 기준을 적용했지만 장애를 고려하지 않아 불리한 결과가 생기는 것</td></tr>
<tr><th>정당한 편의 거부</th><td>정당한 이유 없이 필요한 편의를 제공하지 않는 것</td></tr>
<tr><th>차별 광고</th><td>장애인을 빼거나 불리하게 대하는 광고를 하는 것</td></tr></table>
<h2>6. 회사가 제공하는 정당한 편의</h2><ul>
<li>시설과 장비를 쓸 수 있게 고치거나 바꾸는 것</li><li>재활, 치료 등을 위해 근무시간을 바꾸거나 조정하는 것</li>
<li>교육 자료, 작업 안내, 시험을 장애에 맞게 바꾸어 주는 것</li><li>화면낭독 프로그램, 확대경 같은 보조기구를 두는 것</li></ul>
<h2>7. 알아 두면 좋은 제도</h2><ul>
<li><b>장애인고용촉진 및 직업재활법:</b> 모든 사업주는 해마다 장애인 인식개선교육을 해야 하고, 일정 규모 이상의 사업주는 장애인을 의무로 고용합니다.</li>
<li><b>장애인차별금지법:</b> 차별을 당하면 국가인권위원회(국번 없이 1331)에 진정할 수 있습니다.</li>
<li><b>한국장애인고용공단(1588-1519):</b> 취업 지원, 보조공학기기, 근로지원인 같은 제도를 안내합니다.</li></ul>
<h2>8. 우리의 약속</h2><ul><li>나는 장애를 이유로 동료와 고객을 다르게 대하지 않겠습니다.</li><li>나는 돕기 전에 먼저 묻고, 통로와 작업장을 안전하게 정리하겠습니다.</li><li>나는 차별이나 괴롭힘을 보면 모른 척하지 않고 회사에 알리겠습니다.</li></ul></div>${foot(2)}`];
}

function requestPage(v: PrintInput): string {
  return `<h1>퇴직연금 가입자교육 위탁 요청서</h1><p class="law">근로자퇴직급여 보장법 제32조</p>
<table class="info" style="table-layout:fixed"><tr><th>받는 곳</th><td colspan="3">&nbsp;</td></tr><tr><th>회사 이름</th><td>${e(v.company)}</td><th>전화</th><td>${e(v.phone)}</td></tr>
<tr><th>주소</th><td colspan="3">${e(v.address)}</td></tr><tr><th>제도 유형</th><td>확정급여형(DB형)</td><th>가입자 수</th><td>${v.count ? `${v.count}명` : ''}</td></tr>
<tr><th>담당자</th><td></td><th>연락처</th><td></td></tr></table>
<p class="text">우리 회사 퇴직연금 가입자에 대한 ${v.year}년 가입자교육을 아래와 같이 위탁하고자 하니 실시해 주시기 바랍니다.</p>
<table class="info"><tr><th>교육 방법</th><td>교육자료 발송 (☐ 우편 &nbsp; ☐ 이메일 &nbsp; ☐ 문자·알림톡)</td></tr><tr><th>교육 대상</th><td>퇴직연금(DB형) 가입자 전원</td></tr>
<tr><th>교육 내용</th><td>퇴직연금제도의 운영상황 등 법령에서 정한 가입자 교육사항</td></tr><tr><th>요청 기한</th><td>${v.year}년 &nbsp;&nbsp;&nbsp;&nbsp;월 &nbsp;&nbsp;&nbsp;&nbsp;일까지</td></tr></table>
<h2>교육을 마친 뒤 보내 주실 서류</h2><p class="text small">1. 교육 실시확인서 (교육일, 방법, 대상 인원, 교육 내용 포함)
2. 발송내역 (받은 사람, 보낸 날, 보낸 방법, 결과 포함)
3. 발송한 교육자료 1부</p>
<div class="sign"><p>${BLANK_DAY}</p><p class="company" style="font-size:14pt">${e(v.company)} &nbsp; (인)</p></div>`;
}
function confirmPage(v: PrintInput): string {
  return `<h1>퇴직연금 가입자교육 실시확인서</h1><p class="law">연금사업자가 자체 확인서를 보내 주면 이 양식은 쓰지 않아도 됩니다.</p>
<table class="info"><tr><th>회사 이름</th><td>${e(v.company)}</td><th>제도 유형</th><td>확정급여형(DB형)</td></tr><tr><th>교육 연도</th><td>${v.year}년</td><th>교육일(발송일)</th><td>${v.held ? e(v.held) : BLANK_DAY}</td></tr>
<tr><th>교육 방법</th><td colspan="3">교육자료 발송 (☐ 우편 &nbsp; ☐ 이메일 &nbsp; ☐ 문자·알림톡)</td></tr><tr><th>대상 인원</th><td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;명</td><th>발송 인원</th><td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;명</td></tr>
<tr><th>교육 내용</th><td colspan="3" style="height:55mm"></td></tr><tr><th>붙임</th><td colspan="3">발송내역 1부, 교육자료 1부</td></tr></table>
<p class="sentence">위와 같이 퇴직연금 가입자교육을 실시하였음을 확인합니다.</p>
<div class="sign"><p>${BLANK_DAY}</p><p class="company" style="font-size:14pt">퇴직연금사업자 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; (인)</p></div>`;
}

/** 고른 서류를 한 묶음으로 만든다. log는 교육일지 양식으로 따로 그려서 넘긴다. */
export function bundle(forms: FormKey[], v: PrintInput, log: string): string {
  const pages = forms.flatMap((form): [string, string][] => {
    if (form === 'log') return [['', log]];
    if (form === 'photo') return photoPages(v).map((p) => ['notice', p]);
    if (form === 'poster') return posterPages(v).map((p) => ['poster', p]);
    return [['notice', form === 'request' ? requestPage(v) : confirmPage(v)]];
  });
  return pages.map(([kind, body], i) => page(body, i === 0, kind)).join('');
}

