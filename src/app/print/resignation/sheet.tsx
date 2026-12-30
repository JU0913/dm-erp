'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { input } from '@/components/ui/styles';

export type Letter = { department: string; position: string; name: string; birth: string; hired: string; left: string; reason: string; on: string };
const dots = (day: string) => day.replaceAll('-', '.');
const BLANK_DAY = '20        년        월        일';
const korean = (day: string) => (day ? `${day.slice(0, 4)}년 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일` : BLANK_DAY);
const label = 'block space-y-1.5 text-sm font-medium';
const th = 'w-[21.5%] border border-black bg-[#f2f2f2] text-center font-normal first:border-l-0';
const td = 'w-[28.5%] border border-black px-2 text-center last:border-r-0';
// 회사에서 쓰던 사직서와 같은 바탕체. 없는 컴퓨터에서는 다른 명조체로 나온다.
const FONT = { fontFamily: "Batang, '바탕', AppleMyungjo, 'Noto Serif KR', serif" };

/** 왼쪽에 적으면 오른쪽 사직서가 바로 바뀐다. 아무것도 저장하지 않는다. */
export function Resignation({ people, selected, initial }: { people: { id: string; label: string }[]; selected: string; initial: Letter }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const field = (key: keyof Letter, name: string, type = 'text') => (
    <label className={label}><span>{name}</span><input type={type} maxLength={type === 'text' ? 40 : undefined} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={input} /></label>
  );
  const row = (cells: [string, ReactNode][]) => <tr className="h-[12.5mm]">{cells.map(([name, value]) => [<th key={name} className={th}><span className="whitespace-pre">{name}</span></th>, <td key={`${name}-v`} className={td}>{value}</td>])}</tr>;
  return (
    <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-start gap-4 p-4 lg:grid-cols-[20rem_1fr] print:block print:max-w-none print:p-0">
      <section aria-label="사직서 내용" className="no-print space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
        <label className={label}><span>직원</span><select value={selected} onChange={(e) => router.replace(e.target.value ? `/print/resignation?id=${e.target.value}` : '/print/resignation')} className={input}><option value="">빈 양식</option>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">{field('department', '소속')}{field('position', '직위')}</div>
        {field('name', '성명')}{field('birth', '생년월일', 'date')}{field('hired', '입사일자', 'date')}{field('left', '사직예정일자', 'date')}
        <label className={label}><span>사직 사유</span><textarea value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} rows={4} maxLength={400} placeholder="비워 두면 직원이 손으로 적습니다" className={`${input} py-2.5 font-normal`} /></label>
        {field('on', '사직서 쓰는 날', 'date')}
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">사유는 직원이 말한 그대로 적거나 비워 두고 직접 쓰게 하세요. 여기 적은 내용은 ERP에 저장되지 않으니, 인쇄해 서명을 받은 뒤 퇴사 기록에 &lsquo;사직서 받은 날&rsquo;을 적으세요.</p>
      </section>
      <div className="overflow-x-auto print:overflow-visible">
        <article aria-label="사직서" style={FONT} className="paper mx-auto min-h-[297mm] w-[210mm] bg-white px-[20mm] pt-[31mm] text-[16px] leading-relaxed text-black shadow">
          <h1 className="text-center text-[34px] font-bold"><span className="whitespace-pre border-b-2 border-black pb-1">{'사     직     서'}</span></h1>
          <table className="mt-[10mm] w-full table-fixed border-collapse"><tbody>
            {row([['소    속', v.department], ['직    위', v.position]])}
            {row([['성    명', v.name], ['생 년 월 일', dots(v.birth)]])}
            {row([['입 사 일 자', dots(v.hired)], ['사직예정일자', dots(v.left)]])}
          </tbody></table>
          <h2 className="mt-[4mm] whitespace-pre border border-black bg-[#f2f2f2] py-2 text-center">{'사  직  사  유'}</h2>
          <div className="min-h-[72mm] whitespace-pre-wrap break-words border-b border-black pt-[12mm]">{v.reason}</div>
          <p className="mt-[20mm] text-center leading-[2]">상기 본인은 위와 같은 사정으로 인하여<br /><span className="whitespace-pre underline underline-offset-4">{` ${korean(v.left)}`}</span>부로 사직하고자 이에 사직서를 제출합니다.</p>
          <p className="mt-[14mm] whitespace-pre text-right">{korean(v.on)}</p>
          <p className="mt-[13mm] whitespace-pre text-right">{'신청인                         (인)'}</p>
        </article>
      </div>
    </div>
  );
}
