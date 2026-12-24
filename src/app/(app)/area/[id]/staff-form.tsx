'use client';

import { useActionState } from 'react';
import { input, secondaryButton } from '@/components/ui/styles';
import { saveRepairStaff } from '../actions';

/** 필요한 자격인력 수. 직원 수나 정비업 종류가 바뀌면 고친다. */
export function StaffForm({ value }: { value: number }) {
  const [state, action, pending] = useActionState(saveRepairStaff, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-2"><span className="text-stone-600">필요한 자격인력</span><input key={value} name="value" type="number" min={0} max={100} defaultValue={value} className={`${input} !w-20 text-right`} />명</label>
      <button disabled={pending} className={secondaryButton}>바꾸기</button>
      {state && <span role={state.ok ? 'status' : 'alert'} className={state.ok ? 'text-green-700' : 'text-red-700'}>{state.message}</span>}
    </form>
  );
}
