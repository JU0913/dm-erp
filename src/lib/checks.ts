// 점검·검사를 항목과 대상별로 묶어 예정일, 실시일, 결과, 증빙, 차기 검사일을 한 줄로 만든다.
import { CHECK_KEYS, checkDef, type CheckGroup, type CheckKey } from '@/config/checks';
import { registerPath, REGISTERS, type Register } from '@/config/registers';
import { checkOf, isClosed, workHref, type WorkRecord } from '@/lib/work';

export type CheckRow = {
  key: string; check: CheckKey; label: string; group: CheckGroup; title: string;
  planned: string | null; done: string | null; result: string; evidence: string; next: string | null;
  /** 끝난 기록과 다음 차례. */
  last?: WorkRecord; open?: WorkRecord; href: string; hidden?: boolean;
};
export const newCheckHref = (check: CheckKey) => `${registerPath(checkDef(check).menu)}?new&check=${check}`;
const BAD = new Set(['조치 필요', '불합격', '기준 넘음', '일부 남음']);
export const isBad = (row: Pick<CheckRow, 'result'>) => BAD.has(row.result);

export function checkRows(records: WorkRecord[], files: { record_id: string }[], canSee: (menu: string) => boolean = () => true): CheckRow[] {
  const count = new Map<string, number>();
  for (const f of files) count.set(f.record_id, (count.get(f.record_id) ?? 0) + 1);
  const groups = new Map<string, WorkRecord[]>();
  for (const r of records) {
    const check = checkOf(r);
    if (check) { const key = `${check}|${r.equipment_id ?? r.title}`; groups.set(key, [...(groups.get(key) ?? []), r]); }
  }
  return CHECK_KEYS.flatMap((check): CheckRow[] => {
    const { label, group, menu } = checkDef(check);
    const base = { check, label, group };
    if (!canSee(menu)) return [{ ...base, key: check, title: '지정받은 사람만 볼 수 있습니다', planned: null, done: null, result: '', evidence: '', next: null, href: registerPath(menu), hidden: true }];
    const mine = [...groups].filter(([k]) => k.startsWith(`${check}|`));
    if (!mine.length) return [{ ...base, key: check, title: '아직 등록하지 않았습니다', planned: null, done: null, result: '', evidence: '', next: null, href: newCheckHref(check) }];
    return mine.map(([key, list]) => {
      const last = list.filter((r) => r.status === '완료').sort((a, b) => b.done_on!.localeCompare(a.done_on!))[0];
      const open = list.filter((r) => !isClosed(r)).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9'))[0];
      const n = last ? count.get(last.id) ?? 0 : 0;
      return {
        ...base, key, title: (open ?? last!).title, planned: last ? last.due_on : open.due_on, done: last?.done_on ?? null, result: String(last?.data.result ?? ''),
        evidence: !last ? '' : n ? `파일 ${n}개` : last.evidence === '종이 서류' ? last.paper_place : last.evidence ?? '', next: last ? open?.due_on ?? null : open.due_on,
        last, open, href: open ? `${workHref(open)}&done` : workHref(last!),
      };
    }).sort((a, b) => (a.next ?? '9').localeCompare(b.next ?? '9'));
  });
}
export const isLegalCheck = (check: CheckKey) => Boolean((REGISTERS[checkDef(check).menu] as Register).legal);
