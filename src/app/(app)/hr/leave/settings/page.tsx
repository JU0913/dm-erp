import type { Metadata } from 'next';
import { NoAccess } from '@/components/no-access';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { dayOfWeek, FIRST_YEAR, LAST_YEAR, readPeriod } from '@/lib/leave';
import { readEarlyLeaveDays, readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { addHoliday, removeHoliday, saveRule } from '../actions';
import { LeaveHeader, Stepper } from '../leave-header';

export const metadata: Metadata = { title: '공휴일·기준 | 디엠 ERP' };
const PATH = '/hr/leave/settings';
type Params = Promise<{ y?: string }>;

async function Settings({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { year } = readPeriod((await searchParams).y, undefined, todayInSeoul());
  const supabase = await createClient();
  const [holidays, earlyLeave] = await Promise.all([readHolidays(supabase, `${year}-01-01`, `${year}-12-31`), readEarlyLeaveDays(supabase, year)]);
  const step = (y: number) => (y < FIRST_YEAR || y > LAST_YEAR ? undefined : { href: `${PATH}?y=${y}`, label: `${y}년` });
  return (
    <div className="mx-auto max-w-6xl">
      <LeaveHeader active="/settings" year={year} isAdmin><Stepper label={`${year}년`} prev={step(year - 1)} next={step(year + 1)} /></LeaveHeader>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-semibold">조기퇴근 1회에 빼는 연차</h2>
          <SaveForm key={`${year}-${earlyLeave}`} action={saveRule} submitLabel="저장">
            <input type="hidden" name="year" value={year} />
            <label className="block space-y-1.5 text-sm font-medium"><span>{year}년 기준</span>
              <select name="early_leave_days" defaultValue={earlyLeave} className={input}>
                <option value="0">0일 (횟수만 기록)</option>
                <option value="0.25">0.25일 (2시간)</option>
              </select>
            </label>
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              고용노동부는 연차 대체(근로기준법 제62조)를 하루 단위로 하는 것이 맞다고 답했습니다(임금근로시간과-2819, 2021.12.11.). 0.25일로 바꾸기 전에 노무사에게 확인하세요.
            </p>
            <p className="text-sm text-stone-500">바꾸면 {year}년 전체가 다시 계산됩니다.</p>
          </SaveForm>
        </section>
        <section className={card}>
          <h2 className="mb-3 font-semibold">{year}년 공휴일 {holidays.length}일</h2>
          <SaveForm action={addHoliday} submitLabel="추가">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 text-sm font-medium"><span>날짜</span><input name="day" type="date" required min={`${FIRST_YEAR}-01-01`} className={input} /></label>
              <label className="block space-y-1.5 text-sm font-medium"><span>이름</span><input name="name" required maxLength={50} placeholder="예: 임시공휴일" className={input} /></label>
            </div>
          </SaveForm>
          <ul className="mt-5 divide-y divide-stone-100 text-sm">
            {holidays.length === 0 && <li className="py-3 text-stone-500">등록한 공휴일이 없습니다. 한국천문연구원 월력요항을 보고 넣어 주세요.</li>}
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                <span>{h.day} ({'일월화수목금토'[dayOfWeek(h.day)]}) {h.name}</span>
                <ConfirmButton action={removeHoliday} id={h.id} label="빼기" question={`${h.day} ${h.name}을(를) 공휴일에서 뺄까요?`} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default function LeaveSettingsPage(props: { searchParams: Params }) {
  return <Loading><Settings {...props} /></Loading>;
}
