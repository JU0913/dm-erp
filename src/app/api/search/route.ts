// 전체 검색의 자료 쪽. 메뉴는 화면에서 바로 찾고, 여기서는 직원·문서·할 일을 찾는다.
// 로그인한 사람의 권한(RLS)으로 읽으므로 볼 수 없는 자료는 나오지 않는다. 검색어는 주소에 남지 않게 POST로 받는다.
import type { SearchHit } from '@/config/search';
import { requireUser } from '@/lib/auth';
import { STATUS_LABEL } from '@/lib/documents';
import { todayInSeoul } from '@/lib/effective';
import { likePattern, matchHits, MAX_QUERY, searchTokens } from '@/lib/search';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { itemHref, whenText } from '@/lib/tasks';
import { showValue, workHref, type WorkRecord } from '@/lib/work';
import { readWork } from '@/lib/work-data';
import { findRegister } from '@/config/registers';

const PER_KIND = 6;

export async function POST(request: Request) {
  const user = await requireUser();
  const body: unknown = await request.json().catch(() => null);
  const query = typeof body === 'object' && body && 'q' in body && typeof body.q === 'string' ? body.q.slice(0, MAX_QUERY) : '';
  const tokens = searchTokens(query);
  if (!tokens.length) return Response.json({ hits: [] });

  const supabase = await createClient();
  const isAdmin = user.role === 'admin';
  const longest = likePattern(tokens.reduce((a, b) => (b.length > a.length ? b : a)));
  const documents = (column: 'title' | 'doc_no') => supabase.from('documents').select('id, title, doc_no, status, issued_on').is('deleted_at', null)
    .ilike(column, longest).order('issued_on', { ascending: false }).limit(50);
  const work: WorkRecord[] = isAdmin ? await readWork(supabase) : [];
  const [employees, templates, byTitle, byNumber, board] = await Promise.all([
    supabase.from('employees').select('id, name, department, position, left_on').is('deleted_at', null).order('name').limit(1000),
    supabase.from('document_templates').select('key, name, category').eq('is_active', true).is('deleted_at', null).order('sort'),
    documents('title'), documents('doc_no'),
    isAdmin ? readBoard(supabase, todayInSeoul(), work) : null,
  ]);
  const failed = [employees, templates, byTitle, byNumber].some((r) => r.error);
  if (failed) return Response.json({ error: '검색하지 못했습니다.' }, { status: 500 });

  const people = (employees.data ?? []).flatMap((e): SearchHit[] => {
    const sub = [e.department, e.position, e.left_on && '퇴직'].filter(Boolean).join(' · ') || undefined;
    return [
      { kind: '직원', label: e.name, sub, href: `/hr/employees?id=${e.id}`, words: '직원 정보' },
      { kind: '직원', label: `${e.name} 남은 연차`, sub, href: `/hr/leave/balance?id=${e.id}`, words: '휴가 월차' },
    ];
  });
  const files = [...new Map([...(byTitle.data ?? []), ...(byNumber.data ?? [])].map((d) => [d.id, d])).values()].map((d): SearchHit => ({
    kind: '문서', label: d.title, sub: [d.doc_no, STATUS_LABEL[d.status as keyof typeof STATUS_LABEL], d.issued_on].filter(Boolean).join(' · '), href: `/documents?id=${d.id}`,
  }));
  const forms = (templates.data ?? []).map((t): SearchHit => ({ kind: '문서 작성', label: `${t.name} 작성`, sub: t.category, href: `/documents/new?template=${t.key}`, words: '양식 만들기 발급' }));
  const tasks = board ? [...board.overdue, ...board.now, ...board.soon, ...board.later, ...board.closed].filter((i) => !i.menu).map((i): SearchHit => ({
    kind: '할 일', label: i.title, sub: i.task && i.task.status !== 'open' ? '처리함' : whenText(i), href: itemHref(i), words: i.task?.note,
  })) : [];
  const records = work.map((r): SearchHit => {
    const register = findRegister(r.menu)!;
    return { kind: '관리대장', label: r.title, sub: [register.label, r.status, r.due_on].filter(Boolean).join(' · '), href: workHref(r), words: [r.note, r.paper_place, ...register.fields.map((f) => showValue(f, r.data[f.key]))].join(' ') };
  });
  return Response.json({ hits: [records, people, files, forms, tasks].flatMap((hits) => matchHits(hits, query, PER_KIND)) });
}
