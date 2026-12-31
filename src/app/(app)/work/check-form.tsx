'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { sectionTitle } from '@/components/ui/board';
import { Fields } from '@/components/ui/fields';
import { MaskFileInput } from '@/components/ui/mask-file';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { CHECK_GROUPS, CHECK_KEYS, checkDef, type CheckKey } from '@/config/checks';
import { newCheckHref } from '@/lib/checks';
import { addMonths } from '@/lib/dates';
import { RISK_GUIDE, RISKS } from '@/lib/tasks';
import type { WorkData, WorkRecord } from '@/lib/work';
import type { Candidate } from '@/lib/checkup';
import { saveCheck } from './check-actions';
import { RosterField } from './roster-field';

const label = 'block space-y-1.5 text-sm font-medium';
const Need = () => <span className="text-red-700"> (필수)</span>;
type Option = { id: string; name: string };

/**
 * 점검·검사 한 건. 앞으로 할 검사를 예정으로 넣거나, 마친 검사를 결과와 증빙까지 한 번에 적는다.
 * 항목을 바꾸면 그 항목이 있는 메뉴의 등록 화면으로 옮겨 가고 칸도 달라진다.
 */
export function CheckForm({ check, record, values, due, mode: first, today, files, equipment, people, roster }: {
  check: CheckKey; record?: WorkRecord; values: WorkData; due?: string; mode: 'plan' | 'did'; today: string; /** 이미 올린 파일 수 */ files: number; equipment: Option[]; people: Option[]; /** 건강진단에서 고를 직원. */ roster?: Candidate[];
}) {
  const router = useRouter();
  const def = checkDef(check);
  const [mode, setMode] = useState(first);
  const [day, setDay] = useState(today);
  const [cycle, setCycle] = useState(String(values.cycle ?? ''));
  const [next, setNext] = useState<string | null>(null); // 손으로 고치기 전에는 주기로 계산한다
  const did = mode === 'did';
  const months = Number(cycle);
  const suggested = day && months > 0 && months <= 120 ? addMonths(day, months) : '';
  const hasCycle = def.fields.some((f) => f.key === 'cycle');
  // 예정으로 넣을 때는 결과처럼 마친 뒤에야 아는 칸을 묻지 않는다.
  const shown = def.fields.filter((f) => !['on', 'cycle', ...(roster ? ['people', 'result', 'left'] : [])].includes(f.key) && (did || !['result', 'hazard', 'number', 'reported_on', 'left', 'waste'].includes(f.key)));
  const wide = shown.filter((f) => f.type === 'textarea');
  const small = shown.filter((f) => f.type !== 'textarea');
  return (
    <SaveForm action={saveCheck} submitLabel={did ? '실시 기록 저장' : '예정으로 저장'} sticky>
      <input type="hidden" name="check" value={check} />
      <input type="hidden" name="mode" value={mode} />
      {record && <input type="hidden" name="id" value={record.id} />}
      <label className={label}><span>점검·검사 항목</span>
        <select data-no-draft value={check} disabled={Boolean(record)} onChange={(e) => router.replace(newCheckHref(e.target.value as CheckKey))} className={input}>
          {CHECK_GROUPS.map((g) => <optgroup key={g.key} label={g.label}>{CHECK_KEYS.filter((k) => checkDef(k).group === g.key).map((k) => <option key={k} value={k}>{checkDef(k).label}</option>)}</optgroup>)}
        </select>
      </label>
      <div role="group" aria-label="무엇을 적나요" className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 text-sm">
        {([['plan', '예정 넣기'], ['did', '마친 검사 기록']] as const).map(([m, name]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-9 rounded-lg ${mode === m ? 'bg-white font-semibold text-orange-800 shadow-sm' : 'text-stone-600'}`}>{name}</button>)}
      </div>
      <label className={label}><span>{def.title}<Need /></span><input name="title" required maxLength={200} defaultValue={record?.title ?? (typeof values.title === 'string' ? values.title : def.preset)} className={input} /></label>
      <div className="@container"><div className="grid gap-4 @sm:grid-cols-2">
        <label className={label}><span>{did ? '예정했던 날' : '검사 예정일'}{!did && <Need />}</span><input name="due_on" type="date" required={!did} defaultValue={record?.due_on ?? due ?? ''} className={input} /></label>
        {did && <label className={label}><span>실시한 날<Need /></span><input name="done_on" type="date" required max={today} value={day} onChange={(e) => setDay(e.target.value)} className={input} /></label>}
        {def.equipment && equipment.length > 0 && (
          <label className={label}><span>설비</span><select name="equipment_id" defaultValue={record?.equipment_id ?? String(values.equipment_id ?? '')} className={input}><option value="">고르지 않음</option>{equipment.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        )}
        <Fields fields={small} values={values} />
        {hasCycle && <label className={label}><span>주기(개월)</span><input name="cycle" inputMode="numeric" value={cycle} onChange={(e) => setCycle(e.target.value.replace(/\D/g, ''))} placeholder="예: 6, 12, 24" className={input} /></label>}
        {did && <label className={label}><span>다음 검사 예정일</span><input name="next_due" type="date" value={next ?? suggested} onChange={(e) => setNext(e.target.value)} className={input} /></label>}
      </div></div>
      {did && <p className="text-sm text-stone-500">다음 예정일을 적으면 같은 내용으로 다음 검사가 할 일에 저절로 만들어집니다.{!cycle && hasCycle && ' 주기나 날짜는 성적서에 적힌 대로 적으세요.'}</p>}
      <Fields fields={wide} values={values} />
      {roster && <RosterField list={roster} today={today} did={did} general={check === 'general'} />}
      {did && (
        <fieldset className="space-y-3 rounded-xl border border-stone-200 p-3.5">
          <legend className="px-1 text-sm font-medium">증빙<Need /> <span className="font-normal text-stone-500">셋 중 하나만 있으면 됩니다{files > 0 && ` · 이미 올린 파일 ${files}개`}</span></legend>
          <MaskFileInput label="결과보고서·성적서 파일 (PDF나 사진, 20MB까지)" required={false} />
          <label className={label}><span>종이 보관 위치</span><input name="paper_place" maxLength={200} defaultValue={record?.paper_place} placeholder="예: 안전 서류철 3번" className={input} /></label>
          <label className={label}><span>직접 확인한 내용</span><input name="evidence_note" maxLength={500} placeholder="예: 그린링크 화면에서 전송 정상 확인" className={input} /></label>
        </fieldset>
      )}
      <details className="text-sm"><summary className={`${sectionTitle} mb-0 min-h-9 cursor-pointer py-2`}>담당·위험도·특이사항</summary>
        <div className="space-y-4 pt-2">
          <label className={label}><span>담당</span><select name="owner_id" defaultValue={record?.owner_id ?? String(values.owner_id ?? '')} className={input}><option value="">정하지 않음</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className={label}><span>위험도 (늦었을 때의 피해)</span><select name="risk" defaultValue={record?.risk ?? '높음'} className={input}>{RISKS.map((r) => <option key={r} value={r}>{r}: {RISK_GUIDE[r]}</option>)}</select></label>
          <label className={label}><span>특이사항</span><textarea name="note" rows={2} maxLength={2000} defaultValue={record?.note} className={`${input} py-2.5`} /></label>
        </div>
      </details>
    </SaveForm>
  );
}
