'use client';

import { Check as Done, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { sectionTitle } from '@/components/ui/board';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import {
  ACTIVITY, burden, BURDENS, CHANGES, COMPLIANCE, DEPTS, FIGURES, FREQS, HAZARDS, KINDS, LOADS, PART_KEYS, PARTS, REBA, REBA_PARTS, type FigureKey, type Hazard, type Part,
} from '@/config/msk';
import {
  assessed, basicHandout, BURDEN_FEEL, burdenText, deptsOf, DURATIONS, EDU_TYPES, fillUnit, LEVELS, levelOf, newJob, NEW_REBA, newUnit, OFTEN, PAINS, personLevel, priorities, readAnswers, rebaLevel, rebaScore, statistics, todo, total, yearsText,
  type Answer, type Answers, type Content, type Job, type Unit,
} from '@/lib/msk';
import { svgOf, svgUrl } from '@/lib/msk-figures';
import { cutForm } from '@/lib/msk-form';
import type { LawCheck } from '@/lib/ai';
import { aiDraft, aiDraw, aiHandout, aiLaw, removeAnswer, saveAnswer, saveFormArt, saveSurvey, type Draft } from './actions';
import { Check, label, Long, MarkPhoto, Num, PhotoButton, Pick, Text } from './parts';

export type Person = { id: string; name: string; dept: string; age: number; career: number };
type Props = { id: string; version: string; initial: Content; answers: Answer[] | null; staff: Person[]; ai: boolean; art: boolean; first: number; grant: ReactNode; finish: ReactNode };
const STEPS = ['조사 준비', '증상조사 답 옮기기', '작업 확인·체크리스트', '작업장 상황·점수', '사진·유해요인', 'REBA·개선의견', '법규 이행·개선계획', '예방교육', '마무리·인쇄'] as const;
const GUIDES = [
  '조사 대상은 판금부, 도장부, 공장장으로 직원명부에서 자동으로 골랐습니다. 확인하고 증상조사표를 먼저 인쇄해 나눠 주세요.',
  '직원이 적은 종이를 보고 통계에 쓰는 답만 옮깁니다. 숫자는 자동으로 계산되어 보고서 표에 들어갑니다. 종이는 5년 보관하세요.',
  '작업을 직접 보고, 단위작업마다 해당하는 부담작업에 체크합니다. 체크한 작업만 사진과 정밀조사를 하면 됩니다.',
  '지난 조사 뒤에 바뀐 것이 있는지 고르고, 일하는 직원에게 얼마나 힘든지 물어 점수를 고릅니다. 총점수는 자동으로 곱합니다.',
  '작업 모습이 잘 보이게 옆에서 찍은 사진을 올립니다. AI 단추를 누르면 부담 부위 표시, 유해요인, 현실태, 개선의견, 그림까지 한 번에 만듭니다.',
  '자세를 고르면 점수와 판정이 자동으로 나옵니다. 현실태와 개선의견을 읽어 보고 실제와 다르면 고쳐 주세요.',
  '지키고 있는지 솔직하게 고릅니다. 개선 순서는 총점수와 증상호소 비율로 자동으로 정해집니다.',
  '조사 결과를 직원에게 알리고 예방교육을 합니다. 교육자료를 인쇄해 나눠 주고, 교육하는 사진을 올려 주세요.',
  '빠진 것이 없는지 보고 보고서를 한 번에 인쇄합니다. 서명을 받은 뒤 조사를 완료로 저장하면 3년 뒤 조사가 할 일에 생깁니다.',
];
const plain = 'inline-flex min-h-9 items-center gap-1 px-2 text-sm text-stone-600 hover:underline';
const Need = ({ list }: { list: string[] }) => (list.length ? <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">남은 것: {list.join(' · ')}</p> : <p className="rounded-xl bg-green-50 px-4 py-2.5 text-sm text-green-800">이 순서는 다 채웠습니다.</p>);

export function Editor({ id, version, initial, answers, staff, ai, art, first, grant, finish }: Props) {
  const router = useRouter();
  const [c, setContent] = useState(initial);
  const [step, setStep] = useState(first);
  const [rows, setRows] = useState(answers);
  const [state, setState] = useState<{ busy: string; message?: string; bad?: boolean }>({ busy: '' });
  const [dirty, setDirty] = useState(false);
  const latest = useRef({ version, content: initial });
  const panel = useRef<HTMLElement>(null);
  const typingRef = useRef(false); // 옮겨 적다가 아직 저장하지 않은 답이 있는지
  const edit = (change: (draft: Content) => void) => {
    const next = structuredClone(latest.current.content);
    change(next);
    latest.current.content = next;
    setContent(next);
    setDirty(true);
  };
  const editUnit = (unit: string, change: (u: Unit) => void) => edit((d) => { for (const j of d.jobs) for (const u of j.units) if (u.id === unit) change(u); });
  const save = async (): Promise<boolean> => {
    const sent = latest.current.content;
    setState({ busy: '저장 중…' });
    try {
      const result = await saveSurvey(id, latest.current.version, sent);
      if (!result.ok) { setState({ busy: '', message: result.message, bad: true }); return false; }
      latest.current.version = result.version;
      if (latest.current.content === sent) setDirty(false);
      setState({ busy: '', message: '저장했습니다.' });
      return true;
    } catch { setState({ busy: '', message: '저장하지 못했습니다. ERP가 켜져 있는지 확인하고 다시 눌러 주세요.', bad: true }); return false; }
  };
  const go = async (next: number) => {
    if (step === 1 && typingRef.current && !confirm('아직 저장하지 않은 답이 있습니다. 저장하지 않고 넘어갈까요?')) return;
    typingRef.current = false;
    if (dirty && !(await save())) return;
    setStep(next);
    history.replaceState(null, '', `${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), step: String(next + 1) })}`);
    panel.current?.scrollTo({ top: 0 });
  };
  const print = async (part: string) => { const tab = window.open('', '_blank'); if (dirty && !(await save())) { tab?.close(); return; } if (tab) tab.location.href = `/print/work/musculoskeletal?id=${id}&part=${part}`; };
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const answered = rows && rows.filter((r) => c.targets.some((t) => t.id === r.person));
  const left = todo(c, answered ? answered.length : null);
  const stats = useMemo(() => (answered ? statistics(answered, deptsOf(c)) : []), [answered, c]);
  const shared = { c, edit, editUnit, id, save, dirty, ai };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] fit:min-h-0 fit:flex-1">
      <nav aria-label="조사 순서" className="rounded-2xl border border-stone-200 bg-white p-2 fit:min-h-0 fit:overflow-y-auto">
        <ol className="flex gap-1 overflow-x-auto lg:block lg:space-y-0.5">{STEPS.map((name, i) => {
          const ok = i < 8 && !left[i].length;
          return (
            <li key={name} className="shrink-0"><button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => void go(i)} className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm fit:min-h-10 ${step === i ? 'bg-orange-50 font-semibold text-orange-800' : 'hover:bg-stone-50'}`}>
              <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${ok ? 'bg-green-600 text-white' : step === i ? 'bg-orange-600 text-white' : 'bg-stone-200 text-stone-700'}`}>{ok ? <Done aria-label="다 채움" className="size-4" /> : i + 1}</span><span className="whitespace-nowrap">{name}</span></button></li>
          );
        })}</ol>
      </nav>
      <section ref={panel} aria-label={STEPS[step]} className="relative flex min-w-0 flex-col rounded-2xl border border-stone-200 bg-white fit:min-h-0 fit:overflow-y-auto">
        <div className="flex-1 space-y-5 p-5">
          <div className="space-y-2"><h2 className="text-lg font-bold">{step + 1}. {STEPS[step]}</h2><p className="text-sm text-stone-600">{GUIDES[step]}</p>{step < 8 && <Need list={left[step]} />}</div>
          {step === 0 && <Prepare {...shared} staff={staff} onPrint={() => void print('symptom')} art={art} />}
          {step === 1 && (rows ? <Survey c={c} id={id} rows={rows} setRows={setRows} staff={staff} stats={stats} save={save} dirty={dirty} typingRef={typingRef} /> : grant)}
          {step === 2 && <Checklist {...shared} />}
          {step === 3 && <Scores {...shared} />}
          {step === 4 && <Units {...shared} mode="photo" />}
          {step === 5 && <Units {...shared} mode="reba" />}
          {step === 6 && <Plan {...shared} stats={stats} />}
          {step === 7 && <Lesson {...shared} onPrint={() => void print('handout')} />}
          {step === 8 && (
            <div className="space-y-5">
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">{left.map((list, i) => <li key={STEPS[i]}><button type="button" onClick={() => void go(i)} className="flex min-h-11 w-full items-center justify-between gap-4 px-4 py-2 text-left hover:bg-stone-50"><span className="shrink-0 font-medium">{i + 1}. {STEPS[i]}</span><span className={list.length ? 'text-amber-800' : 'text-green-700'}>{list.join(' · ') || '다 채움'}</span></button></li>)}</ul>
              <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void print('report')} className={primaryButton}><Printer aria-hidden className="size-4" />보고서 전체 인쇄</button><button type="button" onClick={() => void print('symptom')} className={secondaryButton}>증상조사표</button><button type="button" onClick={() => void print('handout')} className={secondaryButton}>교육자료</button></div>
              {!art && <FormArt />}
              {finish}
            </div>
          )}
        </div>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-stone-200 bg-white px-5 py-3">
          {step > 0 && <button type="button" onClick={() => void go(step - 1)} className={secondaryButton}>이전</button>}
          <button type="button" disabled={Boolean(state.busy)} onClick={() => void save().then((ok) => { if (ok) router.refresh(); })} className={secondaryButton}>{state.busy || '저장'}</button>
          {step < 8 && <button type="button" disabled={Boolean(state.busy)} onClick={() => void go(step + 1)} className={primaryButton}>저장하고 다음</button>}
          <p role={state.bad ? 'alert' : 'status'} className={`text-sm ${state.bad ? 'text-red-700' : 'text-stone-600'}`}>{dirty && !state.bad ? '아직 저장하지 않은 내용이 있습니다.' : state.message}</p>
        </div>
      </section>
    </div>
  );
}
type Shared = { c: Content; edit: (change: (d: Content) => void) => void; editUnit: (unit: string, change: (u: Unit) => void) => void; id: string; save: () => Promise<boolean>; dirty: boolean; ai: boolean };
const pair = 'grid grid-cols-1 gap-4 sm:grid-cols-2';

/** 보내주신 양식의 그림을 처음 한 번만 가져온다. */
function FormArt() {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; text?: string }>({ busy: false });
  const load = async (file?: File) => {
    if (!file) return;
    setState({ busy: true });
    try {
      const cut = await cutForm(file);
      const form = new FormData();
      form.set('reba', cut.reba);
      form.set('tasks', cut.tasks);
      const saved = await saveFormArt(form);
      setState({ busy: false, text: saved.ok ? '가져왔습니다.' : saved.message });
      if (saved.ok) router.refresh();
    } catch { setState({ busy: false, text: '이 파일에서 양식 그림을 찾지 못했습니다. 18쪽짜리 「유해요인조사보고서」 PDF인지 확인해 주세요.' }); }
  };
  return (
    <section className="relative space-y-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm">
      <h3 className="font-semibold">처음 한 번: 보고서 양식 PDF 불러오기</h3>
      <p>보내주셨던 「DM 2026 근골격계부담작업 유해요인조사보고서」 PDF를 고르면, 체크리스트의 부담작업 그림과 REBA 평가표를 원래 양식 그대로 인쇄합니다. 고르지 않으면 비슷한 그림과 점수 요약표로 나옵니다.</p>
      <label className={`${secondaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-orange-700`}>{state.busy ? '가져오는 중…' : '양식 PDF 고르기'}<input type="file" accept=".pdf" disabled={state.busy} className="sr-only" onChange={(e) => void load(e.target.files?.[0])} /></label>
      {state.text && <p role="status">{state.text}</p>}
    </section>
  );
}

function Prepare({ c, edit, staff, onPrint, art }: Shared & { staff: Person[]; onPrint: () => void; art: boolean }) {
  const rest = staff.filter((s) => !c.targets.some((t) => t.id === s.id));
  const depts = [...new Set([...DEPTS.map((d) => d.dept), ...deptsOf(c)])];
  return (
    <>
      <Pick name="조사구분" value={c.kind} onChange={(v) => edit((d) => { d.kind = v; })} options={KINDS.map((k) => ({ value: k, label: `${k}조사` }))} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Num name="보고서 연도" value={c.year} max={2100} unit="년" onChange={(v) => edit((d) => { d.year = v; })} />
        <Text name="조사일" type="date" value={c.on} onChange={(v) => edit((d) => { d.on = v; if (v) d.year = Number(v.slice(0, 4)); })} />
        <Text name="조사자" value={c.investigator} max={60} onChange={(v) => edit((d) => { d.investigator = v; })} />
        <Text name="사업장 담당자" value={c.manager} max={60} onChange={(v) => edit((d) => { d.manager = v; })} />
      </div>
      <section>
        <h3 className={sectionTitle}>조사 대상 {c.targets.length}명</h3>
        {!c.targets.length && <p className="text-sm text-stone-600">직원명부의 부서나 직책에 판금, 도장, 공장장이 없어 자동으로 고르지 못했습니다. 아래에서 골라 주세요.</p>}
        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm empty:hidden">{c.targets.map((t, i) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-1.5"><span className="min-w-20 font-medium">{t.name}</span>
            <select aria-label={`${t.name} 부서`} value={t.dept} onChange={(e) => edit((d) => { d.targets[i].dept = e.target.value; })} className={`${input} !w-40`}>{!depts.includes(t.dept) && <option>{t.dept}</option>}{depts.map((x) => <option key={x}>{x}</option>)}</select>
            <button type="button" onClick={() => edit((d) => { d.targets.splice(i, 1); })} className={`${plain} ml-auto`}>빼기</button></li>
        ))}</ul>
        {rest.length > 0 && <label className={`${label} mt-3 max-w-xs`}><span>대상 직원 더하기</span><select value="" className={input} onChange={(e) => { const s = staff.find((x) => x.id === e.target.value); if (s) edit((d) => { d.targets.push({ id: s.id, name: s.name, dept: s.dept || depts[0] }); }); }}><option value="">직원명부에서 고르기</option>{rest.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      </section>
      <section className="space-y-2"><h3 className={sectionTitle}>증상조사표</h3><p className="text-sm text-stone-600">대상 직원마다 2쪽씩, 이름과 부서를 넣어 인쇄합니다.</p><button type="button" onClick={onPrint} disabled={!c.targets.length} className={primaryButton}><Printer aria-hidden className="size-4" />증상조사표 {c.targets.length}명분 인쇄</button></section>
      {!art && <FormArt />}
    </>
  );
}

const BLANK: Answers = { sex: '', age: 0, career: 0, months: 0, feel: 0, parts: {} };
function Survey({ c, id, rows, setRows, staff, stats, save, dirty, typingRef }: { typingRef: RefObject<boolean>; c: Content; id: string; rows: Answer[]; setRows: (r: Answer[]) => void; staff: Person[]; stats: ReturnType<typeof statistics>; save: () => Promise<boolean>; dirty: boolean }) {
  const [who, setWho] = useState(() => (c.targets.find((t) => !rows.some((r) => r.person === t.id)) ?? c.targets[0])?.id ?? '');
  const target = c.targets.find((t) => t.id === who);
  if (!c.targets.length) return <p className="text-sm">조사 준비에서 대상 직원을 먼저 골라 주세요.</p>;
  return (
    <>
      <div className="flex flex-wrap gap-1.5">{c.targets.map((t) => { const ok = rows.some((r) => r.person === t.id); return <button key={t.id} type="button" aria-pressed={t.id === who} onClick={() => { if (typingRef.current && !confirm('아직 저장하지 않은 답이 있습니다. 저장하지 않고 넘어갈까요?')) return; typingRef.current = false; setWho(t.id); }} className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-3 text-sm ${t.id === who ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300 hover:bg-stone-50'}`}>{ok && <Done aria-label="옮김" className="size-4 text-green-700" />}{t.name}</button>; })}</div>
      {target && <AnswerForm key={who} id={id} name={target.name} person={who} dept={target.dept} initial={rows.find((r) => r.person === who)?.answers} hint={staff.find((s) => s.id === who)} typingRef={typingRef} before={() => (dirty ? save() : Promise.resolve(true))}
        onSaved={(answers) => { const next = [...rows.filter((r) => r.person !== who), ...(answers ? [{ person: who, dept: target.dept, answers }] : [])]; setRows(next); const more = c.targets.find((t) => !next.some((r) => r.person === t.id)); if (answers && more) setWho(more.id); }} />}
      <section><h3 className={sectionTitle}>자동 통계</h3>
        <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-center text-sm [&_td]:border [&_td]:border-stone-200 [&_td]:p-1.5 [&_th]:border [&_th]:border-stone-200 [&_th]:bg-stone-50 [&_th]:p-1.5 [&_th]:font-medium">
          <thead><tr><th>부서</th><th>응답</th><th>평균 나이</th><th>평균 경력</th>{Object.values(LEVELS).map((l) => <th key={l}>{l}</th>)}<th>증상호소 비율</th></tr></thead>
          <tbody>{stats.map((s) => <tr key={s.dept}><td className="font-medium">{s.dept}</td><td>{s.count}명</td><td>{s.age ?? '-'}</td><td>{yearsText(s.career) || '-'}</td><td>{s.levels.good[6]}</td><td>{s.levels.watch[6]}</td><td>{s.levels.pain[6]}</td><td>{s.rate === null ? '-' : `${s.rate}%`}</td></tr>)}</tbody></table></div>
        <p className="mt-2 text-xs text-stone-500">증상호소 비율은 관리대상자와 통증호소자를 응답한 사람 수로 나눈 값입니다. 심한 통증이지만 기간이나 빈도 중 하나만 기준을 넘은 사람은 놓치지 않게 관리대상자로 셉니다.</p></section>
    </>
  );
}
function AnswerForm({ id, name, person, dept, initial, hint, before, onSaved, typingRef }: { typingRef: RefObject<boolean>; id: string; name: string; person: string; dept: string; initial?: Answers; hint?: Person; before: () => Promise<boolean>; onSaved: (a: Answers | null) => void }) {
  const [a, setA] = useState<Answers>(initial ?? { ...BLANK, age: hint?.age ?? 0, career: hint?.career ?? 0, months: hint?.career ?? 0 });
  const [hurt, setHurt] = useState(Boolean(initial && Object.keys(initial.parts).length));
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const set = (more: Partial<Answers>) => { typingRef.current = true; setA((old) => ({ ...old, ...more })); };
  const months = (key: 'career' | 'months', text: string) => (
    <fieldset><legend className="mb-1.5 text-sm font-medium">{text}</legend><div className="flex items-center gap-2 text-sm">{([['년', 12], ['개월', 1]] as const).map(([u, k]) => <span key={u} className="flex items-center gap-1"><input aria-label={`${text} ${u}`} inputMode="numeric" value={(k === 12 ? Math.floor(a[key] / 12) : a[key] % 12) || ''} onChange={(e) => { const n = Math.min(k === 12 ? 60 : 11, Number(e.target.value.replace(/\D/g, '')) || 0); set({ [key]: k === 12 ? n * 12 + (a[key] % 12) : Math.floor(a[key] / 12) * 12 + n }); }} className={`${input} !w-16`} />{u}</span>)}</div></fieldset>
  );
  const row = (key: 'long' | 'pain' | 'often', title: string, items: readonly string[]) => (
    <tr><th className="text-left">{title}</th>{PART_KEYS.map((p) => <td key={p}>{a.parts[p] && <select aria-label={`${PARTS[p]} ${title}`} value={a.parts[p][key]} onChange={(e) => set({ parts: { ...a.parts, [p]: { ...a.parts[p]!, [key]: Number(e.target.value) } } })} className={`${input} !px-1.5`}>{items.map((t, i) => <option key={t} value={i}>{t}</option>)}</select>}</td>)}</tr>
  );
  const send = async () => {
    const ready = readAnswers({ ...a, parts: hurt ? a.parts : {} });
    if (!ready.sex || !ready.age || !ready.feel) { setState({ busy: false, error: '성별, 나이, 일의 부담 정도를 골라 주세요.' }); return; }
    if (hurt && !Object.keys(ready.parts).length) { setState({ busy: false, error: '아픈 부위를 골라 주세요.' }); return; }
    setState({ busy: true });
    if (!(await before())) { setState({ busy: false, error: '앞의 내용을 저장하지 못했습니다.' }); return; }
    const saved = await saveAnswer(id, person, dept, ready);
    setState({ busy: false, error: saved.ok ? undefined : saved.message });
    if (saved.ok) { typingRef.current = false; onSaved(ready); }
  };
  return (
    <section aria-label={`${name} 답`} className="space-y-4 rounded-xl border border-stone-200 p-4">
      <h3 className="font-semibold">{name} <span className="text-sm font-normal text-stone-600">{dept}</span></h3>
      <div className="flex flex-wrap gap-x-6 gap-y-4"><Pick name="성별" value={a.sex || null} onChange={(sex) => set({ sex })} options={[{ value: '남', label: '남' }, { value: '여', label: '여' }]} /><div className="w-24"><Num name="나이(만)" value={a.age} max={99} unit="세" onChange={(age) => set({ age })} /></div>{months('career', '현 직장경력')}{months('months', '현재 작업기간')}</div>
      <Pick name="5번. 일의 육체적 부담 정도" value={a.feel || null} onChange={(feel) => set({ feel })} options={BURDEN_FEEL.map((t, i) => ({ value: i + 1, label: t }))} />
      <Pick name="II번. 지난 1년 동안 아프거나 불편했나요" value={hurt ? '예' : '아니오'} onChange={(v) => { typingRef.current = true; setHurt(v === '예'); }} options={['아니오', '예'].map((v) => ({ value: v, label: v }))} />
      {hurt && <div className="overflow-x-auto"><table className="w-full min-w-[46rem] table-fixed text-sm [&_td]:p-1 [&_th]:p-1 [&_th]:font-medium"><thead><tr><th className="w-24 text-left">아픈 부위</th>{PART_KEYS.map((p: Part) => <th key={p}><label className="flex min-h-9 items-center justify-center gap-1.5"><input type="checkbox" checked={Boolean(a.parts[p])} onChange={(e) => { const parts = { ...a.parts }; if (e.target.checked) parts[p] = { long: 0, pain: 0, often: 0 }; else delete parts[p]; set({ parts }); }} className="size-4 accent-orange-600" />{PARTS[p]}</label></th>)}</tr></thead>
        <tbody>{row('long', '2. 기간', DURATIONS)}{row('pain', '3. 정도', PAINS)}{row('often', '4. 빈도', OFTEN)}<tr><th className="text-left">판정</th>{PART_KEYS.map((p) => <td key={p} className="text-center text-stone-600">{a.parts[p] && LEVELS[levelOf(a.parts[p])]}</td>)}</tr></tbody></table></div>}
      <div className="flex flex-wrap items-center gap-3"><button type="button" disabled={state.busy} onClick={() => void send()} className={primaryButton}>{state.busy ? '저장 중…' : `${name} 답 저장`}</button>
        {initial && <button type="button" className={plain} onClick={() => { if (confirm(`${name}의 답을 지울까요?`)) void removeAnswer(id, person).then((r) => { if (r.ok) { setA(BLANK); setHurt(false); onSaved(null); } else setState({ busy: false, error: r.message }); }); }}>답 지우기</button>}
        <span className="text-sm text-stone-600">판정: {LEVELS[personLevel(hurt ? a : BLANK)]}</span>{state.error && <p role="alert" className="basis-full text-sm text-red-700">{state.error}</p>}</div>
    </section>
  );
}

function Checklist({ c, edit, editUnit }: Shared) {
  const looks = (name: string) => DEPTS.flatMap((d) => d.units).find((u) => u.name === name)?.look ?? [];
  return (
    <>
      <details className="rounded-xl border border-stone-200 px-4 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium">부담작업 11가지 기준 보기</summary><ol className="space-y-1.5 pb-4">{BURDENS.map((b) => <li key={b.no}><strong className="mr-1.5 text-orange-700">{b.no}호</strong>{b.cause}</li>)}</ol><p className="pb-3 text-xs text-stone-500">2개월 안에 끝나는 한 번뿐인 작업이나 1년에 60일이 안 되는 작업은 빠집니다. (고용노동부고시 제2020-12호)</p></details>
      {c.jobs.map((job, k) => (
        <section key={job.id} aria-label={job.dept || '새 작업'} className="space-y-3 rounded-xl border border-stone-200 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[8rem_9rem_12rem_minmax(0,1fr)]">
            {([['dept', '부서'], ['process', '공정명'], ['job', '작업명'], ['desc', '공정 내용']] as const).map(([key, name]) => <Text key={key} name={name} value={job[key]} onChange={(v) => edit((d) => { d.jobs[k][key] = v; })} />)}
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[58rem] table-fixed text-sm"><thead><tr className="align-bottom text-xs text-stone-600"><th className="sticky left-0 z-[1] w-56 bg-white pb-1.5 text-left font-medium">단위작업명 / 인원</th>{BURDENS.map((b) => <th key={b.no} className="px-0.5 pb-1.5 font-normal"><strong className="block text-sm text-stone-900">{b.no}호</strong>{b.short}</th>)}<th className="w-10" /></tr></thead>
            <tbody>{job.units.map((u, i) => (
              <tr key={u.id} className="border-t border-stone-100"><td className="sticky left-0 z-[1] bg-white py-1.5 pr-1"><div className="flex gap-1.5"><input aria-label="단위작업명" value={u.name} maxLength={60} onChange={(e) => editUnit(u.id, (x) => { x.name = e.target.value; })} className={`${input} !px-2`} /><input aria-label={`${u.name} 인원`} inputMode="numeric" value={u.people || ''} onChange={(e) => editUnit(u.id, (x) => { x.people = Number(e.target.value.replace(/\D/g, '').slice(0, 2)); })} className={`${input} !w-12 !px-1 text-center`} /></div></td>
                {BURDENS.map((b) => <td key={b.no} className={`text-center ${looks(u.name).includes(b.no) ? 'bg-orange-50' : ''}`}><label className="grid min-h-10 cursor-pointer place-items-center"><input type="checkbox" aria-label={`${u.name} ${b.no}호 ${b.short}`} checked={u.burdens.includes(b.no)} onChange={(e) => editUnit(u.id, (x) => { x.burdens = e.target.checked ? [...x.burdens, b.no].sort((p, q) => p - q) : x.burdens.filter((n) => n !== b.no); })} className="size-5 accent-orange-600" /></label></td>)}
                <td><button type="button" aria-label={`${u.name} 빼기`} onClick={() => { if (confirm(`'${u.name}'을(를) 뺄까요? 적은 내용도 함께 지워집니다.`)) edit((d) => { d.jobs[k].units.splice(i, 1); }); }} className="grid size-10 place-items-center text-stone-500 hover:text-red-700"><Trash2 aria-hidden className="size-4" /></button></td></tr>
            ))}</tbody></table></div>
          <div className="flex flex-wrap items-center gap-2">{job.units.length < 4 && <button type="button" onClick={() => edit((d) => { d.jobs[k].units.push(newUnit('', d.targets.filter((t) => t.dept === job.dept).length)); })} className={secondaryButton}><Plus aria-hidden className="size-4" />단위작업 더하기</button>}
            <button type="button" onClick={() => { if (confirm(`'${job.dept}' 전체를 뺄까요?`)) edit((d) => { d.jobs.splice(k, 1); }); }} className={plain}>이 부서 빼기</button></div>
          <Long name="특이사항" rows={2} max={500} value={job.note} onChange={(v) => edit((d) => { d.jobs[k].note = v; })} />
        </section>
      ))}
      <p className="text-sm text-stone-600">옅은 주황색 칸은 그 작업에서 흔히 해당하는 항목입니다. 실제로 보고 해당할 때만 체크하세요.</p>
      {c.jobs.length < 8 && <button type="button" onClick={() => edit((d) => { d.jobs.push({ ...newJob(), units: [newUnit()] }); })} className={secondaryButton}><Plus aria-hidden className="size-4" />부서·공정 더하기</button>}
    </>
  );
}

function Scores({ c, edit, editUnit }: Shared) {
  const each = (job: Job, k: number) => (
    <section key={job.id} aria-label={job.dept} className="space-y-4 rounded-xl border border-stone-200 p-4">
      <h3 className="font-semibold">{job.dept} · {job.job}</h3>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{CHANGES.map(({ key, label: name }) => { const x = job.changes[key]; return (
        <div key={key} className="space-y-1.5"><Pick name={name} value={x.kind || null} onChange={(v) => edit((d) => { d.jobs[k].changes[key].kind = v; })} options={key === 'equip' ? [{ value: 'none', label: '변화 없음' }, { value: 'etc', label: '변화 있음' }] : [{ value: 'none', label: '변화 없음' }, { value: 'less', label: '줄음' }, { value: 'more', label: '늘어남' }, { value: 'etc', label: '기타' }]} />
          {x.kind && x.kind !== 'none' && <input aria-label={`${name} 언제부터`} value={x.text} maxLength={60} placeholder={x.kind === 'etc' && key !== 'equip' ? '무엇이 바뀌었는지' : '언제부터. 예: 2026년 5월'} onChange={(e) => edit((d) => { d.jobs[k].changes[key].text = e.target.value; })} className={input} />}</div>); })}</div>
      <div className="space-y-3">{job.units.map((u) => (
        <div key={u.id} className="grid grid-cols-1 items-end gap-3 border-t border-stone-100 pt-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_5rem]"><p className="self-center text-sm font-medium">{u.name}<span className="block text-xs font-normal text-stone-500">{burdenText(u) || '부담작업 아님'}</span></p>
          <label className={label}><span>작업부하(A)</span><select value={u.load} onChange={(e) => editUnit(u.id, (x) => { x.load = Number(e.target.value); })} className={input}><option value={0}>고르기</option>{LOADS.map((t, i) => <option key={t} value={i + 1}>{i + 1}점 {t}</option>)}</select></label>
          <label className={label}><span>작업빈도(B)</span><select value={u.freq} onChange={(e) => editUnit(u.id, (x) => { x.freq = Number(e.target.value); })} className={input}><option value={0}>고르기</option>{FREQS.map((t, i) => <option key={t} value={i + 1}>{i + 1}점 {t}</option>)}</select></label>
          <p className="self-center text-sm">총점수 <strong className="text-lg tabular-nums">{total(u) || '-'}</strong></p></div>
      ))}</div>
    </section>
  );
  return <>{c.jobs.map(each)}</>;
}

function applyDraft(u: Unit, d: Draft, over: boolean) {
  const put = (key: 'state' | 'opinion' | 'problem' | 'solution') => { if (d[key] && (over || !u[key])) u[key] = d[key]; };
  for (const m of d.marks) { const p = u.photos.find((x) => x.file === m.file); if (p && m.marks.length) p.marks = m.marks; }
  if (d.hazards.length && (over || !u.hazards.length)) u.hazards = d.hazards;
  if (d.reba && (over || !u.reba)) u.reba = d.reba;
  put('state'); put('opinion'); put('problem'); put('solution');
  if (!u.title) u.title = `${u.name} 작업 모습`;
}
function Units({ c, editUnit, id, save, ai, mode }: Shared & { mode: 'photo' | 'reba' }) {
  const list = c.jobs.flatMap((job) => job.units.filter(assessed).map((unit) => ({ job, unit })));
  const [at, setAt] = useState('');
  const [over, setOver] = useState(false);
  const [state, setState] = useState<{ busy: string; message?: string; bad?: boolean }>({ busy: '' });
  if (!list.length) return <p className="text-sm">작업 확인·체크리스트에서 부담작업을 먼저 체크해 주세요. 체크한 작업만 여기에 나옵니다.</p>;
  const { job, unit: u } = list.find((x) => x.unit.id === at) ?? list[0];
  /** 사진 표시와 글을 먼저 받고, 그 내용으로 그림을 그린다. 사이마다 저장해서 AI가 방금 고친 내용을 보게 한다. */
  const one = async (unit: Unit, name: string): Promise<string | undefined> => {
    if (!(await save())) return '저장하지 못해 멈췄습니다.';
    setState({ busy: `${name}: 사진을 보고 부담 부위를 찾는 중… (1~2분)` });
    const draft = await aiDraft(id, unit.id);
    if (!draft.ok) return draft.message;
    editUnit(unit.id, (x) => applyDraft(x, draft.draft, over));
    if (!(await save())) return '저장하지 못해 멈췄습니다.';
    if (over || !unit.drawings.length) {
      setState({ busy: `${name}: 개선 그림을 그리는 중… (1~2분)` });
      const made = await aiDraw(id, unit.id);
      if (!made.ok) return made.message;
      editUnit(unit.id, (x) => { x.drawings = made.drawings; });
      if (!(await save())) return '저장하지 못해 멈췄습니다.';
    }
    return undefined;
  };
  const run = async (units: Unit[]) => {
    const failed: string[] = [];
    try { for (const [i, x] of units.entries()) { const problem = await one(x, units.length > 1 ? `${i + 1}/${units.length} ${x.name}` : x.name); if (problem) { failed.push(`${x.name}: ${problem}`); if (/키|크레딧|저장/.test(problem)) break; } } } catch { failed.push('AI와 연결이 끊겼습니다. 다시 눌러 주세요.'); }
    setState({ busy: '', message: failed.length ? failed.join('\n') : 'AI 초안을 넣었습니다. 표시한 자리와 글이 실제 작업과 맞는지 꼭 확인해 주세요.', bad: failed.length > 0 });
  };
  const withPhoto = list.filter((x) => x.unit.photos.length).map((x) => x.unit);
  return (
    <>
      <div className="flex flex-wrap gap-1.5">{list.map(({ unit }) => { const ok = mode === 'photo' ? unit.photos.some((p) => p.marks.length) && unit.hazards.length : unit.reba && unit.state && unit.opinion && unit.drawings.length; return <button key={unit.id} type="button" aria-pressed={unit.id === u.id} onClick={() => setAt(unit.id)} className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-3 text-sm ${unit.id === u.id ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300 hover:bg-stone-50'}`}>{ok && <Done aria-label="채움" className="size-4 text-green-700" />}{unit.name}</button>; })}</div>
      <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!ai || Boolean(state.busy) || !u.photos.length} onClick={() => void run([u])} className={primaryButton}><Sparkles aria-hidden className="size-4" />{state.busy ? 'AI가 만드는 중…' : 'AI로 한 번에 만들기'}</button>
          {withPhoto.length > 1 && <button type="button" disabled={!ai || Boolean(state.busy)} onClick={() => void run(withPhoto)} className={secondaryButton}>사진 있는 작업 모두({withPhoto.length}개)</button>}
          <button type="button" disabled={Boolean(state.busy)} onClick={() => editUnit(u.id, (x) => Object.assign(x, fillUnit(x)))} className={secondaryButton}>AI 없이 기본 글·그림 넣기</button>
          <Check on={over} onChange={setOver}>적어 둔 글과 그림도 새로 만들기</Check>
        </div>
        <p className="text-stone-700">{ai ? '누르면 이 작업의 사진과 작업 내용이 AI 회사(Anthropic)로 전송됩니다. 직원 이름과 증상조사 답은 보내지 않습니다.' : 'AI 키를 넣으면 켜집니다. ERP 폴더의 DM_ERP_ai_key를 두 번 클릭하세요. 그 전에는 오른쪽 단추로 기본 글과 그림을 넣고, 사진은 직접 눌러 표시할 수 있습니다.'}</p>
        {(state.busy || state.message) && <p role={state.bad ? 'alert' : 'status'} className={`whitespace-pre-line font-medium ${state.bad ? 'text-red-700' : 'text-orange-800'}`}>{state.busy || state.message}</p>}
      </div>
      <h3 className="font-semibold">{u.name} <span className="text-sm font-normal text-stone-600">{job.dept} · 부담작업 {burdenText(u)}: {u.burdens.map((n) => burden(n).short).join(', ')}</span></h3>
      {mode === 'photo' ? <PhotoPart c={c} u={u} job={job} id={id} change={(f) => editUnit(u.id, f)} /> : <RebaPartForm u={u} change={(f) => editUnit(u.id, f)} />}
    </>
  );
}
type PartProps = { u: Unit; change: (f: (u: Unit) => void) => void };
function PhotoPart({ c, u, job, id, change }: PartProps & { c: Content; job: Job; id: string }) {
  return (
    <div key={u.id} className="space-y-5">
      <div className={pair}><Text name="근로자명(사진 속 직원)" value={u.worker} max={60} list="msk-workers" onChange={(v) => change((x) => { x.worker = v; })} /><Text name="사진 제목" value={u.title} max={100} onChange={(v) => change((x) => { x.title = v; })} hint={`${u.name} 작업 모습`} /></div>
      <datalist id="msk-workers">{c.targets.filter((t) => t.dept === job.dept).map((t) => <option key={t.id} value={t.name} />)}</datalist>
      <div className={u.photos.length > 1 ? 'grid grid-cols-1 gap-5 2xl:grid-cols-2' : ''}>{u.photos.map((p, i) => <MarkPhoto key={p.file} photo={p} onChange={(marks) => change((x) => { x.photos[i].marks = marks; })} onRemove={() => change((x) => { x.photos.splice(i, 1); })} />)}</div>
      {u.photos.length < 2 && <PhotoButton survey={id} text={u.photos.length ? '사진 한 장 더 올리기' : '작업 사진 올리기'} onAdd={(p) => change((x) => { if (x.photos.length < 2) x.photos.push({ ...p, marks: [] }); })} />}
      <section className="space-y-3"><h4 className={sectionTitle}>유해요인과 원인</h4>
        {u.hazards.map((h, i) => <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_2.5rem]"><select aria-label={`유해요인 ${i + 1}`} value={h.kind} onChange={(e) => change((x) => { x.hazards[i].kind = e.target.value as Hazard; })} className={input}>{HAZARDS.map((k) => <option key={k}>{k}</option>)}</select><textarea aria-label={`원인 ${i + 1}`} value={h.cause} maxLength={300} rows={2} onChange={(e) => change((x) => { x.hazards[i].cause = e.target.value; })} className={`${input} py-2`} /><button type="button" aria-label={`유해요인 ${i + 1} 빼기`} onClick={() => change((x) => { x.hazards.splice(i, 1); })} className="grid size-10 place-items-center text-stone-500 hover:text-red-700"><Trash2 aria-hidden className="size-4" /></button></div>)}
        {u.hazards.length < 4 && <button type="button" onClick={() => change((x) => { x.hazards.push({ kind: x.burdens[0] ? burden(x.burdens[0]).hazard : '기타요인', cause: '' }); })} className={secondaryButton}><Plus aria-hidden className="size-4" />유해요인 더하기</button>}
      </section>
      <Text name="비고" value={u.note} max={300} onChange={(v) => change((x) => { x.note = v; })} />
    </div>
  );
}
function RebaPartForm({ u, change }: PartProps) {
  const r = u.reba ?? NEW_REBA();
  const s = rebaScore(r);
  const level = rebaLevel(s.total);
  const set = (f: (x: typeof r) => void) => change((x) => { x.reba ??= NEW_REBA(); f(x.reba); });
  const toggle = (key: string, on: boolean) => set((x) => { x.adds = on ? [...x.adds.filter((a) => !(key.startsWith('knee') && a.startsWith('knee'))), key] : x.adds.filter((a) => a !== key); });
  return (
    <div className="space-y-5">
      <p className={`rounded-xl px-4 py-3 text-sm ${u.reba ? 'bg-stone-100' : 'bg-amber-50 text-amber-900'}`}>{u.reba ? <><strong className="text-lg">REBA {s.total}점 · {level.risk}</strong> <span className="ml-2">{level.act}</span><span className="block text-stone-600">A {s.a} (몸통 {s.trunk}, 목 {s.neck}, 다리 {s.legs}, 무게·힘 {s.weight + s.shock}) · B {s.b} (윗팔 {s.upper}, 아래팔 {s.lower}, 손목 {s.wrist}, 손잡이 {s.coupling}) · 행동 {s.activity}</span></> : '사진이나 작업 모습을 보고 가장 힘든 자세를 골라 주세요. 하나라도 고르면 점수가 나옵니다.'}</p>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 xl:grid-cols-2">{REBA_PARTS.map((p) => (
        <div key={p} className="space-y-1"><Pick name={REBA[p].label} value={u.reba ? r.score[p] : null} onChange={(v) => set((x) => { x.score[p] = v; })} options={REBA[p].choices.map((o) => ({ value: o.score, label: o.label }))} />
          <div className="flex flex-wrap gap-x-4">{REBA[p].adds.map((a) => <Check key={a.key} on={r.adds.includes(a.key)} onChange={(on) => toggle(a.key, on)}>{a.label} ({a.score > 0 ? '+' : ''}{a.score})</Check>)}</div></div>
      ))}<div><p className="text-sm font-medium">행동 점수</p>{ACTIVITY.map((a) => <Check key={a.key} on={r.adds.includes(a.key)} onChange={(on) => toggle(a.key, on)}>{a.label} (+1)</Check>)}</div></div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2"><Long name="현실태" rows={6} value={u.state} onChange={(v) => change((x) => { x.state = v; })} /><Long name="개선의견" rows={6} value={u.opinion} onChange={(v) => change((x) => { x.opinion = v; })} /></div>
      <section className="space-y-3"><h4 className={sectionTitle}>개선 그림 {u.drawings.length}/3</h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{u.drawings.map((d, i) => <figure key={i} className="overflow-hidden rounded-xl border border-stone-200">
          {/* 글자로 된 그림(SVG)이라 next/image가 필요 없다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={svgUrl(svgOf(d))} alt={d.label} className="aspect-[320/220] w-full bg-white object-contain" /><figcaption className="flex items-center gap-1 border-t border-stone-200 p-1.5"><input aria-label={`그림 ${i + 1} 설명`} value={d.label} maxLength={40} onChange={(e) => change((x) => { x.drawings[i].label = e.target.value; })} className={`${input} !px-2`} /><button type="button" aria-label={`그림 ${i + 1} 빼기`} onClick={() => change((x) => { x.drawings.splice(i, 1); })} className="grid size-10 shrink-0 place-items-center text-stone-500 hover:text-red-700"><Trash2 aria-hidden className="size-4" /></button></figcaption></figure>)}</div>
        {u.drawings.length < 3 && <label className={`${label} max-w-xs`}><span>기본 그림에서 고르기</span><select value="" onChange={(e) => { const figure = e.target.value as FigureKey; if (figure) change((x) => { x.drawings.push({ label: FIGURES[figure], figure }); }); }} className={input}><option value="">그림 고르기</option>{Object.entries(FIGURES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
      </section>
    </div>
  );
}

function Plan({ c, edit, editUnit, id, save, ai, stats }: Shared & { stats: ReturnType<typeof statistics> }) {
  const [check, setCheck] = useState<{ busy: boolean; error?: string; made?: LawCheck; today?: string }>({ busy: false });
  const rows = priorities(c, stats).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const look = async () => {
    setCheck({ busy: true });
    if (!(await save())) { setCheck({ busy: false, error: '저장하지 못해 멈췄습니다.' }); return; }
    try { const r = await aiLaw(id); setCheck(r.ok ? { busy: false, made: r.check, today: r.today } : { busy: false, error: r.message }); } catch { setCheck({ busy: false, error: 'AI와 연결이 끊겼습니다. 다시 눌러 주세요.' }); }
  };
  return (
    <>
      <section className="space-y-3"><h3 className={sectionTitle}>법적 사항 준수여부</h3>{COMPLIANCE.map((k) => <div key={k.key} className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3 text-sm"><p className="min-w-0 flex-1 basis-72"><strong className="block">{k.law}</strong><span className="whitespace-pre-line text-stone-700">{k.text}</span></p><Pick hidden name={k.law} value={c.compliance[k.key] ?? null} onChange={(v) => edit((d) => { d.compliance[k.key] = v; })} options={[{ value: 'good', label: '양호' }, { value: 'poor', label: '미흡' }]} /></div>)}</section>
      <section className="space-y-3"><h3 className={sectionTitle}>작업환경 개선계획</h3>{!rows.length && <p className="text-sm">부담작업을 체크하면 여기에 나옵니다.</p>}
        {rows.map(({ job, unit: u, rank, score, rate }) => (
          <div key={u.id} className="space-y-3 rounded-xl border border-stone-200 p-4"><p className="text-sm"><strong>{rank ? `${rank}순위 · ` : ''}{u.name}</strong> <span className="text-stone-600">{job.process} · 총점수 {score || '-'} · 증상호소 비율 {rate === null ? '-' : `${rate}%`}</span></p>
            <div className={pair}><Long name="문제점" rows={3} max={400} value={u.problem} onChange={(v) => editUnit(u.id, (x) => { x.problem = v; })} /><Long name="개선방안" rows={3} max={400} value={u.solution} onChange={(v) => editUnit(u.id, (x) => { x.solution = v; })} /></div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3"><Text name="근로자 의견" value={u.says} onChange={(v) => editUnit(u.id, (x) => { x.says = v; })} /><Text name="추진 일정" value={u.schedule} max={60} hint="예: 2027년 7월" onChange={(v) => editUnit(u.id, (x) => { x.schedule = v; })} /><Text name="개선 비용(천원)" value={u.cost} max={20} onChange={(v) => editUnit(u.id, (x) => { x.cost = v; })} /></div></div>
        ))}</section>
      <section className="space-y-3"><h3 className={sectionTitle}>보고서 2쪽 법규 글</h3>
        <p className="text-sm text-stone-600">{c.law.checked.replaceAll('-', '. ')}에 공식 자료로 확인한 글입니다. 조사하는 해에 바뀐 것이 없는지 다시 확인하세요.</p>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={!ai || check.busy} onClick={() => void look()} className={secondaryButton}><Sparkles aria-hidden className="size-4" />{check.busy ? '공식 사이트를 확인하는 중… (1~3분)' : 'AI로 바뀐 법규 확인'}</button><a href="https://www.law.go.kr/법령/산업안전보건기준에관한규칙" target="_blank" rel="noreferrer" className={secondaryButton}>국가법령정보센터 열기</a></div>
        {check.error && <p role="alert" className="text-sm text-red-700">{check.error}</p>}
        {check.made && <div role="status" className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm"><p className="font-semibold">{check.made.changed ? '바뀐 내용이 있습니다. 읽어 보고 넣어 주세요.' : '바뀐 내용을 찾지 못했습니다.'}</p><p>{check.made.summary}</p>
          {check.made.changed && check.made.sections.map((s, i) => JSON.stringify(s) !== JSON.stringify(c.law.sections[i]) && <div key={s.title} className="rounded-lg bg-white p-3"><strong>{s.title} · {s.law}</strong><ul className="mt-1 list-disc pl-5">{s.items.map((t) => <li key={t}>{t}</li>)}</ul></div>)}
          <ul className="text-xs">{check.made.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.title || s.url}</a></li>)}</ul>
          <button type="button" className={primaryButton} onClick={() => { const made = check.made!; edit((d) => { d.law = { checked: check.today!, sections: made.sections }; }); setCheck({ busy: false }); }}>{check.made.changed ? '이 내용으로 바꾸기' : '확인한 날만 바꾸기'}</button></div>}
        <details className="rounded-xl border border-stone-200 px-4 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium">법규 글 직접 고치기</summary><div className="space-y-4 pb-4"><div className="max-w-xs"><Text name="확인한 날" type="date" value={c.law.checked} onChange={(v) => edit((d) => { if (v) d.law.checked = v; })} /></div>{c.law.sections.map((s, i) => <div key={i} className="space-y-2"><Text name={`${i + 1}. ${s.title}`} value={s.law} max={150} onChange={(v) => edit((d) => { d.law.sections[i].law = v; })} /><textarea aria-label={`${s.title} 내용`} rows={3} value={s.items.join('\n')} onChange={(e) => edit((d) => { d.law.sections[i].items = e.target.value.split('\n'); })} className={`${input} py-2.5`} /></div>)}</div></details>
      </section>
    </>
  );
}

function Lesson({ c, edit, id, save, ai, onPrint }: Shared & { onPrint: () => void }) {
  const [state, setState] = useState<{ busy: boolean; message?: string; bad?: boolean }>({ busy: false });
  const x = c.education;
  const set = (more: Partial<Content['education']>) => edit((d) => { Object.assign(d.education, more); });
  const make = async () => {
    setState({ busy: true });
    if (!(await save())) { setState({ busy: false, message: '저장하지 못해 멈췄습니다.', bad: true }); return; }
    try { const r = await aiHandout(id); if (r.ok) set({ handout: r.handout }); setState({ busy: false, message: r.ok ? 'AI 초안을 넣었습니다. 읽어 보고 인쇄해 주세요.' : r.message, bad: !r.ok }); } catch { setState({ busy: false, message: 'AI와 연결이 끊겼습니다. 다시 눌러 주세요.', bad: true }); }
  };
  return (
    <>
      <section className="space-y-3"><h3 className={sectionTitle}>{c.year}년 교육자료 (A4 2장)</h3>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={!ai || state.busy} onClick={() => void make()} className={primaryButton}><Sparkles aria-hidden className="size-4" />{state.busy ? 'AI가 만드는 중… (1분 안팎)' : 'AI로 올해 교육자료 만들기'}</button><button type="button" disabled={state.busy} onClick={() => set({ handout: basicHandout(c) })} className={secondaryButton}>AI 없이 기본 자료 넣기</button>{x.handout && <button type="button" onClick={onPrint} className={secondaryButton}><Printer aria-hidden className="size-4" />교육자료 인쇄</button>}</div>
        {!ai && <p className="text-sm text-stone-600">AI 키를 넣으면 켜집니다. 기본 자료에도 올해 체크한 부담작업이 들어갑니다.</p>}
        {state.message && <p role={state.bad ? 'alert' : 'status'} className={`text-sm ${state.bad ? 'text-red-700' : 'text-green-700'}`}>{state.message}</p>}
        {x.handout && <details className="rounded-xl border border-stone-200 px-4 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium">교육자료 글 고치기</summary><div className="space-y-4 pb-4"><Text name="제목" value={x.handout.title} max={60} onChange={(v) => edit((d) => { d.education.handout!.title = v; })} /><Text name="머리말" value={x.handout.lead} onChange={(v) => edit((d) => { d.education.handout!.lead = v; })} />{x.handout.blocks.map((b, i) => <div key={i} className="space-y-2"><Text name={`${i + 1}번 묶음`} value={b.heading} max={80} onChange={(v) => edit((d) => { d.education.handout!.blocks[i].heading = v; })} /><textarea aria-label={`${b.heading} 내용`} rows={4} value={b.lines.join('\n')} onChange={(e) => edit((d) => { d.education.handout!.blocks[i].lines = e.target.value.split('\n'); })} className={`${input} py-2.5`} /></div>)}</div></details>}
      </section>
      <section className="space-y-4"><h3 className={sectionTitle}>교육지원보고서</h3>
        <Pick name="교육 구분" value={x.type} onChange={(type) => set({ type })} options={EDU_TYPES.map((t) => ({ value: t, label: t }))} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"><Text name="교육일" type="date" value={x.on} onChange={(on) => set({ on })} /><Text name="교육 시간" value={x.hours} max={10} hint="예: 1" onChange={(hours) => set({ hours })} /><Text name="교육장소" value={x.place} max={60} onChange={(place) => set({ place })} /><Text name="교육진행자" value={x.teacher} max={60} onChange={(teacher) => set({ teacher })} /><Text name="지원기관(있을 때만)" value={x.agency} max={60} onChange={(agency) => set({ agency })} /><Text name="교육 불참 사유" value={x.absent} max={100} onChange={(absent) => set({ absent })} /></div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><Num name="대상자 남" value={x.men} unit="명" onChange={(men) => set({ men })} /><Num name="대상자 여" value={x.women} unit="명" onChange={(women) => set({ women })} /><Num name="실시자 남" value={x.doneMen} unit="명" onChange={(doneMen) => set({ doneMen })} /><Num name="실시자 여" value={x.doneWomen} unit="명" onChange={(doneWomen) => set({ doneWomen })} /></div>
        <p className="text-sm text-stone-600">참석자 명단에는 조사 대상 직원의 이름과 부서가 들어가고, 날인은 인쇄한 뒤 받습니다.</p>
      </section>
      <section className="space-y-3"><h3 className={sectionTitle}>교육사진 {x.photos.length}/2</h3>
        <div className={pair}>{x.photos.map((p, i) => <figure key={p.file} className="space-y-2">
          {/* 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/msk-files/${p.file}`} alt={`교육사진 ${i + 1}`} className="w-full rounded-xl border border-stone-200" /><Text name="사진 설명" value={p.text} max={100} onChange={(v) => edit((d) => { d.education.photos[i].text = v; })} /><button type="button" onClick={() => edit((d) => { d.education.photos.splice(i, 1); })} className={plain}>사진 빼기</button></figure>)}</div>
        {x.photos.length < 2 && <PhotoButton survey={id} text="교육사진 올리기" onAdd={(p) => edit((d) => { if (d.education.photos.length < 2) d.education.photos.push({ ...p, text: '' }); })} />}
      </section>
    </>
  );
}
