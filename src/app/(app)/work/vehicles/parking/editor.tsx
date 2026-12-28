'use client';

import { Printer } from 'lucide-react';
import { useState, useTransition } from 'react';
import { ParkingSheet } from '@/components/parking/sheet';
import { SaveForm } from '@/components/ui/save-form';
import { card, input, primaryButton } from '@/components/ui/styles';
import type { ActionState } from '@/lib/action-state';
import { COLUMNS, COMMON, compare, KINDS, monthText, sheets, VEHICLE_TYPES, type Column, type CommonKey, type Input, type Kind, type Vehicle } from '@/lib/parking';
import { saveRequest, saveVehicle } from './actions';

const label = 'block space-y-1.5 text-sm font-medium';
const NAMES: Record<string, string> = { '회사 차량': '법인차(회사 차량)', '직원 차량': '직원차', 주차등록: '주차등록', '': '구분을 정하지 않은 차' };

export function VehicleForm({ vehicle }: { vehicle?: Vehicle }) {
  return (
    <SaveForm action={saveVehicle} submitLabel={vehicle ? '저장' : '차량 추가'} compact clear={!vehicle}>
      {vehicle && <input type="hidden" name="id" value={vehicle.id} />}
      <select name="type" aria-label="구분" defaultValue={vehicle?.type ?? ''} className={input}><option value="">구분 고르기</option>{VEHICLE_TYPES.map((t) => <option key={t} value={t}>{NAMES[t]}</option>)}</select>
      <input name="no" required maxLength={20} aria-label="차량번호" placeholder="차량번호 (필수)" defaultValue={vehicle?.no} className={input} />
      <input name="driver" maxLength={50} aria-label="운전자" placeholder="운전자" defaultValue={vehicle?.driver} className={input} />
      <input name="unit" maxLength={50} aria-label="호수" placeholder="호수 (예: B100호)" defaultValue={vehicle?.unit} className={input} />
      <input name="model" maxLength={50} aria-label="차종" placeholder="차종" defaultValue={vehicle?.model} className={input} />
      <input name="mobile" maxLength={50} aria-label="이 차의 휴대폰번호" placeholder="휴대폰 (다를 때만)" defaultValue={vehicle?.mobile} className={input} />
    </SaveForm>
  );
}

export function ParkingEditor({ month, initial, vehicles, before, formId }: {
  month: string; initial: Input; vehicles: Vehicle[]; formId: string;
  /** 바로 앞에 저장한 달의 신청. */ before?: { month: string; vehicles: Pick<Vehicle, 'id' | 'no'>[] };
}) {
  const [form, setForm] = useState(initial);
  const [state, setState] = useState<ActionState>(null);
  const [blocked, setBlocked] = useState(false);
  const [editing, setEditing] = useState('');
  const [pending, start] = useTransition();
  const set = (patch: Partial<Input>) => { setForm((f) => ({ ...f, ...patch })); setState(null); };
  const chosen = vehicles.filter((v) => form.ids.includes(v.id));
  const toggle = (ids: string[], on: boolean) => set({ ids: vehicles.map((v) => v.id).filter((id) => (ids.includes(id) ? on : form.ids.includes(id))) });
  const groups = [...VEHICLE_TYPES, ''].map((type) => ({ type, list: vehicles.filter((v) => ((VEHICLE_TYPES as readonly string[]).includes(v.type) ? v.type : '') === type) })).filter((g) => g.list.length);
  const pages = sheets(chosen);
  const change = before && compare(before.vehicles, chosen);
  const address = `/print/parking?m=${month}`;
  const print = () => {
    // 저장이 끝난 뒤에 창을 열면 브라우저가 막으므로, 누른 순간에 빈 창을 먼저 연다.
    const tab = window.open('', '_blank');
    setBlocked(false);
    start(async () => {
      const result = await saveRequest(month, { ...form, ids: chosen.map((v) => v.id) }).catch((): ActionState => ({ ok: false, message: '저장하지 못했습니다. 다시 눌러 주세요.' }));
      setState(result);
      if (!result?.ok) tab?.close();
      else if (tab) tab.location.href = address;
      else setBlocked(true);
    });
  };
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <section aria-label="신청할 차량" className={card}>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">신청할 차량 {chosen.length}대</h2><span className="text-sm text-stone-600">한 장에 4대씩 {pages.length}장</span></div>
          {change && <p className="mt-1 text-sm text-stone-600">{monthText(before.month)}과 비교: {change.added.length || change.removed.length ? [change.added.length && `추가 ${change.added.join(', ')}`, change.removed.length && `빠짐 ${change.removed.join(', ')}`].filter(Boolean).join(' / ') : '같습니다'}</p>}
          {groups.map(({ type, list }) => {
            const ids = list.map((v) => v.id);
            const all = ids.every((id) => form.ids.includes(id));
            return (
              <fieldset key={type} className="mt-4">
                <legend className="flex w-full items-center justify-between text-sm font-semibold"><span>{NAMES[type]} {list.length}대</span><button type="button" onClick={() => toggle(ids, !all)} className="min-h-9 px-1 font-normal text-orange-700 underline">{all ? '모두 빼기' : '모두 고르기'}</button></legend>
                <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                  {list.map((v) => (
                    <li key={v.id} className="px-3">
                      <div className="flex items-center gap-2">
                        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                          <input type="checkbox" checked={form.ids.includes(v.id)} onChange={(e) => toggle([v.id], e.target.checked)} className="size-5 shrink-0 accent-orange-600" />
                          <strong className="shrink-0 font-semibold tabular-nums">{v.no}</strong>
                          <span className="min-w-0 truncate text-stone-600">{[v.driver, v.unit, v.model].filter(Boolean).join(' · ') || '내용 없음'}</span>
                        </label>
                        <button type="button" aria-expanded={editing === v.id} onClick={() => setEditing(editing === v.id ? '' : v.id)} className="min-h-10 shrink-0 px-1 text-sm text-stone-600 hover:underline">{editing === v.id ? '닫기' : '고치기'}</button>
                      </div>
                      {editing === v.id && <div className="pb-3"><VehicleForm key={JSON.stringify(v)} vehicle={v} /></div>}
                    </li>
                  ))}
                </ul>
              </fieldset>
            );
          })}
          {!vehicles.length && <p className="mt-3 text-sm text-stone-600">등록한 차량이 없습니다. 아래에서 차량을 넣어 주세요.</p>}
        </section>
        <section aria-label="신청서에 적을 내용" className={`${card} space-y-4`}>
          <h2 className="font-semibold">신청서에 적을 내용</h2>
          <fieldset><legend className="mb-1 text-sm font-medium">찍을 칸</legend>
            <div className="flex flex-wrap gap-x-4">{(Object.keys(COLUMNS) as Column[]).map((c) => <label key={c} className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={form.columns.includes(c)} onChange={(e) => set({ columns: e.target.checked ? [...form.columns, c] : form.columns.filter((x) => x !== c) })} className="size-4 accent-orange-600" />{COLUMNS[c]}</label>)}</div>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={form.firstOnly} onChange={(e) => set({ firstOnly: e.target.checked })} className="size-4 accent-orange-600" />상호·전화번호·휴대폰번호는 첫 줄에만 적기</label>
          </fieldset>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={label}><span>신청 구분</span><select value={form.kind} onChange={(e) => set({ kind: e.target.value as Kind })} className={input}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={label}><span>신청일</span><input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} className={input} /></label>
            {(Object.keys(COMMON) as CommonKey[]).map((k) => <label key={k} className={label}><span>{COMMON[k]}</span><input value={form[k]} maxLength={60} onChange={(e) => set({ [k]: e.target.value })} className={input} /></label>)}
          </div>
          <p className="text-xs text-stone-500">한 번 저장하면 다음 달에도 그대로 나옵니다.</p>
        </section>
      </div>
      <section aria-label="미리보기" className={`${card} space-y-3 lg:sticky lg:top-20`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">미리보기</h2><button type="button" disabled={pending || !chosen.length} onClick={print} className={primaryButton}><Printer aria-hidden className="size-4" />{pending ? '저장 중…' : '저장하고 인쇄'}</button></div>
        {state && <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.message}</p>}
        {blocked && <p className="text-sm"><a href={address} target="_blank" className="font-medium text-orange-700 underline">인쇄 화면 열기</a></p>}
        <div className="space-y-3 lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto">{pages.map((p, i) => <div key={i} className="border border-stone-300"><ParkingSheet formId={formId} request={{ ...form, vehicles: chosen }} vehicles={p} label={`신청서 ${i + 1}장`} /></div>)}</div>
      </section>
    </div>
  );
}
