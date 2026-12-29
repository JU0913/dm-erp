// ERP를 켜 둔 동안 화면이 부른다. 자동으로 맞추기를 켜지 않았으면 아무것도 하지 않는다.
import { requireUser } from '@/lib/auth';
import { syncCalendar } from '@/lib/calendar-sync';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return Response.json({ changed: false }, { status: 403 });
  const user = await requireUser();
  if (user.role !== 'admin') return Response.json({ changed: false }, { status: 403 });
  const { changed } = await syncCalendar(await createClient(), user.id, todayInSeoul());
  return Response.json({ changed }, { headers: { 'cache-control': 'private, no-store' } });
}
