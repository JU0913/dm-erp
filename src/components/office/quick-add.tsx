import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { menuGroups, allMenuItems } from '@/config/menu';
import { quickAdd } from '@/app/(app)/work/actions';
import { RISKS } from '@/lib/tasks';
import { QUICK_MENUS } from '@/lib/work';

/** 업무 이름과 마감만 적는 빠른 등록. */
export function QuickAdd({ today }: { today: string }) {
  const quick = new Set<string>(QUICK_MENUS);
  return (
    <div className="p-4">
      <SaveForm action={quickAdd} submitLabel="등록" clear>
        <input name="title" required maxLength={200} aria-label="업무 이름" placeholder="업무 이름 (예: 리프트 정기점검 예약)" className={input} />
        <div className="grid grid-cols-2 gap-2">
          <select name="menu" aria-label="분류" className={`${input} col-span-2`}>
            <option value="">할 일 (분류 없음)</option>
            {menuGroups.map((g) => { const list = allMenuItems.filter((s) => s.group?.id === g.id && quick.has(s.id)); return list.length > 0 && <optgroup key={g.id} label={g.label}>{list.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>; })}
          </select>
          <input name="due_on" type="date" required defaultValue={today} aria-label="마감일" className={input} />
          <select name="risk" defaultValue="보통" aria-label="위험도" className={input}>{RISKS.map((r) => <option key={r} value={r}>위험 {r}</option>)}</select>
        </div>
      </SaveForm>
    </div>
  );
}
