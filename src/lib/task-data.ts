import 'server-only';
import { readEmployees, readHolidays } from '@/lib/leave-data';
import { buildBoard, leaveNotices, type Notice, type Task } from '@/lib/tasks';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;

export async function readNotices(supabase: Client, today: string): Promise<Notice[]> {
  const year = Number(today.slice(0, 4));
  const [employees, holidays] = await Promise.all([
    readEmployees(supabase, today, `${year + 1}-12-31`), readHolidays(supabase, `${year}-01-01`, `${year + 2}-01-31`),
  ]);
  const off = new Set(holidays.map((h) => h.day));
  return employees.flatMap((e) => leaveNotices(e, today, off));
}

export async function readBoard(supabase: Client, today: string) {
  const [tasks, notices] = await Promise.all([
    supabase.from('tasks').select('id, source_key, employee_id, title, start_on, due_on, status, done_on, note').is('deleted_at', null)
      .order('due_on', { ascending: false }).limit(1000),
    readNotices(supabase, today),
  ]);
  if (tasks.error) throw new Error('할 일을 읽지 못했습니다.');
  return buildBoard(tasks.data as Task[], notices, today);
}
