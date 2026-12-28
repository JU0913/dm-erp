'use client';

import { Plus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveForm } from '@/components/ui/save-form';
import { input, secondaryButton } from '@/components/ui/styles';
import { DUTY_LEVELS, type Duty } from '@/config/safety';
import type { ActionState } from '@/lib/action-state';
import type { OrgDoc } from '@/lib/safety';
import { saveOrg } from '../doc-actions';

const small = `${input} !min-h-10 !px-2.5`;
const COLUMNS = [['ceo', '대표이사'], ['officer', '실무담당자'], ['supervisor', '관리감독자'], ['staff', '직원']] as const;
export function OrgForm({ doc, staff, teams }: { doc: OrgDoc; staff: { id: string; name: string }[]; teams: { department: string; head: string; duty: string }[] }) {
  const router = useRouter();
  const [duties, setDuties] = useState(() => doc.duties.map((d, id) => ({ ...d, id })));
  const pick = (name: string, value: string, label: string) => <select name={name} defaultValue={value} aria-label={label} className={small}><option value="">정하지 않음</option>{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
  const save = async (prev: ActionState, form: FormData) => { const result = await saveOrg(prev, form); if (result?.ok) router.push('/safety/org'); return result; };
  return (
    <SaveForm action={save} submitLabel="저장" sticky>
      <label className="block max-w-sm space-y-1.5 text-sm font-medium"><span>안전보건 실무담당자</span>{pick('officer', doc.officer, '안전보건 실무담당자')}</label>
      <fieldset className="space-y-2 text-sm"><legend className="mb-1 font-semibold">부서별 관리감독자</legend>
        <p className="text-stone-600">비워 두면 교육대상·기준에서 관리감독자로 지정한 사람이 나옵니다.</p>
        {teams.map((t) => <div key={t.department} className="grid items-center gap-2 sm:grid-cols-[7rem_12rem_1fr]"><input type="hidden" name="department" value={t.department} /><strong>{t.department}</strong>{pick('head', t.head, `${t.department} 관리감독자`)}<input name="head_duty" defaultValue={t.duty} maxLength={100} aria-label={`${t.department} 맡은 일`} placeholder="맡은 일. 예: 용접·리프트 작업 감독" className={small} /></div>)}
      </fieldset>
      <fieldset className="space-y-2 text-sm"><legend className="mb-1 font-semibold">업무분장</legend>
        {duties.map((d) => (
          <div key={d.id} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-stone-200 p-2.5 sm:grid-cols-[1.5fr_repeat(4,5.5rem)_1.2fr_auto]">
            <label className="col-span-2 space-y-1 sm:col-span-1"><span className="text-xs text-stone-600">업무</span><input name="task" required defaultValue={d.task} maxLength={60} className={small} /></label>
            {COLUMNS.map(([key, name]) => <label key={key} className="space-y-1"><span className="text-xs text-stone-600">{name}</span><select name={key} defaultValue={d[key]} className={small}>{DUTY_LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>)}
            <label className="space-y-1"><span className="text-xs text-stone-600">하는 때</span><input name="when" defaultValue={d.when} maxLength={60} className={small} /></label>
            <button type="button" disabled={duties.length === 1} onClick={() => setDuties(duties.filter((x) => x.id !== d.id))} aria-label={`${d.task || '새 업무'} 빼기`} className="grid size-10 place-items-center justify-self-end rounded-xl hover:bg-stone-100 disabled:opacity-40"><X aria-hidden className="size-4" /></button>
          </div>))}
        <button type="button" onClick={() => setDuties([...duties, { task: '', ceo: '-', officer: '-', supervisor: '-', staff: '-', when: '', id: Date.now() } satisfies Duty & { id: number }])} className={secondaryButton}><Plus aria-hidden className="size-4" />업무 더하기</button>
      </fieldset>
    </SaveForm>
  );
}
