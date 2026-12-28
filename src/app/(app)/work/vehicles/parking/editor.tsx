'use client';

import { Printer } from 'lucide-react';
import { startTransition, useActionState, useState, useTransition } from 'react';
import { ParkingSheet } from '@/components/parking/sheet';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { card, input, primaryButton } from '@/components/ui/styles';
import type { ActionState } from '@/lib/action-state';
import { COLUMNS, COMMON, compare, KINDS, monthText, sheets, tally, UNIT_ORDER, VEHICLE_TYPES, won, type Column, type CommonKey, type Input, type Kind, type Unit, type Vehicle } from '@/lib/parking';
import { deleteUnit, pasteUnits, saveRequest, saveUnit, saveVehicle, uploadForm } from './actions';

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

/** 파일을 고르면 바로 올라간다. */
export function UploadButton({ text }: { text: string }) {
  const [state, dispatch, pending] = useActionState(uploadForm, null);
  return (
    <div className="space-y-2">
      <label className={`${primaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange-700 ${pending ? 'pointer-events-none opacity-60' : ''}`}>{pending ? '올리는 중…' : text}
        <input type="file" accept=".png,.jpg,.jpeg" disabled={pending} className="sr-only" onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const data = new FormData();
          data.set('file', file);
          e.target.value = '';
          startTransition(() => dispatch(data));
        }} />
      </label>
      {state && <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.message}</p>}
    </div>
  );
}

function UnitForm({ unit }: { unit: Unit }) {
  const field = 'block space-y-1 text-xs text-stone-600';
  return (
    <SaveForm action={saveUnit} submitLabel="저장" compact>
      <input type="hidden" name="id" value={unit.id} />
      <label className={field}><span>호수</span><input name="name" required maxLength={30} defaultValue={unit.name} className={input} /></label>
      <label className={field}><span>한 대 월 요금(원)</span><input name="fee" inputMode="numeric" defaultValue={won(unit.fee)} className={input} /></label>
      <label className={field}><span>주차 가능 대수</span><input name="quota" inputMode="numeric" defaultValue={unit.quota} className={input} /></label>
      <label className={field}><span>상가에 주차 대수</span><input name="indoor" inputMode="numeric" defaultValue={unit.indoor} className={input} /></label>
      <label className={field}><span>마지막 달 (뺄 때만)</span><input name="until_month" type="month" defaultValue={unit.until_month ?? ''} className={input} /></label>
    </SaveForm>
  );
}

const right = 'px-2 py-2 text-right tabular-nums';
/** 호수별 가능 대수, 고른 차, 요금. 엑셀로 하던 계산을 대신한다. */
function Units({ units, all, month, chosen, total }: { units: Unit[]; /** 고칠 수 있는 지금의 목록. */ all: Unit[]; month: string; chosen: Vehicle[]; total: number }) {
  const [editing, setEditing] = useState('');
  const t = tally(units, month, chosen, total);
  const target = all.find((u) => u.id === editing);
  return (
    <section aria-label="호수별 주차 대수" className={card}>
      <h2 className="font-semibold">호수별 주차 대수</h2>
      {units.length > 0 && (
        <>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="border-b border-stone-300 text-xs text-stone-600"><th className="py-2 text-left font-medium">호수</th><th className={`${right} font-medium`}>요금</th><th className={`${right} font-medium`}>가능</th><th className={`${right} font-medium`}>고른 차</th><th className={`${right} hidden font-medium sm:table-cell`}>합계</th><th><span className="sr-only">고치기</span></th></tr></thead>
            <tbody className="divide-y divide-stone-100">{t.rows.map(({ unit, open, quota, cars, fee, over }) => (
              <tr key={unit.id} className={over ? 'text-red-700' : open ? '' : 'text-stone-400'}>
                <th scope="row" className="py-2 text-left font-medium">{unit.name}{!open && <span className="block text-xs font-normal">{monthText(unit.until_month!)}까지</span>}</th>
                <td className={right}>{won(unit.fee)}</td><td className={right}>{quota}</td><td className={`${right} ${over ? 'font-bold' : ''}`}>{cars.length}</td><td className={`${right} hidden sm:table-cell`}>{won(fee)}</td>
                <td className="text-right">{all.some((u) => u.id === unit.id) && <button type="button" aria-label={`${unit.name} 고치기`} aria-expanded={editing === unit.id} onClick={() => setEditing(editing === unit.id ? '' : unit.id)} className="min-h-9 px-1 text-stone-600 hover:underline">{editing === unit.id ? '닫기' : '고치기'}</button>}</td>
              </tr>
            ))}</tbody>
            <tfoot><tr className="border-t border-stone-300 font-semibold"><th scope="row" className="py-2 text-left">합계</th><td /><td className={right}>{t.quota}</td><td className={right}>{t.count}</td><td className={`${right} hidden sm:table-cell`}>{won(t.fee)}</td><td /></tr></tfoot>
          </table>
          {target && <div className="mt-2 space-y-2 rounded-xl bg-stone-50 p-3"><UnitForm key={JSON.stringify(target)} unit={target} /><ConfirmButton action={deleteUnit} id={target.id} label="이 호수 지우기" question={`'${target.name}'을(를) 지울까요? 사무실을 뺀 것이면 지우지 말고 마지막 달을 적어 주세요.`} /></div>}
          <dl className="mt-3 space-y-1 rounded-xl bg-stone-50 px-4 py-3 text-sm">
            <div className="flex justify-between gap-3"><dt>한 달 주차비</dt><dd className="font-semibold tabular-nums">{won(t.fee)}원</dd></div>
            <div className="flex justify-between gap-3 text-stone-600"><dt>모두 채웠을 때</dt><dd className="tabular-nums">{won(t.fullFee)}원{t.fullFee !== t.fee && ` (차액 ${won(t.fullFee - t.fee)}원)`}</dd></div>
            <div className="flex justify-between gap-3 text-stone-600"><dt>신청하지 않은 차</dt><dd className="tabular-nums">{t.rest}대 / 상가에 {t.indoor}대 가능</dd></div>
          </dl>
          <ul aria-label="확인할 것" className="mt-3 space-y-1 text-sm">
            {t.rows.filter((r) => r.over).map((r) => <li key={r.unit.id} role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">{r.open ? `${r.unit.name}: ${r.quota}대까지인데 ${r.cars.length}대를 골랐습니다.` : `${r.unit.name}: ${monthText(r.unit.until_month!)}까지만 쓸 수 있습니다. ${r.cars.map((v) => v.no).join(', ')}의 체크를 풀거나 호수를 바꿔 주세요.`}</li>)}
            {t.unknown.length > 0 && <li role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-red-800">주차를 신청할 수 있는 호수가 아닙니다: {t.unknown.map((v) => `${v.no}(${v.unit || '호수 없음'})`).join(', ')}</li>}
            {t.short > 0 && <li className="rounded-xl bg-amber-50 px-4 py-2 text-amber-900">신청하지 않은 {t.rest}대 중 {t.short}대는 세울 자리가 없습니다.</li>}
          </ul>
        </>
      )}
      <details className="mt-2 text-sm" open={!units.length}><summary className="min-h-9 cursor-pointer py-2 text-stone-600">호수 넣기</summary>
        <SaveForm action={pasteUnits} submitLabel="호수 저장" clear><label className={label}><span>한 줄에 하나씩: {UNIT_ORDER.join(' | ')}</span><textarea name="lines" required rows={3} placeholder={'100호 | 33,000 | 5 | 0 |'} className={`${input} py-2.5 font-normal`} /></label></SaveForm></details>
    </section>
  );
}

export function ParkingEditor({ month, initial, vehicles, before, formId, units, savedUnits, total }: {
  month: string; initial: Input; vehicles: Vehicle[]; formId: string; units: Unit[]; /** 이미 지난 달에 저장한 것은 그때의 대수와 요금으로 보여준다. */ savedUnits?: Unit[]; total: number;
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
        <Units units={savedUnits ?? units} all={units} month={month} chosen={chosen} total={total} />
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
