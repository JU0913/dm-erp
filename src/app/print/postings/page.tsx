import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { NoAccess } from '@/components/no-access';
import { MONTH_HOURS } from '@/config/postings';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { corpName } from '@/lib/doc-engine/render';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { readContacts, wageOf, wageYear, type Contact } from '@/lib/postings';
import { createClient } from '@/lib/supabase/server';
import { won } from '@/lib/work';
import { PrintBar } from '../print-button';

export const metadata: Metadata = { title: '게시할 서류 인쇄 | 디엠 ERP' };
type Params = Promise<{ doc?: string; y?: string; w?: string }>;
const CSS = '@page { size: A4 portrait; margin: 12mm; } @media print { .paper { width: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; } tr { break-inside: avoid; } }';
const Sheet = ({ children }: { children: ReactNode }) => <><style>{CSS}</style><PrintBar /><div className="overflow-x-auto p-4 print:p-0"><article className="paper mx-auto min-h-[297mm] w-[210mm] bg-white p-[14mm] leading-relaxed text-black shadow">{children}</article></div></>;
const cell = 'border border-stone-500 px-3 py-2';

function Wage({ year, typed, company }: { year: number; typed?: number; company: string }) {
  const wage = wageOf(year, typed);
  if (!wage) return <p className="p-8 text-sm">{year}년 최저임금이 아직 들어 있지 않습니다. 게시 현황의 최저임금 안내에서 고시된 금액을 적고 인쇄해 주세요.</p>;
  const item = 'mt-6 text-[17px] font-bold';
  const list = 'mt-2 list-disc space-y-1 pl-6 text-[15px]';
  return (
    <Sheet>
      <h1 className="border-y-4 border-black py-4 text-center text-[34px] font-bold">{year}년 최저임금 안내</h1>
      <h2 className={item}>1. 최저임금액</h2>
      <p className="mt-3 rounded-xl border-2 border-black py-4 text-center text-[42px] font-bold leading-tight">시간급 {won(wage.hourly)}</p>
      <table className="mt-3 w-full border-collapse text-center text-[15px]"><tbody><tr><th className={`${cell} bg-stone-100`}>하루 8시간</th><td className={cell}>{won(wage.daily)}</td><th className={`${cell} bg-stone-100`}>한 달 {MONTH_HOURS}시간</th><td className={cell}>{won(wage.monthly)}</td></tr></tbody></table>
      <p className="mt-1 text-[13px]">한 달 금액은 주 40시간 일하고 유급 주휴시간을 더한 {MONTH_HOURS}시간 기준입니다. 업종에 관계없이 똑같이 적용됩니다.</p>
      <h2 className={item}>2. 최저임금에 넣어 계산하지 않는 임금</h2>
      <ul className={list}><li>연장·야간·휴일근로수당, 연차 미사용 수당처럼 정해진 근로시간 밖의 임금</li><li>매달 1번 이상 정기적으로 주지 않는 상여금과 수당</li><li>식사 제공처럼 돈이 아닌 것으로 주는 복리후생</li></ul>
      <h2 className={item}>3. 최저임금을 적용하지 않는 사람</h2>
      <ul className={list}><li>장애로 근로능력이 현저히 낮아 고용노동부장관의 인가를 받은 사람</li><li>1년 이상 계약한 수습 직원은 시작한 날부터 3개월 안에서 10%까지 줄일 수 있습니다. 단순노무직은 줄일 수 없습니다.</li></ul>
      <h2 className={item}>4. 적용 기간</h2>
      <p className="mt-2 text-[15px]">{year}년 1월 1일부터 {year}년 12월 31일까지</p>
      <p className="mt-8 text-[13px]">최저임금법 제11조와 같은 법 시행령 제11조에 따라 알립니다. 문의: 고용노동부 고객상담센터 1350</p>
      <p className="mt-8 text-center text-[24px] font-bold">{company}</p>
    </Sheet>
  );
}

const Lines = ({ title, list, role }: { title: string; list: Contact[]; role: string }) => (
  <><h2 className="mt-6 text-[18px] font-bold">{title}</h2>
    <table className="mt-2 w-full table-fixed border-collapse text-[16px]"><thead><tr className="bg-stone-100"><th className={`${cell} w-[28%]`}>이름</th><th className={cell}>{role}</th><th className={`${cell} w-[34%]`}>전화번호</th></tr></thead>
      <tbody>{list.map((c, i) => <tr key={i}><td className={`${cell} text-center font-semibold`}>{c.name}</td><td className={`${cell} text-center`}>{c.role}</td><td className={`${cell} h-10 text-center font-semibold tabular-nums`}>{c.phone}</td></tr>)}</tbody></table></>
);

async function Page({ searchParams }: { searchParams: Params }) {
  const { doc, y, w } = await searchParams;
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const supabase = await createClient();
  const today = todayInSeoul();
  const { data: companies } = await supabase.from('company_profiles').select('legal_name, effective_from').is('deleted_at', null);
  const company = corpName(pickEffective(companies ?? [], today)?.legal_name ?? '');
  if (doc !== 'contacts') {
    const [year, typed] = [Number(y), Number(w)];
    return <Wage year={Number.isInteger(year) && year >= 2026 && year <= 2100 ? year : wageYear(today)} typed={Number.isInteger(typed) && typed >= 5000 && typed <= 100_000 ? typed : undefined} company={company} />;
  }
  const { data } = await supabase.from('posting_docs').select('body').eq('key', 'contacts').is('deleted_at', null).maybeSingle();
  if (!data) return <p className="p-8 text-sm">저장한 비상연락망이 없습니다. 비상연락망 화면에서 저장하고 인쇄해 주세요.</p>;
  const { people, outside, note } = readContacts(data.body);
  return (
    <Sheet>
      <h1 className="border-y-4 border-black py-4 text-center text-[34px] font-bold">비상연락망</h1>
      {outside.length > 0 && <Lines title="먼저 연락할 곳" list={outside} role="메모" />}
      <Lines title="회사" list={people} role="부서·맡은 일" />
      {note && <p className="mt-6 whitespace-pre-wrap rounded-xl border-2 border-black px-4 py-3 text-[17px] font-semibold">{note}</p>}
      <p className="mt-6 flex justify-between text-[14px]"><span>{company}</span><span>{formatDay(today)} 기준 · 직원용</span></p>
    </Sheet>
  );
}
export default function PrintPostingsPage(props: { searchParams: Params }) { return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Page {...props} /></Suspense>; }
