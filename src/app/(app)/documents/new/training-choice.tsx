import Link from 'next/link';
import { listBox, ListLink } from '@/components/ui/split-view';
import { secondaryButton } from '@/components/ui/styles';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { heldText, sessionHref, TRAINING_START, yearPlan } from '@/lib/training';
import { readTraining } from '@/lib/training-data';

const RECENT = 10;
const UPCOMING = 8;

/** 교육일지는 교육 기록이나 연간 일정에서 만들어야 내용이 채워지므로, 먼저 어느 교육인지 고르게 한다. */
export async function TrainingChoice() {
  const today = todayInSeoul();
  const data = await readTraining(await createClient());
  const byId = new Map(data.courses.map((c) => [c.id, c]));
  const year = Math.max(Number(TRAINING_START.slice(0, 4)), Number(today.slice(0, 4)));
  const upcoming = yearPlan({ ...data, year, today }).filter((i) => i.slot && i.state !== '안 함').slice(0, UPCOMING);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">어떤 교육의 일지를 만들까요?</h1>
        <p className="mt-1 text-sm text-stone-600">고르면 정해 둔 날짜, 시간, 장소, 강사, 참석자가 채워집니다.</p>
      </div>
      {data.sessions.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">적어 둔 교육 기록</h2>
          <ul className={listBox}>
            {data.sessions.slice(0, RECENT).map((s) => <ListLink key={s.id} href={`/documents/new?training=${s.id}`} selected={false} title={byId.get(s.course_id)!.name} sub={heldText(s)} badge={s.status === 'planned' ? '예정' : `${s.attendees.length}명`} />)}
          </ul>
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">연간 일정에서</h2>
          <ul className={listBox}>
            {upcoming.map((i) => <ListLink key={`${i.course.id}-${i.slot}`} href={sessionHref(i.course, i.slot!)} selected={false} title={i.course.name} note={i.detail} sub={`${i.month}월 · ${i.when}`} />)}
          </ul>
        </section>
      )}
      <Link href="/documents/new?template=training_log&blank" className={secondaryButton}>빈 양식에 직접 쓰기</Link>
    </div>
  );
}
