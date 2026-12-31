import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { addDays, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { accidentId, accidentPath, CUT_PATH, cutYear } from '@/lib/accidents';
import { createClient } from '@/lib/supabase/server';
import { formatDays } from '@/lib/leave';
import { isDesignation, parseNoticeKey } from '@/lib/notices';
import { readBoard, readSourceDocument } from '@/lib/task-data';
import { taskLinks } from '@/lib/task-links';
import { trainingCode } from '@/lib/training';
import { confirmMonth, RISK_GUIDE, RISKS, itemHref, urgency, whenText, type Item, type Notice, type Task } from '@/lib/tasks';
import { isDate } from '@/lib/company';
import { buildCalendar, calendarDays, isEvent, isMonth } from '@/lib/calendar';
import { readGoogle } from '@/lib/calendar-sync';
import { googleDayUrl, type GoogleEvent } from '@/lib/google-events';
import { moveTask } from '@/app/(app)/work/actions';
import { DueField } from '@/components/office/due-field';
import { MenuSelect } from '@/components/office/menu-select';
import { INSURANCE_SITE } from '@/config/sites';
import { readHolidays } from '@/lib/leave-data';
import { leavingHref, leavingKey } from '@/lib/leaving';
import { deptOf, FILTERS, isFilter, pickItems, type FilterKey } from '@/lib/office';
import { menuGroups } from '@/config/menu';
import { Calendar } from './calendar';
import { closeTask, deleteTask, reopenTask, saveTask } from './actions';
import { hideGoogle } from './calendar/actions';

export const metadata: Metadata = { title: '할 일·일정 | 디엠 ERP' };
const PATH = '/tasks';
const STATUS = { open: '할 일', done: '완료', skipped: '필요 없음' };
type Params = Promise<{ id?: string; new?: string; edit?: string; m?: string; day?: string; f?: string; dept?: string; g?: string }>;

async function getLinks() {
  const { data } = await (await createClient()).from('document_templates').select('key, name').eq('is_active', true).is('deleted_at', null).order('sort');
  return taskLinks(data ?? []);
}

async function TaskForm({ today, task }: { today: string; task?: Task }) {
  const { screens, documents } = await getLinks();
  const off = task ? [] : (await readHolidays(await createClient(), today, addDays(today, 75))).map((h) => h.day);
  return (
    <>
      <h2 className="mb-4 text-lg font-bold">{task ? '할 일 수정' : '할 일 추가'}</h2>
      <SaveForm action={saveTask} submitLabel={task ? '저장' : '추가'}>
        {task && <input type="hidden" name="id" value={task.id} />}
        <label className="block space-y-1.5 text-sm font-medium"><span>할 일<span className="text-red-700"> (필수)</span></span><input name="title" required maxLength={200} defaultValue={task?.title} className={input} /></label>
        {!task && <label className="block space-y-1.5 text-sm font-medium"><span>넣을 목록</span><MenuSelect className={input} empty="할 일에만 넣기" /><span className="block font-normal text-stone-500">이름을 보고 골라 둡니다. 목록에 넣어도 할 일과 달력에 함께 나옵니다.</span></label>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium"><span>시작일<span className="text-red-700"> (필수)</span></span><input name="start_on" type="date" required defaultValue={task?.start_on ?? task?.due_on ?? today} className={input} /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>마감일<span className="text-red-700"> (필수)</span></span>{task ? <input name="due_on" type="date" required defaultValue={task?.due_on} className={input} /> : <DueField today={today} off={off} className={input} />}</label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium"><span>위험도 (늦었을 때의 피해)</span>
          <select name="risk" defaultValue={task?.risk ?? '보통'} className={input}>
            {RISKS.map((r) => <option key={r} value={r}>{r}: {RISK_GUIDE[r]}</option>)}
          </select>
        </label>
        <label className="block space-y-1.5 text-sm font-medium"><span>바로 갈 화면</span>
          <select name="link" defaultValue={task?.link ?? ''} className={input}>
            <option value="">연결 안 함</option>
            <optgroup label="문서 작성">{documents.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</optgroup>
            <optgroup label="화면">{screens.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</optgroup>
          </select>
        </label>
        <label className="block space-y-1.5 text-sm font-medium"><span>메모</span><textarea name="note" maxLength={500} rows={3} defaultValue={task?.note} className={`${input} py-2.5`} /></label>
      </SaveForm>
      <p className="mt-4 text-sm text-stone-500">연차 촉구, 월별 확인서, 법정교육 기한은 자동으로 나오니 따로 넣지 않아도 됩니다.</p>
    </>
  );
}

/** 이 일을 처리하는 화면으로 바로 가는 단추. */
async function GoTo({ item }: { item: Item }) {
  const { task, notice, routine } = item;
  const sourceKey = notice?.key ?? task?.source_key;
  const key = sourceKey ? parseNoticeKey(sourceKey) : undefined;
  if (key?.reply) {
    const [y, m] = (notice?.due ?? task!.due_on).split('-').map(Number);
    return <Link href={`/hr/leave?y=${y}&m=${m}`} className={primaryButton}>월별 기록에 날짜 넣기</Link>;
  }
  if (sourceKey && key) {
    const doc = await readSourceDocument(await createClient(), sourceKey);
    const name = isDesignation(key) ? '지정 통보서' : '촉구서';
    return (
      <div className="flex flex-wrap gap-2">
        {doc ? <Link href={`/documents?id=${doc.id}`} className={primaryButton}>{doc.status === 'draft' ? `작성 중인 ${name} 열기` : `${name} 열기 · 인쇄`}</Link>
          : notice && <Link href={`/documents/new?task=${encodeURIComponent(sourceKey)}`} className={primaryButton}>{name} 작성</Link>}
        <Link href={`/hr/leave/balance?id=${key.employeeId}`} className={secondaryButton}>남은 연차 보기</Link>
      </div>
    );
  }
  const month = confirmMonth(routine?.key ?? task?.source_key ?? '');
  if (month) {
    const doc = await readSourceDocument(await createClient(), `confirm:${month}`);
    const [y, m] = month.split('-').map(Number);
    return (
      <div className="flex flex-wrap gap-2">
        {doc ? <Link href={`/documents?id=${doc.id}`} className={primaryButton}>{doc.status === 'draft' ? '작성 중인 확인서 열기' : '확인서 열기 · 인쇄'}</Link>
          : routine && <Link href={routine.href} className={primaryButton}>{routine.label}</Link>}
        {y >= 2027 && <Link href={`/hr/leave?y=${y}&m=${m}`} className={secondaryButton}>월별 기록 보기</Link>}
      </div>
    );
  }
  const leaving = leavingKey(routine?.key ?? task?.source_key ?? '');
  if (leaving) return (
    <div className="flex flex-wrap gap-2">
      <Link href={leavingHref(leaving.employeeId)} className={routine ? primaryButton : secondaryButton}>{leaving.hire ? '입사 처리 보기' : '퇴사 처리 보기'}</Link>
      {['insurance', 'join'].includes(leaving.step) && routine && <a href={INSURANCE_SITE.href} target="_blank" rel="noreferrer" className={secondaryButton}>{INSURANCE_SITE.label}</a>}
    </div>
  );
  if (routine) return <Link href={routine.href} className={primaryButton}>{routine.label}</Link>;
  const code = trainingCode(task?.source_key ?? '');
  if (code) return <Link href={`/training?id=${code}`} className={secondaryButton}>교육 현황 보기</Link>;
  const accident = accidentId(task?.source_key ?? '');
  if (accident) return <Link href={accidentPath(accident)} className={secondaryButton}>산업재해 기록 보기</Link>;
  if (cutYear(task?.source_key ?? '')) return <Link href={CUT_PATH} className={secondaryButton}>교육 대상·기준 보기</Link>;
  if (!task?.link) return null;
  const { screens, documents } = await getLinks();
  return <Link href={task.link} className={primaryButton}>{[...documents, ...screens].find((l) => l.href === task.link)?.label ?? '바로 가기'} 열기</Link>;
}

function EventForm({ day, task }: { day: string; task?: Task }) {
  const label = 'block space-y-1.5 text-sm font-medium';
  return (
    <>
      <h2 className="mb-4 text-lg font-bold">{task ? '일정 수정' : '일정 추가'}</h2>
      <SaveForm action={saveTask} submitLabel={task ? '저장' : '추가'}>
        <input type="hidden" name="kind" value="event" />
        {task && <input type="hidden" name="id" value={task.id} />}
        <label className={label}><span>일정<span className="text-red-700"> (필수)</span></span><input name="title" required maxLength={200} defaultValue={task?.title} placeholder="예: 소방점검 방문, 세무사 미팅" className={input} /></label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={label}><span>날짜<span className="text-red-700"> (필수)</span></span><input name="start_on" type="date" required defaultValue={task?.start_on ?? day} className={input} /></label>
          <label className={label}><span>시각</span><input name="at_time" type="time" defaultValue={task?.at_time?.slice(0, 5)} className={input} /></label>
        </div>
        <label className={label}><span>끝나는 날 (여러 날일 때만)</span><input name="due_on" type="date" defaultValue={task && task.due_on !== task.start_on ? task.due_on : ''} className={input} /></label>
        <label className={label}><span>메모</span><textarea name="note" maxLength={500} rows={3} defaultValue={task?.note} placeholder="장소, 만날 사람, 준비할 것" className={`${input} py-2.5`} /></label>
      </SaveForm>
    </>
  );
}

function EventDetail({ item }: { item: Item }) {
  const task = item.task!;
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">{item.title}</h2>
      <dl className="divide-y divide-stone-100 text-sm">
        {[['언제', whenText(item)], ['메모', task.note]].filter(([, value]) => value).map(([name, value]) => <div key={name} className="grid grid-cols-[6rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{name}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
      </dl>
      <div className="flex gap-2">
        <Link href={`${PATH}?id=${task.id}&edit`} className={secondaryButton}>수정</Link>
        <ConfirmButton action={deleteTask} id={task.id} label="삭제" question="이 일정을 삭제할까요?" />
      </div>
    </div>
  );
}

/** 구글에서 온 일정은 보여주기만 한다. 고치는 것은 구글에서 한다. */
function GoogleDetail({ event }: { event: GoogleEvent }) {
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">{event.title}</h2>
      <dl className="divide-y divide-stone-100 text-sm">
        {[['언제', `${formatDay(event.day)}${event.last > event.day ? ` ~ ${formatDay(event.last)}` : ''}${event.time ? ` ${event.time}` : ''}`], ['가져온 곳', event.mine ? '구글 내 캘린더' : '구글 디엠 ERP 일정']].map(([name, value]) => <div key={name} className="grid grid-cols-[6rem_1fr] gap-3 py-2.5"><dt className="text-stone-600">{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="flex flex-wrap items-start gap-2">
        <a href={googleDayUrl(event.day)} target="_blank" rel="noreferrer" className={secondaryButton}>구글 캘린더에서 고치기</a>
        <ConfirmButton action={hideGoogle} id={event.title} label="ERP에서 숨기기" tone="secondary" question={`제목에 '${event.title}'이(가) 들어간 일정을 ERP 달력에서 숨길까요? 구글 캘린더에는 그대로 있습니다.`} />
      </div>
    </div>
  );
}

function Detail({ item, today, late }: { item: Item; today: string; late: boolean }) {
  const { task, notice, routine } = item;
  const closed = task && task.status !== 'open';
  const reply = notice && parseNoticeKey(notice.key)?.reply;
  const facts: [string, string][] = reply ? [['회신 기한', `${formatDay(notice.due)}까지`]] : notice
    ? [['시작일(줄 날)', formatDay(notice.from)], ['마감일', formatDay(notice.by)],
      ['법정 기한', notice.start ? `${notice.start} ~ ${notice.due}` : `${notice.due}까지`]]
    : [...(item.from ? [['시작일', formatDay(item.from)] as [string, string]] : []), ['마감일', formatDay(item.by)], ...(routine?.recorded && item.due !== item.by ? [['법정 기한', formatDay(item.due)] as [string, string]] : [])];
  facts.push(['위험도', `${item.risk}${notice && !reply ? ' (기한을 놓치면 수당을 줘야 할 수 있음)' : ''}`]);
  if (notice?.target) facts.unshift(['대상', notice.target]);
  if (notice?.days) facts.push(['안 쓴 연차', `${formatDays(notice.days.unused)}${notice.days.fixed > 0 ? ` (그중 ${formatDays(notice.days.fixed)}은 쓸 날짜가 정해짐)` : ''}`]);
  if (closed) facts.push(['처리', `${STATUS[task.status]} (${formatDay(task.done_on!)})${task.status === 'done' && task.done_on! > task.due_on ? ' · 기한 지난 뒤' : ''}`]);
  if (task?.note) facts.push(['메모', task.note]);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="mb-2 text-lg font-bold">{item.title}</h2>
        <dl className="divide-y divide-stone-100 text-sm">
          {facts.map(([label, value]) => <div key={label} className="grid grid-cols-[6rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{label}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
        </dl>
      </div>
      {item.guide && <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">{item.guide}</p>}
      {notice?.needsPrior && (
        <div className="space-y-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p><strong>2026년에 쓴 월차를 먼저 입력하세요.</strong> ERP에는 2026년 기록이 없어 며칠이 남았는지 모릅니다. 모두 썼다고 입력하면 이 할 일은 자동으로 사라집니다.</p>
          <Link href={`/hr/leave/balance?id=${notice.employee_id}#prior`} className={primaryButton}>쓴 일수 입력하기</Link>
        </div>
      )}
      {late && reply && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">회신 기한이 지났습니다. 안 냈으면 &lsquo;안 냄&rsquo;으로 기록하고 2차 지정 통보서를 준비하세요.</p>}
      {late && notice && !reply && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">법정 기한이 지났습니다. 이 연차는 촉진 효과를 인정받지 못해, 못 쓰면 수당을 줘야 할 수 있습니다.</p>}
      <Suspense><GoTo item={item} /></Suspense>
      {closed ? (
        <ConfirmButton action={reopenTask} id={task.id} label="처리 취소" tone="secondary" question="처리 기록을 취소하고 다시 할 일로 되돌릴까요?" />
      ) : (
        <SaveForm action={closeTask} submitLabel={routine?.recorded ? '필요 없음으로 기록' : '처리 기록'}>
          <input type="hidden" name="ref" value={item.ref} />
          {routine?.recorded ? (
            <>
              <input type="hidden" name="status" value="skipped" />
              <p className="border-t border-stone-200 pt-4 text-sm text-stone-600">{routine.clears ? routine.clears : routine.key.startsWith('leaving:') ? '직원의 퇴사 기록에 사직서 받은 날을 적으면' : routine.key.startsWith('posting:') ? '게시 현황에서 붙인 날을 기록하면' : routine.key.startsWith('checkup:') ? '일반건강진단 기록을 만들면' : routine.key.startsWith('technician:') ? '자격인력 기록에 신고한 날을 적거나 상태를 종료로 바꾸면' : accidentId(routine.key) ? '산업재해 기록에 조사표 낸 날을 적으면' : cutYear(routine.key) ? '감면을 켜면' : '교육을 실시함으로 기록하면'} 이 할 일은 저절로 사라집니다. 이번에는 하지 않아도 될 때만 아래에 이유를 적으세요.</p>
            </>
          ) : (
          <label className="block space-y-1.5 text-sm font-medium"><span>처리 결과</span>
            <select name="status" className={input}>
              {reply ? (
                <><option value="reply_full">계획서를 모두 냄 (2차 필요 없음)</option><option value="reply_partial">일부만 냄 (나머지는 2차)</option><option value="reply_none">안 냄 (2차 보냄)</option></>
              ) : (
                <><option value="done">{notice ? '종이로 주고 서명을 받음' : routine && confirmMonth(routine.key) ? '전 직원 서명을 받음' : '완료'}</option><option value="skipped">필요 없음</option></>
              )}
            </select>
          </label>
          )}
          <label className="block space-y-1.5 text-sm font-medium"><span>{reply ? '확인한 날' : notice ? '직원이 받은 날' : routine && confirmMonth(routine.key) ? '서명을 다 받은 날' : '처리한 날'}</span><input name="done_on" type="date" required defaultValue={today} max={today} className={input} /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>{routine?.recorded ? '이유' : '메모'}</span><textarea name="note" maxLength={500} rows={2} defaultValue={task?.note} placeholder={notice ? '예: 남은 5일, 회신 기한 1월 3일' : routine?.recorded ? routine.key.startsWith('leaving:') ? '예: 문자로 퇴사 의사를 받음' : routine.key.startsWith('posting:') ? '예: 직원마다 안내문을 나눠 줌' : routine.key.startsWith('technician:') ? '예: 조합에서 신고가 필요 없다고 확인함' : accidentId(routine.key) ? '예: 병원 소견이 3일 미만' : cutYear(routine.key) ? '예: 원래 시간대로 교육하기로 함' : '예: 7월 교육을 6월에 함께 함' : undefined} className={`${input} py-2.5`} /></label>
        </SaveForm>
      )}
      {task && !task.source_key && !closed && (
        <details className="rounded-xl border border-stone-200 px-4 text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">관리 목록으로 옮기기</summary>
          <div className="pb-4"><SaveForm action={moveTask} submitLabel="옮기기"><input type="hidden" name="id" value={task.id} />
            <MenuSelect className={input} empty="목록 고르기" quickOnly title={task.title} />
            <p className="text-stone-600">그 메뉴의 목록에서도 볼 수 있게 옮깁니다. 할 일과 달력에는 그대로 나옵니다.</p></SaveForm></div>
        </details>
      )}
      {task && !task.source_key && (
        <div className="flex gap-2">
          {!closed && <Link href={`${PATH}?id=${task.id}&edit`} className={secondaryButton}>수정</Link>}
          <ConfirmButton action={deleteTask} id={task.id} label="삭제" question="이 할 일을 삭제할까요?" />
        </div>
      )}
    </div>
  );
}

/** 대상 연차와 그중 안 쓴 일수. */
const targetText = ({ target, days, needsPrior }: Notice) =>
  target && `${target}${days ? ` 중 안 쓴 ${formatDays(days.unused)}` : needsPrior ? ' (쓴 일수 입력 필요)' : ''}`;

function Section({ title, items, selected, today, tone = '' }: { title: string; items: Item[]; selected?: string; today?: string; tone?: string }) {
  return (
    <section>
      <h2 className={`mb-3 font-semibold ${tone}`}>{title} {items.length}건</h2>
      <ul className={listBox}>
        {items.map((item) => (
          <ListLink key={item.ref} href={itemHref(item)} selected={item.ref === selected} title={item.title}
            sub={item.task && item.task.status !== 'open' ? `${formatDay(item.task.done_on!)} ${STATUS[item.task.status]}` : whenText(item)}
            note={item.notice && targetText(item.notice)}
            badge={item.task && item.task.status !== 'open' ? undefined : [isEvent(item) ? '일정' : `위험 ${item.risk}`, ...(today ? [urgency(item, today)] : [])]} />
        ))}
      </ul>
    </section>
  );
}

/** 홈이나 현황판의 숫자를 눌러 온 목록. */
function Filtered({ items, filter, dept, selected, today }: { items: Item[]; filter: FilterKey; dept?: string; selected?: string; today: string }) {
  const group = menuGroups.find((g) => g.id === dept);
  return (
    <section aria-label="할 일 목록" className="space-y-4">
      <nav aria-label="조건" className="flex flex-wrap items-center gap-2 text-sm">
        {(Object.keys(FILTERS) as FilterKey[]).map((key) => <Link key={key} href={`${PATH}?f=${key}${dept ? `&dept=${dept}` : ''}`} aria-current={key === filter ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-full border px-3 ${key === filter ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 bg-white hover:bg-stone-50'}`}>{FILTERS[key]}</Link>)}
        {group && <Link href={`${PATH}?f=${filter}`} className="inline-flex min-h-9 items-center rounded-full border border-orange-600 bg-orange-50 px-3 text-orange-800">{group.label}만 보는 중 · 전체로</Link>}
        <Link href={PATH} className="inline-flex min-h-9 items-center px-1 text-stone-600 hover:underline">조건 지우기</Link>
      </nav>
      {items.length ? <Section title={FILTERS[filter]} items={items} selected={selected} today={today} /> : <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">조건에 맞는 일이 없습니다.</p>}
    </section>
  );
}

async function Tasks({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const supabase = await createClient();
  const board = await readBoard(supabase, today);
  const selected = Object.values(board).flat().find((i) => i.ref === params.id || (params.id && i.task?.source_key === params.id));
  const filter = isFilter(params.f) ? params.f : undefined;
  const google = await readGoogle(supabase);
  const event = params.g ? google.find((g) => g.id === params.g) : undefined;
  const month = isMonth(params.m) ? params.m : (event ? event.day : selected && !selected.task?.done_on ? selected.by : today).slice(0, 7);
  const days = calendarDays(month);
  const calendar = <Calendar month={month} today={today} selected={selected?.ref ?? event?.id} days={buildCalendar(month, board, await readHolidays(supabase, days[0], days.at(-1)!), google)} />;
  const day = params.day && isDate(params.day) ? params.day : today;
  const detail = event ? <GoogleDetail key={event.id} event={event} /> : params.new === 'event' ? <EventForm key={`event-${day}`} day={day} />
    : params.new !== undefined ? <TaskForm key="new" today={today} />
    : selected && isEvent(selected) ? (params.edit !== undefined ? <EventForm key={`edit-${selected.ref}`} day={day} task={selected.task} /> : <EventDetail key={selected.ref} item={selected} />)
    : params.edit !== undefined && selected?.task?.status === 'open' ? <TaskForm key={`edit-${selected.ref}`} today={today} task={selected.task} /> : selected && <Detail key={selected.ref} item={selected} today={today} late={board.overdue.includes(selected)} />;
  const later = <Section title="그 뒤" items={board.later} selected={selected?.ref} />;
  return (
    <SplitView
      title="할 일·일정"
      description="달력에는 마감일과 일정이, 목록에는 급한 순서로 할 일이 나옵니다."
      actions={<div className="flex flex-wrap gap-2"><Link href={`${PATH}/calendar`} className={secondaryButton}>구글 캘린더 연동</Link><Link href={`${PATH}/simple`} className={secondaryButton}>간단 할 일</Link><Link href={`${PATH}?new=event`} className={secondaryButton}>일정 추가</Link><Link href={`${PATH}?new`} className={primaryButton}>할 일 추가</Link></div>}
      top={filter ? undefined : calendar}
      backHref={PATH}
      detail={detail}
      list={filter ? <Filtered items={pickItems(board, filter, today).filter((i) => !params.dept || deptOf(i) === params.dept)} filter={filter} dept={params.dept} selected={selected?.ref} today={today} /> :
        <section aria-label="할 일 목록" className="space-y-6">
          {board.overdue.length > 0 && <Section title="기한 지남" items={board.overdue} selected={selected?.ref} today={today} tone="text-red-700" />}
          {board.now.length > 0 ? <Section title="지금 할 일" items={board.now} selected={selected?.ref} today={today} /> : (
            <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">지금 할 일이 없습니다.</p>
          )}
          {board.soon.length > 0 && <Section title="30일 안에 시작" items={board.soon} selected={selected?.ref} />}
          {board.later.length > 0 && (
            <details open={selected && board.later.includes(selected)}>
              <summary className="cursor-pointer py-2 text-sm font-medium text-stone-700">그 뒤의 할 일 {board.later.length}건 보기</summary>
              <div className="mt-3">{later}</div>
            </details>
          )}
          {board.closed.length > 0 && (
            <details open={selected && board.closed.includes(selected)}>
              <summary className="cursor-pointer py-2 text-sm font-medium text-stone-700">처리한 일 {board.closed.length}건 보기</summary>
              <div className="mt-3"><Section title="처리함" items={board.closed} selected={selected?.ref} /></div>
            </details>
          )}
        </section>
      }
    />
  );
}

export default function TasksPage(props: { searchParams: Params }) {
  return <Loading><Tasks {...props} /></Loading>;
}
