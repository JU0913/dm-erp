'use client';

import { useState } from 'react';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { ABSENCES, CLAIMS, type Accident } from '@/lib/accidents';
import { saveAccident } from './actions';

const label = 'block space-y-1.5 text-sm font-medium';
const required = <span className="text-red-700"> (필수)</span>;
const area = `${input} py-2.5`;
const OTHER = 'other';

export function AccidentForm({ accident: a, employees, today }: { accident?: Accident; employees: { id: string; name: string; info: string }[]; today: string }) {
  const [who, setWho] = useState(a ? a.employee_id ?? OTHER : '');
  const date = (name: 'applied_on' | 'decided_on' | 'reported_on', title: string) => (
    <label className={label}><span>{title}</span><input name={name} type="date" max={today} defaultValue={a?.[name] ?? ''} className={input} /></label>
  );
  return (
    <SaveForm action={saveAccident} submitLabel="저장" sticky>
      {a && <input type="hidden" name="id" value={a.id} />}
      <input type="hidden" name="employee_id" value={who === OTHER ? '' : who} />
      <label className={label}><span>다친 사람{required}</span>
        <select required value={who} onChange={(e) => setWho(e.target.value)} className={input}>
          <option value="">고르세요</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}{e.info && ` (${e.info})`}</option>)}
          <option value={OTHER}>명단에 없는 사람</option>
        </select>
      </label>
      {who === OTHER && <label className={label}><span>이름{required}</span><input name="victim" required maxLength={50} defaultValue={a?.victim} className={input} /></label>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}><span>사고가 난 날{required}</span><input name="occurred_on" type="date" required max={today} defaultValue={a?.occurred_on} className={input} /></label>
        <label className={label}><span>시각</span><input name="occurred_time" type="time" defaultValue={a?.occurred_time?.slice(0, 5)} className={input} /></label>
      </div>
      <label className={label}><span>장소</span><input name="place" maxLength={100} defaultValue={a?.place} placeholder="예: 정비동 리프트 앞" className={input} /></label>
      <label className={label}><span>사고 내용{required}</span><textarea name="description" required rows={3} maxLength={2000} defaultValue={a?.description} placeholder="무엇을 하다가 어떻게 다쳤는지" className={area} /></label>
      <label className={label}><span>다친 곳과 정도</span><input name="injury" maxLength={200} defaultValue={a?.injury} className={input} /></label>
      <label className={label}><span>원인</span><textarea name="cause" rows={2} maxLength={2000} defaultValue={a?.cause} className={area} /></label>
      <label className={label}><span>재발방지 대책</span><textarea name="prevention" rows={2} maxLength={2000} defaultValue={a?.prevention} placeholder="예: 작업 순서 변경, 보호구 지급, 교육" className={area} /></label>
      <fieldset className="space-y-4 rounded-xl border border-stone-200 px-4 pb-4 pt-2">
        <legend className="px-1 text-sm font-semibold">휴업과 신고</legend>
        <label className={label}><span>병원 소견으로 쉬어야 하는 기간</span>
          <select name="absence" defaultValue={a?.absence ?? ABSENCES[0]} className={input}>{ABSENCES.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <p className="text-sm text-stone-500">3일 이상이거나 확인 중이면 산업재해조사표 제출 기한이 할 일에 나옵니다. 조사표를 낸 날을 적으면 사라집니다.</p>
        {date('reported_on', '산업재해조사표 낸 날')}
        <label className={label}><span>실제로 쉰 날수</span><input name="rest_days" inputMode="numeric" defaultValue={a?.rest_days ?? ''} className={input} /></label>
        <label className={label}><span>산재 신청 결과</span>
          <select name="claim" defaultValue={a?.claim ?? CLAIMS[0]} className={input}>{CLAIMS.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{date('applied_on', '산재 신청한 날')}{date('decided_on', '승인·불승인된 날')}</div>
        <p className="text-sm text-stone-500">불승인만 산재 건수에서 뺍니다. 나머지는 다음 해 교육시간 감면을 막습니다.</p>
      </fieldset>
      <label className={label}><span>서류 보관 위치</span><input name="evidence" maxLength={200} defaultValue={a?.evidence} placeholder="예: 07_산업안전보건 폴더" className={input} /></label>
      <label className={label}><span>메모</span><textarea name="note" rows={2} maxLength={1000} defaultValue={a?.note} className={area} /></label>
      <p className="text-sm text-stone-500">주민등록번호는 적지 마세요. 저장되지 않습니다.</p>
    </SaveForm>
  );
}
