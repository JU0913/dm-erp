import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Empty, PageHead } from '@/components/ui/board';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input, secondaryButton } from '@/components/ui/styles';
import { CALENDAR_NAME, CALENDAR_SCRIPT } from '@/config/google-calendar-script';
import { requireUser } from '@/lib/auth';
import { addDays, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import type { CalendarEvent } from '@/lib/google-calendar';
import { PULL_VERSION, readSync, type SyncRow } from '@/lib/calendar-sync';
import { readEvents } from '@/lib/google-calendar-send';
import type { GoogleEvent } from '@/lib/google-events';
import { createClient } from '@/lib/supabase/server';
import { connectCalendar, disconnectCalendar, hideGoogle, savePull, sendCalendar, toggleAuto } from './actions';
import { CopyCode } from './copy-code';

export const metadata: Metadata = { title: '구글 캘린더 연동 | 디엠 ERP' };
const b = (text: string) => <strong className="font-semibold">{text}</strong>;

function Guide() {
  return (
    <section aria-label="처음 한 번만 하는 연결" className={card}>
      <h2 className="font-semibold">처음 한 번만 하는 연결</h2>
      <p className="mt-1 text-sm text-stone-600">10분쯤 걸립니다. 휴대폰에서 쓰는 것과 같은 구글 계정으로 하세요.</p>
      <ol className="mt-4 list-decimal space-y-4 pl-5 text-sm marker:font-semibold marker:text-orange-700">
        <li><a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer" className="font-medium text-orange-800 underline">구글 Apps Script 새 프로젝트</a>를 누릅니다. 새 창이 열리면 구글에 로그인합니다.</li>
        <li>아래 {b('코드 복사')}를 누릅니다. 새 창의 가운데 하얀 칸에 있던 글자를 모두 지우고 붙여 넣습니다. 그다음 위쪽의 디스크 모양(저장) 단추를 누릅니다.<CopyCode code={CALENDAR_SCRIPT} /></li>
        <li>오른쪽 위 파란 {b('배포')} → {b('새 배포')}를 누릅니다. 왼쪽 톱니바퀴를 누르고 {b('웹 앱')}을 고릅니다.</li>
        <li>{b('다음 사용자 인증 정보로 실행')}은 {b('나')}, {b('액세스 권한이 있는 사용자')}는 {b('모든 사용자')}로 고르고 {b('배포')}를 누릅니다.</li>
        <li>{b('액세스 승인')}을 누르고 내 계정을 고릅니다. &lsquo;Google에서 확인하지 않은 앱&rsquo;이라고 나오면 {b('고급')} → {b('(안전하지 않음)으로 이동')} → {b('허용')}을 누릅니다. 방금 직접 붙여 넣은 코드라서 나오는 안내입니다.</li>
        <li>배포가 끝난 창에서 {b('웹 앱')} 아래의 주소를 복사해 여기에 붙여 넣습니다.
          <div className="mt-2"><SaveForm action={connectCalendar} submitLabel="연결하기"><label className="block space-y-1.5 font-medium"><span>웹 앱 주소</span><input name="url" type="url" required maxLength={400} autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" className={input} /></label></SaveForm></div>
        </li>
      </ol>
      <p className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-xs text-stone-600">&lsquo;모든 사용자&rsquo;로 골라도 캘린더가 공개되지는 않습니다. 다만 이 주소를 아는 사람은 &lsquo;{CALENDAR_NAME}&rsquo;에 일정을 넣거나 지울 수 있으니 다른 사람에게 보내지 마세요. 허용할 때 구글은 모든 캘린더의 권한을 묻지만, 이 코드는 자기가 만든 &lsquo;{CALENDAR_NAME}&rsquo;만 씁니다.</p>
    </section>
  );
}

const when = (e: CalendarEvent) => `${formatDay(e.day)}${e.end ? ` ~ ${formatDay(addDays(e.end, -1))}` : ''}${e.time ? ` ${e.time}` : ''}`;
const sentText = (at: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }).format(new Date(at));

/** 예전 코드를 새 코드로 바꾸는 순서. 주소는 그대로라 다시 연결하지 않아도 된다. */
function Upgrade() {
  return (
    <section aria-label="구글 코드 바꾸기" className={`${card} border-amber-300`}>
      <h2 className="font-semibold">구글 일정을 가져오려면 코드를 한 번 바꿔 주세요</h2>
      <p className="mt-1 text-sm text-stone-600">전에 붙여 넣은 코드는 보내기만 할 수 있습니다. 5분쯤 걸리고 이번 한 번만 하면 됩니다.</p>
      <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm marker:font-semibold marker:text-orange-700">
        <li><a href="https://script.google.com/home" target="_blank" rel="noreferrer" className="font-medium text-orange-800 underline">구글 Apps Script</a>를 누르고, 목록에서 전에 만든 프로젝트를 엽니다. 이름을 안 바꿨으면 {b('제목 없는 프로젝트')}입니다.</li>
        <li>가운데 글자가 {b('디엠 ERP')}로 시작하는지 봅니다. 맞으면 아래 {b('코드 복사')}를 누르고, 거기 있던 글자를 모두 지운 뒤 붙여 넣습니다. 위쪽 디스크 모양(저장)을 누릅니다.<CopyCode code={CALENDAR_SCRIPT} /></li>
        <li>오른쪽 위 파란 {b('배포')} → {b('배포 관리')}를 누릅니다. {b('새 배포')}가 아닙니다.</li>
        <li>연필 모양(수정)을 누르고, {b('버전')} 칸을 눌러 {b('새 버전')}으로 바꾼 뒤 아래의 {b('배포')}를 누릅니다.</li>
        <li>이 화면으로 돌아와 아래 {b('저장하고 가져오기')}를 누릅니다.</li>
      </ol>
    </section>
  );
}

function PullForm({ mine, skip }: { mine: boolean; skip: string }) {
  return (
    <section aria-label="가져오기 설정" className={`${card} space-y-4`}>
      <h2 className="font-semibold">구글에서 가져오기</h2>
      <SaveForm action={savePull} submitLabel="저장하고 가져오기">
        <p className="text-sm text-stone-600">&lsquo;{CALENDAR_NAME}&rsquo;에 직접 넣은 일정은 항상 가져옵니다.</p>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium"><input type="checkbox" name="mine" value="yes" defaultChecked={mine} className="size-5 accent-orange-600" />내 기본 캘린더도 가져오기</label>
        <label className="block space-y-1.5 text-sm font-medium"><span>가져오지 않을 말 (쉼표로 나눠 적기)</span><textarea name="skip" rows={2} maxLength={1000} defaultValue={skip} placeholder="예: 아이들, 병원, 가족" className={`${input} py-2.5 font-normal`} /></label>
        <p className="text-xs text-stone-600">제목에 이 말이 들어 있으면 가져오지 않습니다. 가져온 일정은 연결한 본인에게만 보이고, 제목과 날짜만 저장합니다.</p>
      </SaveForm>
    </section>
  );
}

function Pulled({ events, today }: { events: GoogleEvent[]; today: string }) {
  // 되풀이하는 일정은 제목으로 묶는다.
  const groups = new Map<string, { count: number; next?: string; last: string }>();
  for (const e of events) {
    const g = groups.get(e.title) ?? { count: 0, last: e.day };
    groups.set(e.title, { count: g.count + 1, last: e.day > g.last ? e.day : g.last, next: e.last >= today && (!g.next || e.day < g.next) ? e.day : g.next });
  }
  const list = [...groups].sort(([, a], [, b]) => (a.next ?? '9').localeCompare(b.next ?? '9') || b.last.localeCompare(a.last));
  return (
    <section aria-label="가져온 일정" className={card}>
      <h2 className="font-semibold">가져온 일정 {events.length}건</h2>
      <p className="mt-1 text-sm text-stone-600">6개월 전부터 1년 뒤까지입니다. ERP 달력에 초록색으로 나오고, 할 일이나 알림에는 넣지 않습니다.</p>
      {list.length ? <ul className="mt-3 max-h-[28rem] divide-y divide-stone-100 overflow-y-auto text-sm">{list.map(([title, g]) => (
        <li key={title} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0 break-words">{title}{g.count > 1 && <span className="text-stone-600"> · {g.count}번</span>}<span className="block text-xs text-stone-600">{formatDay(g.next ?? g.last)}</span></span><ConfirmButton action={hideGoogle} id={title} label="숨기기" tone="secondary" /></li>
      ))}</ul> : <Empty>가져온 일정이 없습니다.</Empty>}
    </section>
  );
}

async function GoogleCalendar() {
  const user = await requireUser();
  if (user.role !== 'admin') return <NoAccess />;
  const today = todayInSeoul();
  const supabase = await createClient();
  const [events, { data: link, error }] = await Promise.all([
    readEvents(supabase, today), supabase.from('calendar_links').select('id, sent_at, sent_count, auto, mine, skip, created_by').is('deleted_at', null).maybeSingle(),
  ]);
  if (error) throw new Error('구글 캘린더 연결을 읽지 못했습니다.');
  const own = link?.created_by === user.id;
  const sync: SyncRow | null = link && own ? await readSync(supabase, link.id) : null;
  const sent = sync?.sent_at ? { at: sync.sent_at, count: sync.sent_count } : link?.sent_at ? { at: link.sent_at, count: link.sent_count } : null;
  const ready = (sync?.version ?? 1) >= PULL_VERSION;
  return (
    <div>
      <PageHead title="구글 캘린더 연동" sub="ERP의 할 일은 휴대폰 캘린더로 보내고, 구글에 적은 일정은 ERP 달력에서 봅니다." actions={<Link href="/tasks" className={secondaryButton}>할 일·일정으로</Link>} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {link ? own ? (<div className="space-y-4">
          <section aria-label="맞추기" className={`${card} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">연결되어 있습니다</h2><span className={`rounded-full px-3 py-1 text-xs font-medium ${link.auto ? 'bg-green-100 text-green-800' : 'bg-stone-100 text-stone-700'}`}>{link.auto ? '자동으로 맞추는 중' : '자동 꺼짐'}</span></div>
            <p className="text-sm text-stone-600">{sent ? `마지막으로 보낸 때: ${sentText(sent.at)} (${sent.count}건)` : '아직 보낸 적이 없습니다.'}{sync?.pulled_at && <><br />마지막으로 가져온 때: {sentText(sync.pulled_at)} ({sync.events.length}건)</>}</p>
            {sync?.error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{sync.error}</p>}
            <div className="flex flex-wrap items-start gap-2">
              {link.auto ? <ConfirmButton key="off" action={toggleAuto} id="off" label="자동 끄기" tone="secondary" />
                : <ConfirmButton key="on" action={toggleAuto} id="on" tone="primary" label="자동으로 맞추기 켜기" question="앞으로 ERP의 할 일과 일정이 바뀌면 제목과 날짜를 묻지 않고 내 구글 캘린더로 보냅니다. 켤까요?" />}
              <ConfirmButton key="now" action={sendCalendar} id={link.id} tone="secondary" label="지금 맞추기" question={link.auto ? undefined : "'보낼 내용' 목록을 구글 캘린더로 보낼까요?"} />
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-stone-600">
              <li>자동으로 켜면 ERP 화면이 열려 있는 동안 몇 분 간격으로 맞춥니다. ERP가 꺼져 있을 때 생긴 일은 다음에 켤 때 맞춥니다.</li>
              <li>처리했거나 날짜가 바뀐 할 일은 구글 캘린더에서도 지우거나 옮깁니다.</li>
              <li>할 일은 마감 일주일 전과 하루 전 오전 9시에, 시각이 있는 일정은 하루 전과 한 시간 전에 알립니다.</li>
              <li>ERP가 보낸 일정은 ERP에서, 구글에 직접 적은 일정은 구글에서 고치세요.</li>
            </ul>
            <details className="text-sm"><summary className="cursor-pointer py-2 text-stone-600">연결 지우기</summary><div className="space-y-2 pt-1"><p className="text-stone-600">이미 보낸 일정은 구글 캘린더에 남고, 가져온 일정은 ERP에서 사라집니다. 필요 없으면 구글 캘린더에서 &lsquo;{CALENDAR_NAME}&rsquo;을 지우세요.</p><ConfirmButton action={disconnectCalendar} id={link.id} label="연결 지우기" question="구글 캘린더 연결을 지울까요?" /></div></details>
          </section>
          {!ready && <Upgrade />}
          {/* 처음에는 기본 캘린더도 고른 채로 보여주고, 저장한 뒤에는 저장한 대로 보여준다. */}
          <PullForm key={`${link.mine}${link.skip}`} mine={sync?.pulled_at ? link.mine : true} skip={link.skip} />
        </div>) : <p className={`${card} text-sm`}>다른 관리자가 자기 구글 캘린더를 연결해 두었습니다. 맞추는 일은 그 사람의 화면에서 합니다.</p>
        : <Guide />}
        <div className="min-w-0 space-y-4">
        {ready && sync?.pulled_at && <Pulled events={sync.events} today={today} />}
        <section aria-label="보낼 내용" className={card}>
          <h2 className="font-semibold">보낼 내용 {events.length}건</h2>
          <p className="mt-1 text-sm text-stone-600">오늘부터 1년치입니다. 직원 이름은 빼고, 건강진단·법률분쟁·임원보수·산업재해와 고객·거래처 일은 제목 대신 종류만 보냅니다. 메모는 보내지 않습니다.</p>
          <p className="mt-2 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900">직접 적은 제목에 고객 이름이나 전화번호가 남아 있지 않은지 한 번 봐 주세요.</p>
          {events.length ? <ul className="mt-3 max-h-[32rem] divide-y divide-stone-100 overflow-y-auto text-sm">{events.map((e) => (
            <li key={e.key} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2"><span className="min-w-0 break-words">{e.title}</span><span className="text-stone-500">{when(e)}</span></li>
          ))}</ul> : <Empty>보낼 할 일이 없습니다.</Empty>}
        </section>
        </div>
      </div>
    </div>
  );
}

export default function GoogleCalendarPage() { return <Loading><GoogleCalendar /></Loading>; }
