import type { Metadata } from 'next';
import Link from 'next/link';
import { ConfirmButton } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { attendanceText, CODE_LABEL, CODES, codesFor, dayOfWeek, FIRST_YEAR, isEmployed, LAST_YEAR, monthDays, monthRange, OFF_CODES, readPeriod, summarize, weekOfMonth } from '@/lib/leave';
import { readEarlyLeaveDays, readEmployees, readEntries, readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { clearEarlyLeave, planEarlyLeave } from './actions';
import { LeaveHeader, Stepper } from './leave-header';
import { MonthGrid } from './month-grid';

export const metadata: Metadata = { title: '근태·연차·휴가 | 디엠 ERP' };
type Params = Promise<{ y?: string; m?: string }>;

async function Month({ searchParams }: { searchParams: Params }) {
  const isAdmin = (await requireUser()).role === 'admin';
  const params = await searchParams;
  const today = todayInSeoul();
  const { year, month } = readPeriod(params.y, params.m, today);
  const { from, to } = monthRange(year, month);
  const supabase = await createClient();
  const [employees, holidays, entries, earlyLeave] = await Promise.all([
    readEmployees(supabase, from, to), readHolidays(supabase, from, to), readEntries(supabase, from, to), readEarlyLeaveDays(supabase, year),
  ]);
  const names = new Map(holidays.map((h) => [h.day, h.name]));
  const days = monthDays(year, month);
  const stale = entries.filter((e) => !codesFor(e.work_date, names).includes(e.code)).length;
  const id = from.slice(0, 7);
  const link = (y: number, m: number) => (y < FIRST_YEAR || y > LAST_YEAR ? undefined : { href: `/hr/leave?y=${y}&m=${m}`, label: `${y}년 ${m}월` });

  return (
    <div className="mx-auto max-w-7xl">
      <LeaveHeader active="" year={year} isAdmin={isAdmin}>
        <Stepper label={`${year}년 ${month}월`} prev={month === 1 ? link(year - 1, 12) : link(year, month - 1)} next={month === 12 ? link(year + 1, 1) : link(year, month + 1)} />
      </LeaveHeader>
      {employees.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
          {isAdmin ? <><p className="mb-4">이 달에 재직한 직원이 없습니다. 직원을 먼저 등록해 주세요.</p><Link href="/hr/employees" className={primaryButton}>직원 등록하러 가기</Link></>
            : '연결된 직원 정보가 없습니다. 관리자에게 요청해 주세요.'}
        </div>
      ) : (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex flex-wrap items-start gap-2">
              <ConfirmButton action={planEarlyLeave} id={id} label="이 달 조기퇴근 배정" tone="primary" />
              <ConfirmButton action={planEarlyLeave} id={String(year)} label={`${year}년 전체 배정`} tone="secondary" question={`${year}년의 오늘 이후 조기퇴근을 모두 배정할까요? 이미 적힌 날은 바꾸지 않습니다.`} />
              <ConfirmButton action={clearEarlyLeave} id={id} label="이 달 배정 지우기" question={`${month}월의 조기퇴근을 모두 지울까요? 연차와 반차는 그대로 둡니다.`} />
              <Link href={`/documents/new?leave=${id}`} className={secondaryButton}>{month}월 확인서 만들기</Link>
              <Link href={`/documents/new?leave=${year}`} className={secondaryButton}>{year}년 대체합의서 만들기</Link>
            </div>
          )}
          {stale > 0 && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">공휴일이 된 날에 적힌 기록이 {stale}건 있습니다. 연차와 근태 계산에서는 빠집니다. 조기퇴근이면 배정을 지우고 다시 배정하세요.</p>}
          <MonthGrid
            key={id}
            editable={isAdmin}
            days={days.map((day) => ({ day, date: Number(day.slice(8)), weekday: '일월화수목금토'[dayOfWeek(day)], week: weekOfMonth(day), holiday: names.get(day), weekend: [0, 6].includes(dayOfWeek(day)), isToday: day === today }))}
            rows={employees.map((e) => {
              const mine = entries.filter((x) => x.employee_id === e.id);
              const { count, used, planned } = summarize(mine, names, earlyLeave, today);
              return {
                id: e.id, name: e.name, codes: Object.fromEntries(mine.map((x) => [x.work_date, x.code])), off: days.filter((d) => !isEmployed(e, d)),
                attendance: attendanceText(count), early: count.조, leave: Number((used + planned).toFixed(2)),
              };
            })}
          />
          <p className="text-sm text-stone-600">
            {isAdmin && '칸을 눌러 바꾸면 바로 저장됩니다. '}평일의 빈칸(·)은 정상 출근입니다.
          </p>
          <dl className="space-y-1 text-sm text-stone-600">
            {[['연차·휴가', CODES.slice(0, 4)], ['근태', [...CODES.slice(4), ...OFF_CODES]]].map(([title, codes]) => (
              <div key={String(title)} className="flex gap-3"><dt className="w-16 shrink-0 font-medium text-stone-800">{title}</dt><dd>{(codes as (keyof typeof CODE_LABEL)[]).map((c) => `${c}=${CODE_LABEL[c]}`).join(', ')}</dd></div>
            ))}
          </dl>
          <p className="text-sm text-stone-500">근태는 연차에서 빼지 않습니다. 휴일근무는 주말과 공휴일 칸에만 적을 수 있습니다. 한 칸에는 한 가지만 적힙니다.</p>
          {holidays.length > 0 && <p className="text-sm text-stone-600">공휴일: {holidays.map((h) => `${Number(h.day.slice(8))}일 ${h.name}`).join(', ')}</p>}
        </div>
      )}
    </div>
  );
}

export default function LeavePage(props: { searchParams: Params }) {
  return <Loading><Month {...props} /></Loading>;
}
