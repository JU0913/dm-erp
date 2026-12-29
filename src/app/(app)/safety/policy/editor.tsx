'use client';

import { Check, Pencil, Plus, Printer, Sparkles, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { PageHead } from '@/components/ui/board';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { formatDay } from '@/lib/dates';
import { policyChanges, type Policy } from '@/lib/safety';
import { askPolicy, savePolicy } from '../doc-actions';

type Version = { id: string; on: string; policy: Policy };
const WISHES = ['더 쉬운 말로 바꿔줘', '짧게 줄여줘', '도장 작업 내용을 한 항목 넣어줘', '담당자와 기한을 정하는 내용을 넣어줘'];

export function PolicyEditor({ versions, signed, company, ceo, today, ai }: { versions: Version[]; /** 대표이사가 서명한 원본 */ signed: { on: string; policy: Policy }; company: string; ceo: string; today: string; ai: boolean }) {
  const current = versions[0];
  const [showId, setShowId] = useState(current?.id);
  const shown = versions.find((v) => v.id === showId) ?? current;
  const base = shown?.policy ?? signed.policy;
  const usesSigned = versions.some((v) => policyChanges(v.policy, signed.policy).length === 0);
  const [edit, setEdit] = useState<Policy | null>(null);
  const [on, setOn] = useState(today);
  const [wish, setWish] = useState('');
  const [made, setMade] = useState<{ policy: Policy; note: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const old = shown && shown.id !== current?.id;
  const changes = made ? policyChanges(base, made.policy) : [];

  const save = (policy: Policy, day = on) => start(async () => {
    const result = await savePolicy(policy, day);
    setMessage({ ok: Boolean(result?.ok), text: result?.message ?? '' });
    if (result?.ok) { setEdit(null); setMade(null); setWish(''); }
  });
  const ask = () => start(async () => {
    setMessage(null); setMade(null);
    const result = await askPolicy(base, wish);
    if (result.ok) setMade({ policy: result.policy, note: result.note }); else setMessage({ ok: false, text: result.message });
  });
  const change = (i: number, key: 'title' | 'body', value: string) => setEdit((p) => p && { ...p, items: p.items.map((x, n) => (n === i ? { ...x, [key]: value } : x)) });

  return (
    <div className="space-y-4">
      <PageHead title="안전보건 경영방침" sub={current ? `${formatDay(current.on)}에 정함` : '아직 정하지 않았습니다'} actions={<>
        {!edit && <button type="button" onClick={() => { setEdit(base); setMade(null); setMessage(null); }} className={secondaryButton}><Pencil aria-hidden className="size-4" />직접 고치기</button>}
        {current && <a href="/print/safety?doc=policy" target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />게시용 인쇄</a>}</>} />
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-sm ${message.ok ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-800'}`}>{message.text}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
        {edit ? (
          <form onSubmit={(e) => { e.preventDefault(); save(edit); }} className={`${card} space-y-4 text-sm`}>
            <label className="block space-y-1.5 font-medium"><span>머리글</span><textarea value={edit.lead} onChange={(e) => setEdit({ ...edit, lead: e.target.value })} maxLength={600} rows={5} className={`${input} py-2.5`} /></label>
            {edit.items.map((item, i) => (
              <fieldset key={i} className="flex gap-3 rounded-xl border border-stone-200 p-3"><legend className="sr-only">{i + 1}번 방침</legend><span className="w-5 pt-2.5 text-lg font-extrabold text-orange-700">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-2"><input aria-label={`${i + 1}번 제목`} placeholder="제목(없어도 됩니다)" value={item.title} onChange={(e) => change(i, 'title', e.target.value)} maxLength={60} className={`${input} font-semibold`} /><textarea required aria-label={`${i + 1}번 내용`} value={item.body} onChange={(e) => change(i, 'body', e.target.value)} maxLength={300} rows={2} className={`${input} py-2.5`} /></div>
                <button type="button" disabled={edit.items.length === 1} onClick={() => setEdit({ ...edit, items: edit.items.filter((_, n) => n !== i) })} aria-label={`${i + 1}번 빼기`} className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-stone-100 disabled:opacity-40"><X aria-hidden className="size-4" /></button></fieldset>))}
            {edit.items.length < 15 && <button type="button" onClick={() => setEdit({ ...edit, items: [...edit.items, { title: '', body: '' }] })} className={secondaryButton}><Plus aria-hidden className="size-4" />항목 더하기</button>}
            <label className="block max-w-52 space-y-1.5 font-medium"><span>정한 날</span><input type="date" required value={on} onChange={(e) => setOn(e.target.value)} className={input} /></label>
            <div className="flex gap-2"><button disabled={busy} className={primaryButton}>{busy ? '저장 중…' : '새 방침으로 저장'}</button><button type="button" onClick={() => setEdit(null)} className={secondaryButton}>고치지 않기</button></div>
          </form>
        ) : (
          <article aria-label="경영방침" className="rounded-2xl border border-stone-200 bg-white px-5 py-8 sm:px-12">
            {!shown && <p className="mb-6 rounded-xl bg-orange-50 px-4 py-3 text-sm text-stone-800">{formatDay(signed.on)}에 대표이사가 서명한 방침입니다. 아래의 단추를 누르면 우리 회사 방침으로 저장됩니다.</p>}
            {old && <p className="mb-6 rounded-xl bg-stone-100 px-4 py-3 text-sm">{formatDay(shown.on)}에 정한 이전 방침입니다. <button type="button" onClick={() => setShowId(current.id)} className="font-medium text-orange-700 underline">지금 방침 보기</button></p>}
            <header className="text-center"><p className="text-sm font-semibold text-stone-600">{company}</p><h2 className="mt-1 text-3xl font-extrabold tracking-tight">안전보건 경영방침</h2><p className={`mx-auto mt-3 max-w-2xl whitespace-pre-line text-stone-700 ${base.lead.length > 80 ? 'text-left' : ''}`}>{base.lead}</p></header>
            <ol className="mt-6 divide-y divide-stone-200 border-y border-stone-200">{base.items.map((item, i) => <li key={i} className={`flex gap-4 px-1 py-3.5 ${changes.some((c) => c.index === i) ? 'bg-orange-50' : ''}`}><span className="w-5 text-xl font-extrabold leading-7 text-orange-700">{i + 1}</span><div>{item.title && <h3 className="text-[17px] font-bold">{item.title}</h3>}<p className={item.title ? 'text-stone-700' : 'text-[17px] leading-7'}>{item.body}</p></div></li>)}</ol>
            <footer className="mt-8 text-center"><p>{formatDay(shown?.on ?? signed.on)}</p><p className="text-lg font-bold">{company} 대표이사 {ceo || <span className="font-normal text-stone-500">(법인정보에 대표자를 적으면 나옵니다)</span>}</p></footer>
            {!shown && <div className="mt-6 text-center"><button type="button" disabled={busy} onClick={() => save(signed.policy, signed.on)} className={primaryButton}><Check aria-hidden className="size-4" />이 방침으로 정하기</button></div>}
          </article>
        )}
        <div className="space-y-4">
          {current && !usesSigned && !edit && <section aria-label="서명본" className={`${card} space-y-3 text-sm`}><h2 className="text-base font-bold">{formatDay(signed.on)} 서명본</h2><p>대표이사가 서명한 방침이 아직 저장되지 않았습니다. 지금 방침은 지워지지 않고 아래 목록에 남습니다.</p><button type="button" disabled={busy} onClick={() => save(signed.policy, signed.on)} className={`w-full ${primaryButton}`}><Check aria-hidden className="size-4" />서명본으로 바꾸기</button></section>}
          {!edit && !old && <section aria-label="AI로 고치기" className={`${card} space-y-3 text-sm`}>
            <h2 className="flex items-center gap-2 text-base font-bold"><Sparkles aria-hidden className="size-4 text-orange-700" />AI로 고치기</h2>
            <div className="flex flex-wrap gap-1.5">{WISHES.map((w) => <button key={w} type="button" onClick={() => setWish(w)} className="min-h-9 rounded-full border border-stone-300 px-3 text-left hover:border-orange-500">{w}</button>)}</div>
            <label className="block space-y-1.5 font-medium"><span>어떻게 고칠까요?</span><textarea value={wish} onChange={(e) => setWish(e.target.value)} maxLength={500} rows={3} placeholder="예: 2번에 누가 확인하는지 넣어줘" className={`${input} py-2.5 font-normal`} /></label>
            <button type="button" disabled={!ai || busy || !wish.trim()} onClick={ask} className={`w-full ${primaryButton}`}><Sparkles aria-hidden className="size-4" />{busy && !made ? 'AI가 고치는 중…' : '고친 글 보기'}</button>
            <p className="text-xs text-stone-600">{ai ? '누르면 방침 글과 부탁한 말이 AI 회사(Anthropic)로 전송되고 사용료가 조금 듭니다. 회사와 대표자 이름은 보내지 않습니다.' : 'AI 키를 넣으면 켜집니다. ERP 폴더의 DM_ERP_ai_key를 두 번 클릭하세요. 그 전에는 직접 고치기를 쓰면 됩니다.'}</p>
            {made && (changes.length === 0 ? <p className="rounded-xl bg-stone-100 px-4 py-3">바꿀 곳이 없다고 합니다. {made.note}</p> : (
              <div className="space-y-3 border-t border-stone-200 pt-3" aria-live="polite"><p>{made.note}</p>
                {changes.map((c) => <div key={c.index} className="overflow-hidden rounded-xl border border-stone-200"><div className="bg-stone-50 px-3 py-2"><strong className="text-xs text-stone-600">지금 {c.index < 0 ? '머리글' : `${c.index + 1}번`}</strong><p className="text-stone-600">{c.before || '(없음)'}</p></div><div className="border-t border-stone-200 bg-orange-50 px-3 py-2"><strong className="text-xs text-orange-800">AI가 고친 글</strong><p>{c.after || '(뺌)'}</p></div></div>)}
                <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setMade(null)} className={secondaryButton}>그대로 두기</button><button type="button" disabled={busy} onClick={() => save(made.policy)} className={primaryButton}><Check aria-hidden className="size-4" />이 글로 바꾸기</button></div>
                <button type="button" onClick={() => { setEdit(made.policy); setMade(null); }} className="min-h-10 text-orange-700 underline">고친 글을 직접 더 고치기</button></div>))}
          </section>}
          {versions.length > 0 && <section aria-label="지금까지의 방침" className="overflow-hidden rounded-2xl border border-stone-200 bg-white text-sm"><h2 className="flex min-h-11 items-center border-b border-stone-200 px-4 font-semibold">지금까지의 방침 {versions.length}건</h2>
            <ul className="divide-y divide-stone-100">{versions.slice(0, 10).map((v, i) => <li key={v.id}><button type="button" onClick={() => { setShowId(v.id); setEdit(null); setMade(null); }} aria-pressed={v.id === shown?.id} className={`flex min-h-11 w-full items-center justify-between px-4 text-left ${v.id === shown?.id ? 'bg-orange-50' : 'hover:bg-stone-50'}`}><span>{formatDay(v.on)}</span><span className="text-xs text-stone-600">{i === 0 ? '지금 방침' : '보기'}</span></button></li>)}</ul></section>}
        </div>
      </div>
    </div>
  );
}
