'use client';

import { ArrowDown, ArrowUp, Printer, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import type { ActionState } from '@/lib/action-state';
import { contactChanges, type Contact, type Contacts } from '@/lib/postings';
import { saveContacts } from '../actions';

type Part = 'people' | 'outside';
const PRINT = '/print/postings?doc=contacts';

export function ContactsEditor({ staff, initial }: { staff: (Contact & { id: string })[]; initial: Contacts }) {
  const [data, setData] = useState(initial);
  const [state, setState] = useState<ActionState>(null);
  const [blocked, setBlocked] = useState(false);
  const [pending, start] = useTransition();
  const change = (next: Partial<Contacts>) => { setData((d) => ({ ...d, ...next })); setState(null); };
  const edit = (part: Part, i: number, patch: Partial<Contact>) => change({ [part]: data[part].map((c, n) => (n === i ? { ...c, ...patch } : c)) });
  const move = (part: Part, i: number, step: number) => { const list = [...data[part]]; [list[i], list[i + step]] = [list[i + step], list[i]]; change({ [part]: list }); };
  const { joined, left } = contactChanges(data.people, staff);
  const print = () => {
    const tab = window.open('', '_blank');
    setBlocked(false);
    start(async () => {
      const result = await saveContacts(data).catch((): ActionState => ({ ok: false, message: '저장하지 못했습니다. 다시 눌러 주세요.' }));
      setState(result);
      if (!result?.ok) tab?.close(); else if (tab) tab.location.href = PRINT; else setBlocked(true);
    });
  };
  const rows = (part: Part, title: string, add: string) => (
    <section aria-label={title} className={card}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      <ul className="space-y-2">{data[part].map((c, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-stone-100 pb-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:border-0 sm:pb-0">
          <input aria-label={`${i + 1}번째 이름`} value={c.name} maxLength={50} placeholder="이름" onChange={(e) => edit(part, i, { name: e.target.value })} className={input} />
          <span className="flex items-center sm:order-last">
            <button type="button" aria-label={`${c.name} 위로`} disabled={!i} onClick={() => move(part, i, -1)} className="p-2 text-stone-600 disabled:opacity-30"><ArrowUp aria-hidden className="size-4" /></button>
            <button type="button" aria-label={`${c.name} 아래로`} disabled={i === data[part].length - 1} onClick={() => move(part, i, 1)} className="p-2 text-stone-600 disabled:opacity-30"><ArrowDown aria-hidden className="size-4" /></button>
            <button type="button" aria-label={`${c.name} 빼기`} onClick={() => change({ [part]: data[part].filter((_, n) => n !== i) })} className="p-2 text-stone-600"><X aria-hidden className="size-4" /></button>
          </span>
          <input aria-label={`${i + 1}번째 ${part === 'people' ? '맡은 일' : '메모'}`} value={c.role} maxLength={50} placeholder={part === 'people' ? '부서·직위·맡은 일' : '메모'} onChange={(e) => edit(part, i, { role: e.target.value })} className={input} />
          <input aria-label={`${i + 1}번째 전화번호`} value={c.phone} maxLength={30} placeholder="비우면 손으로 적는 칸" inputMode="tel" onChange={(e) => edit(part, i, { phone: e.target.value })} className={input} />
        </li>
      ))}</ul>
      <button type="button" onClick={() => change({ [part]: [...data[part], { name: '', role: '', phone: '' }] })} className={`mt-3 ${secondaryButton}`}>{add}</button>
    </section>
  );
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p>개인 휴대폰번호는 본인 동의를 받은 사람만 넣어 주세요. 고객이 보는 곳에는 붙이지 마세요.</p>
        <button type="button" onClick={() => { if (confirm('직원명부에 있는 연락처를 빈칸에 채울까요? 동의받지 않은 사람의 번호는 지워 주세요.')) change({ people: data.people.map((p) => ({ ...p, phone: p.phone || staff.find((s) => s.id === p.id)?.phone || '' })) }); }} className={secondaryButton}>직원명부의 연락처로 빈칸 채우기</button>
      </div>
      {(joined.length > 0 || left.length > 0) && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm">
          <span>{[joined.length && `연락망에 없는 직원: ${joined.map((p) => p.name).join(', ')}`, left.length && `그만둔 직원: ${left.map((p) => p.name).join(', ')}`].filter(Boolean).join(' / ')}</span>
          <button type="button" onClick={() => change({ people: [...data.people.filter((p) => !left.includes(p)), ...joined.map(({ id, name, role }) => ({ id, name, role, phone: '' }))] })} className={secondaryButton}>명부에 맞추기</button>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">{rows('people', '회사 사람', '사람 추가')}{rows('outside', '밖에 연락할 곳', '연락처 추가')}</div>
      <section className={`${card} space-y-3`}>
        <label className="block space-y-1.5 text-sm font-medium"><span>아래에 적을 말</span><textarea value={data.note} maxLength={300} rows={2} onChange={(e) => change({ note: e.target.value })} placeholder="예: 사고가 나면 119에 먼저 신고하고 공장장에게 알립니다." className={`${input} py-2.5 font-normal`} /></label>
        <button type="button" disabled={pending} onClick={print} className={primaryButton}><Printer aria-hidden className="size-4" />{pending ? '저장 중…' : '저장하고 인쇄'}</button>
        {state && <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'text-green-700' : 'text-red-700'}`}>{state.message}</p>}
        {blocked && <a href={PRINT} target="_blank" className="block text-sm font-medium text-orange-700 underline">인쇄 화면 열기</a>}
      </section>
    </div>
  );
}
