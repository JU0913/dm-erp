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
import { readEvents } from '@/lib/google-calendar-send';
import { createClient } from '@/lib/supabase/server';
import { connectCalendar, disconnectCalendar, sendCalendar } from './actions';
import { CopyCode } from './copy-code';

export const metadata: Metadata = { title: '구글 캘린더로 보내기 | 디엠 ERP' };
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

async function GoogleCalendar() {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const supabase = await createClient();
  const [events, { data: link, error }] = await Promise.all([
    readEvents(supabase, todayInSeoul()), supabase.from('calendar_links').select('id, sent_at, sent_count').is('deleted_at', null).maybeSingle(),
  ]);
  if (error) throw new Error('구글 캘린더 연결을 읽지 못했습니다.');
  return (
    <div>
      <PageHead title="구글 캘린더로 보내기" sub="할 일의 마감일과 일정을 휴대폰 캘린더에서 보고 알림을 받습니다." actions={<Link href="/tasks" className={secondaryButton}>할 일·일정으로</Link>} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {link ? (
          <section aria-label="보내기" className={`${card} space-y-4`}>
            <h2 className="font-semibold">연결되어 있습니다</h2>
            <p className="text-sm text-stone-600">{link.sent_at ? `마지막으로 보낸 때: ${sentText(link.sent_at)} (${link.sent_count}건)` : '아직 보낸 적이 없습니다.'}</p>
            <ConfirmButton key={link.id} action={sendCalendar} id={link.id} tone="primary" label={`${events.length}건 보내기`} question="오른쪽(휴대폰에서는 아래) 목록을 구글 캘린더로 보낼까요?" />
            <ul className="list-disc space-y-1 pl-5 text-sm text-stone-600">
              <li>자동으로 보내지 않습니다. 할 일이 바뀌면 다시 눌러 주세요. 처음에는 몇 분 걸릴 수 있습니다.</li>
              <li>다시 보내면 새 일은 넣고, 처리했거나 날짜가 바뀐 일은 캘린더에서 지웁니다.</li>
              <li>할 일은 마감 일주일 전과 하루 전 오전 9시에, 시각이 있는 일정은 하루 전과 한 시간 전에 알립니다.</li>
              <li>캘린더에서 고치거나 지워도 ERP는 바뀌지 않습니다. 처리 기록은 ERP에서 하세요.</li>
            </ul>
            <details className="text-sm"><summary className="cursor-pointer py-2 text-stone-600">연결 지우기</summary><div className="space-y-2 pt-1"><p className="text-stone-600">이미 보낸 일정은 구글 캘린더에 남습니다. 필요 없으면 구글 캘린더에서 &lsquo;{CALENDAR_NAME}&rsquo;을 지우세요.</p><ConfirmButton action={disconnectCalendar} id={link.id} label="연결 지우기" question="구글 캘린더 연결을 지울까요?" /></div></details>
          </section>
        ) : <Guide />}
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
  );
}

export default function GoogleCalendarPage() { return <Loading><GoogleCalendar /></Loading>; }
