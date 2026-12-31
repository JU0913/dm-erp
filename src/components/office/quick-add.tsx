import { DueField } from '@/components/office/due-field';
import { MenuSelect } from '@/components/office/menu-select';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { quickAdd } from '@/app/(app)/work/actions';
import { RISKS } from '@/lib/tasks';

const field = `${input} fit:min-h-9`;
/** 업무 이름과 마감만 적는 빠른 등록. 이름을 보고 들어갈 목록을 고른다. */
export function QuickAdd({ today, off }: { today: string; off: string[] }) {
  return (
    <div className="p-4 fit:p-3">
      <SaveForm action={quickAdd} submitLabel="등록" clear compact>
        <input name="title" required maxLength={200} aria-label="업무 이름" placeholder="업무 이름 (예: 리프트 정기점검 예약)" className={`${field} col-span-full`} />
        <MenuSelect className={field} empty="할 일 (목록 없음)" />
        <select name="risk" defaultValue="보통" aria-label="위험도" className={field}>{RISKS.map((r) => <option key={r} value={r}>위험 {r}</option>)}</select>
        <DueField label="마감일" today={today} off={off} className={field} value={today} />
      </SaveForm>
    </div>
  );
}
