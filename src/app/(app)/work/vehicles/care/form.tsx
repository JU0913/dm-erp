'use client';

import { useState } from 'react';
import { MaskFileInput } from '@/components/ui/mask-file';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { CARE_TYPES } from '@/config/cars';
import { NEXT, type CareType } from '@/lib/cars';
import { saveCare } from './actions';

const label = 'block space-y-1 text-sm font-medium';
export function CareForm({ car, today, type: first, title, next }: { car: string; today: string; type: CareType; title: string; next: string }) {
  const [type, setType] = useState<CareType>(first);
  return (
    <SaveForm action={saveCare} submitLabel="저장">
      <input type="hidden" name="car" value={car} />
      <fieldset><legend className="sr-only">구분</legend><div className="flex flex-wrap gap-2">
        {CARE_TYPES.map((t) => <label key={t} className={`inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3 text-sm has-focus-visible:outline-2 ${t === type ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300 hover:bg-stone-50'}`}><input type="radio" name="type" value={t} checked={t === type} onChange={() => setType(t)} className="sr-only" />{t}</label>)}
      </div></fieldset>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className={label}><span>한 날</span><input name="on" type="date" max={today} defaultValue={next ? '' : today} className={input} /></label>
        <label className={label}><span>{NEXT[type].label}</span><input name="next" type="date" defaultValue={next} className={input} /></label>
        <label className={label}><span>금액(원)</span><input name="amount" inputMode="numeric" className={input} /></label>
        <label className={label}><span>주행거리(km)</span><input name="km" inputMode="numeric" className={input} /></label>
        <label className={`${label} col-span-2`}><span>{type === '보험 가입·갱신' ? '보험사' : '업체'}</span><input name="partner" maxLength={200} className={input} /></label>
        <label className={`${label} col-span-2`}><span>내용</span><input name="title" maxLength={150} defaultValue={title} placeholder={type} className={input} /></label>
      </div>
      <details className="text-sm"><summary className="min-h-9 cursor-pointer py-1.5 font-medium text-orange-700">영수증·증권 파일과 메모 넣기</summary>
        <div className="space-y-3 pt-2"><MaskFileInput label="PDF나 사진 (20MB까지)" required={false} /><label className={label}><span>메모</span><textarea name="note" rows={2} maxLength={2000} className={`${input} py-2`} /></label></div></details>
      <p className="text-xs text-stone-500">다음 날짜를 적으면 30일 전부터 할 일과 달력에 나옵니다. 한 날을 비우고 다음 날짜만 적어도 됩니다.</p>
    </SaveForm>
  );
}
