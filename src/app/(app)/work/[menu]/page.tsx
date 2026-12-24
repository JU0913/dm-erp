import { ExternalLink, Paperclip, Plus, Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/no-access';
import { sectionTitle, td, th } from '@/components/ui/board';
import { Fields } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Badge, Loading, SplitView } from '@/components/ui/split-view';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { registerScreen } from '@/config/menu';
import { findRegister, registerPath, statusesOf, type Register, type RegisterKey } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { RISK_GUIDE, RISKS } from '@/lib/tasks';
import {
  byUrgency, canRepeat, dayOf, EVIDENCES, inPeriod, inState, isClosed, isPeriod, isRegisterKey, isState, matchesText, needsAction, PAPERS, PERIODS, showValue, STATES, workHref, workState, type WorkRecord,
} from '@/lib/work';
import { canSeeWork, readWork, readWorkFiles } from '@/lib/work-data';
import { addWorkFile, deleteWork, deleteWorkFile, finishWork, reopenWork, saveWork } from '../actions';

type Query = { id?: string; q?: string; state?: string; period?: string; new?: string; edit?: string; done?: string; from?: string; due?: string };
type Props = { params: Promise<{ menu: string }>; searchParams: Promise<Query> };
type Person = { id: string; name: string; left_on: string | null };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${findRegister((await params).menu)?.label ?? '관리대장'} | 디엠 ERP` };
}
const label = 'block space-y-1.5 text-sm font-medium';
const pair = 'grid grid-cols-1 gap-4 sm:grid-cols-2';
const Need = () => <span className="text-red-700"> (필수)</span>;

async function WorkForm({ menu, register, record, source, due, equipment, people }: {
  menu: RegisterKey; register: Register; record?: WorkRecord; source?: WorkRecord; due?: string; equipment: WorkRecord[]; people: Person[];
}) {
  const field = register.fields.filter((f) => f.required);
  const more = register.fields.filter((f) => !f.required);
  // 이어 만드는 개선조치는 원래 기록의 위험요인과 설비를 그대로 받는다.
  const values = record?.data ?? (source ? { hazard: source.data.hazard ?? null } : {});
  const statuses = statusesOf(register);
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{register.label} {record ? '수정' : '등록'}</h2>
        <Link href={record ? workHref(record) : registerPath(menu)} className="inline-flex min-h-10 items-center text-sm text-stone-600 hover:underline">닫기</Link></div>
      {source && <p className="mb-3 text-sm text-stone-600">&lsquo;{source.title}&rsquo;({findRegister(source.menu)?.label})에서 이어 만듭니다.</p>}
      <SaveForm action={saveWork} submitLabel="저장" sticky>
        <input type="hidden" name="menu" value={menu} />
        {record && <input type="hidden" name="id" value={record.id} />}
        {source && <input type="hidden" name="source_id" value={source.id} />}
        <h3 className={sectionTitle}>기본정보</h3>
        <label className={label}><span>{register.title}<Need /></span><input name="title" required maxLength={200} defaultValue={record?.title ?? ''} className={input} /></label>
        <div className={pair}>
          {register.due && <label className={label}><span>{register.due}{register.kind === 'task' && <Need />}</span><input name="due_on" type="date" required={register.kind === 'task'} defaultValue={record?.due_on ?? due ?? ''} className={input} /></label>}
          <label className={label}><span>상태</span><select name="status" defaultValue={record?.status ?? statuses[0]} className={input}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        {register.equipment && (
          <label className={label}><span>설비{register.equipment === 'required' && <Need />}</span>
            <select name="equipment_id" required={register.equipment === 'required'} defaultValue={record?.equipment_id ?? source?.equipment_id ?? ''} className={input}>
              <option value="">{equipment.length ? '고르지 않음' : '설비대장에 등록한 설비가 없습니다'}</option>
              {equipment.map((e) => <option key={e.id} value={e.id}>{[e.title, e.data.number, e.data.place].filter(Boolean).join(' · ')}</option>)}
            </select>
          </label>
        )}
        {register.equipment && equipment.length === 0 && <p className="text-sm text-stone-600">설비는 <Link href={`${registerPath('equipment')}?new`} className="font-medium text-orange-700 underline">설비대장</Link>에 한 번만 등록하면 여러 메뉴에서 함께 씁니다.</p>}
        <Fields fields={field} values={values} />
        {more.length > 0 && (
          <><h3 className={`${sectionTitle} pt-0`}>자세한 내용 <span className="font-normal text-stone-500">(아는 것만)</span></h3><Fields fields={more} values={values} /></>
        )}
        <h3 className={sectionTitle}>담당·서류</h3>
        <div className={pair}>
          <label className={label}><span>담당</span><select name="owner_id" defaultValue={record?.owner_id ?? ''} className={input}><option value="">정하지 않음</option>{people.filter((p) => !p.left_on || p.id === record?.owner_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className={label}><span>위험도 (늦었을 때의 피해)</span><select name="risk" defaultValue={record?.risk ?? '보통'} className={input}>{RISKS.map((r) => <option key={r} value={r}>{r}: {RISK_GUIDE[r]}</option>)}</select></label>
          <label className={label}><span>종이 서류</span><select name="paper" defaultValue={record?.paper ?? '필요 없음'} className={input}>{PAPERS.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className={label}><span>보관 위치</span><input name="paper_place" maxLength={200} defaultValue={record?.paper_place} placeholder="받았으면 적기. 예: 안전 서류철 3번" className={input} /></label>
        </div>
        <label className={label}><span>특이사항</span><textarea name="note" maxLength={2000} rows={3} defaultValue={record?.note} className={`${input} py-2.5`} /></label>
        <p className="text-sm text-stone-500">파일은 저장한 뒤 필요할 때만 올리면 됩니다.</p>
      </SaveForm>
    </>
  );
}

function FinishForm({ record, register, today, files }: { record: WorkRecord; register: Register; today: string; files: number }) {
  return (
    <>
      <h2 className="text-lg font-bold">완료 처리</h2>
      <p className="mb-4 text-sm text-stone-600">{record.title}</p>
      <SaveForm action={finishWork} submitLabel="완료로 저장">
        <input type="hidden" name="id" value={record.id} />
        <label className={label}><span>끝낸 날<Need /></span><input name="done_on" type="date" required max={today} defaultValue={today} className={input} /></label>
        <fieldset className="space-y-1 text-sm">
          <legend className="mb-1 font-medium">무엇으로 확인했나요<Need /></legend>
          {EVIDENCES.map((e) => (
            <label key={e} className="flex min-h-10 items-center gap-2"><input type="radio" name="evidence" value={e} required className="size-4 accent-orange-600" />{e}
              <span className="text-stone-500">{e === '종이 서류' ? '아래에 보관 위치를 적습니다' : e === '첨부 파일' ? (files ? `올린 파일 ${files}개` : '먼저 파일을 올려야 합니다') : '확인한 내용을 적습니다'}</span></label>
          ))}
        </fieldset>
        <label className={label}><span>종이 서류 보관 위치</span><input name="place" maxLength={200} defaultValue={record.paper_place} className={input} /></label>
        <label className={label}><span>확인한 내용</span><textarea name="evidence_note" maxLength={500} rows={2} className={`${input} py-2.5`} /></label>
        {canRepeat(register) && (
          <label className={label}><span>다음 {register.due}</span><input name="next_due" type="date" className={input} />
            <span className="block font-normal text-stone-500">되풀이되는 일이면 적으세요. 같은 내용으로 다음 업무가 만들어집니다.</span></label>
        )}
      </SaveForm>
      <Link href={workHref(record)} className="mt-4 inline-flex min-h-10 items-center text-sm text-stone-600 hover:underline">완료하지 않고 돌아가기</Link>
    </>
  );
}

const Row = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[7.5rem_1fr] border-b border-stone-200 last:border-b-0"><dt className="bg-stone-50 px-3 py-2 text-stone-600">{name}</dt><dd className="whitespace-pre-wrap px-3 py-2">{children}</dd></div>
);

async function Detail({ record, register, all, today, people }: { record: WorkRecord; register: Register; all: WorkRecord[]; today: string; people: Person[] }) {
  const files = await readWorkFiles(await createClient(), record.id);
  const equipment = all.find((r) => r.id === record.equipment_id);
  const source = all.find((r) => r.id === record.source_id);
  const actions = all.filter((r) => r.source_id === record.id);
  const history = record.menu === 'equipment' ? all.filter((r) => r.equipment_id === record.id).sort((a, b) => dayOf(b).localeCompare(dayOf(a))) : [];
  const owner = people.find((p) => p.id === record.owner_id);
  const filled = register.fields.filter((f) => showValue(f, record.data[f.key]) !== '');
  const blank = register.fields.filter((f) => !filled.includes(f));
  const none = <span className="text-stone-400">없음</span>;
  const linked = (r: WorkRecord) => <Link href={workHref(r)} className="text-orange-700 underline">{r.title}</Link>;
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="text-lg font-bold">{record.title}</h2><p className="text-sm text-stone-600">{register.label}</p></div>
          <Badge>{workState(record, today)}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {record.status !== '완료' && <Link href={`${workHref(record)}&edit`} className={secondaryButton}>수정</Link>}
          <a href={`/print/work/${record.menu}?id=${record.id}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />미리보기 · 출력</a>
          <ConfirmButton action={deleteWork} id={record.id} label="삭제" question={`'${record.title}'을(를) 삭제할까요?`} />
        </div>
      </div>
      {needsAction(record, all) && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">조치가 필요하다고 적었는데 이어진 개선조치가 없습니다. 아래에서 만들어 주세요.</p>}
      <section>
        <h3 className={sectionTitle}>기본정보</h3>
        <dl className="overflow-hidden rounded-xl border border-stone-200 text-sm">
          {register.due && <Row name={register.due}>{record.due_on ? formatDay(record.due_on) : none}</Row>}
          {register.equipment && <Row name="설비">{equipment ? linked(equipment) : none}</Row>}
          {filled.map((f) => <Row key={f.key} name={f.label}>{showValue(f, record.data[f.key])}</Row>)}
          <Row name="담당">{owner?.name ?? none}</Row>
          <Row name="위험도">{record.risk}</Row>
          {source && <Row name="이어진 기록">{linked(source)} ({findRegister(source.menu)?.label})</Row>}
        </dl>
        {blank.length > 0 && <p className="mt-2 text-xs text-stone-500">비어 있는 칸: {blank.map((f) => f.label).join(', ')}</p>}
      </section>
      <section>
        <h3 className={sectionTitle}>서류·첨부</h3>
        <p className="text-sm">종이 서류: {record.paper}{record.paper_place && ` · ${record.paper_place}`}</p>
        {files.length > 0 && (
          <ul className="mt-2 divide-y divide-stone-100 rounded-xl border border-stone-200 text-sm">
            {files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <a href={`/api/work-files/${f.id}`} target="_blank" className="flex min-w-0 flex-1 items-center gap-2 text-orange-700 hover:underline"><Paperclip aria-hidden className="size-4 shrink-0" /><span className="truncate">{f.name}</span></a>
                <a href={`/api/work-files/${f.id}?download`} className="px-2 text-xs text-stone-600 hover:underline">내려받기</a>
                <ConfirmButton action={deleteWorkFile} id={f.id} label="삭제" question={`'${f.name}' 파일을 삭제할까요?`} />
              </li>
            ))}
          </ul>
        )}
        <details className="mt-2 text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-medium text-orange-700">파일 올리기 (필요할 때만)</summary>
          <SaveForm action={addWorkFile} submitLabel="올리기">
            <input type="hidden" name="id" value={record.id} />
            <label className={label}><span>PDF나 사진 (20MB까지)</span><input name="file" type="file" required accept="application/pdf,image/png,image/jpeg,image/webp" className="block w-full text-sm font-normal file:mr-3 file:min-h-10 file:rounded-xl file:border-0 file:bg-stone-100 file:px-4 file:font-medium" /></label>
            <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="masked" required className="size-4 accent-orange-600" />주민등록번호가 없거나 가렸습니다</label>
          </SaveForm>
        </details>
      </section>
      {record.note && <section><h3 className={sectionTitle}>특이사항</h3><p className="whitespace-pre-wrap text-sm">{record.note}</p></section>}
      {register.hazard && (
        <section>
          <h3 className={sectionTitle}>개선조치</h3>
          {actions.length > 0 && <ul className="mb-2 divide-y divide-stone-100 text-sm">{actions.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2">{linked(a)}<Badge>{workState(a, today)}</Badge></li>)}</ul>}
          <Link href={`${registerPath('risk-actions')}?new&from=${record.id}`} className={secondaryButton}>개선조치 만들기</Link>
        </section>
      )}
      {record.menu === 'equipment' && (
        <section>
          <h3 className={sectionTitle}>점검·수리 이력 {history.length}건</h3>
          {history.length === 0 && <p className="text-sm text-stone-500">점검, 검사, 수리, 교체를 적을 때 이 설비를 고르면 여기에 모입니다.</p>}
          <ul className="divide-y divide-stone-100 text-sm">{history.map((h) => <li key={h.id} className="flex items-center justify-between gap-3 py-2"><span>{linked(h)}<span className="block text-xs text-stone-500">{findRegister(h.menu)?.label} · {dayOf(h)}</span></span><Badge>{workState(h, today)}</Badge></li>)}</ul>
        </section>
      )}
      {register.kind === 'task' && (
        <section className="border-t border-stone-200 pt-4">
          {record.status === '완료' ? (
            <div className="space-y-3 text-sm">
              <p><strong>{formatDay(record.done_on!)} 완료</strong> · {record.evidence}{record.evidence === '종이 서류' && ` (${record.paper_place})`}{record.evidence_note && <span className="block text-stone-600">{record.evidence_note}</span>}</p>
              <ConfirmButton action={reopenWork} id={record.id} label="완료 취소" tone="secondary" question="완료를 취소하고 진행 중으로 되돌릴까요? 다음 차례로 만든 업무는 그대로 남습니다." />
            </div>
          ) : <Link href={`${workHref(record)}&done`} className={`w-full ${primaryButton}`}>완료 처리</Link>}
        </section>
      )}
    </div>
  );
}

async function Work({ params, searchParams }: Props) {
  const { menu } = await params;
  const register = findRegister(menu);
  if (!register || !isRegisterKey(menu)) notFound();
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const query = await searchParams;
  const supabase = await createClient();
  const title = registerScreen(menu)?.label ?? register.label;
  if (!(await canSeeWork(supabase, menu))) {
    return (
      <div className="mx-auto max-w-xl space-y-3 text-sm"><h1 className="text-xl font-bold">{title}</h1>
        <p className={card}>개인정보가 많은 메뉴라 따로 지정받은 사람만 볼 수 있습니다. <Link href="/settings/users" className="font-medium text-orange-700 underline">사용자·권한</Link>에서 &lsquo;볼 수 있게 하기&rsquo;를 누르세요.</p></div>
    );
  }
  const today = todayInSeoul();
  const [all, staff] = await Promise.all([readWork(supabase), supabase.from('employees').select('id, name, left_on').is('deleted_at', null).order('name')]);
  const people: Person[] = staff.data ?? [];
  const records = all.filter((r) => r.menu === menu).sort(byUrgency);
  const q = (query.q ?? '').trim().slice(0, 100);
  const state = isState(query.state) ? query.state : undefined;
  const period = isPeriod(query.period) ? query.period : undefined;
  const shown = records.filter((r) => inState(r, state, today, all) && inPeriod(dayOf(r), period, today) && matchesText(r, q));
  const keep = new URLSearchParams(Object.entries({ q, state: state ?? '', period: period ?? '' }).filter(([, v]) => v));
  const href = (extra: Record<string, string> = {}) => { const p = new URLSearchParams([...keep, ...Object.entries(extra)]); return p.size ? `${registerPath(menu)}?${p}` : registerPath(menu); };
  const selected = records.find((r) => r.id === query.id);
  const equipment = all.filter((r) => r.menu === 'equipment' && (r.status !== '종료' || r.id === selected?.equipment_id));
  const column = register.fields.find((f) => f.key === register.column);
  const source = query.from ? all.find((r) => r.id === query.from) : undefined;
  const form = { menu, register, equipment, people };
  const detail = query.new !== undefined ? <WorkForm key={`new-${source?.id}-${query.due}`} {...form} source={source} due={query.due} />
    : !selected ? undefined
      : query.edit !== undefined && selected.status !== '완료' ? <WorkForm key={`edit-${selected.id}`} {...form} record={selected} />
        : query.done !== undefined && register.kind === 'task' && !isClosed(selected) ? <FinishForm key={`done-${selected.id}`} record={selected} register={register} today={today} files={(await readWorkFiles(supabase, selected.id)).length} />
          : <Detail key={selected.id} record={selected} register={register} all={all} today={today} people={people} />;
  const hasResult = register.fields.some((f) => f.key === 'result' && f.options?.includes('조치 필요'));
  const cards = ([undefined, 'open', 'overdue', register.due ? 'soon' : undefined, hasResult ? 'action' : 'paper', 'done'] as const).filter((s, i) => i === 0 || s);
  return (
    <SplitView
      title={title}
      backHref={href()}
      actions={
        <div className="flex gap-2">
          <a href={`/print/work/${menu}?${keep}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />관리대장 출력</a>
          <Link href={`${registerPath(menu)}?new`} className={primaryButton}><Plus aria-hidden className="size-4" />등록</Link>
        </div>
      }
      detail={detail}
      list={
        <>
          <ul aria-label="업무 현황" className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
            {cards.map((s) => {
              const count = records.filter((r) => inState(r, s, today, all)).length;
              return (
                <li key={s ?? 'all'}><Link href={s ? `${registerPath(menu)}?state=${s}` : registerPath(menu)} aria-current={state === s ? 'true' : undefined} className={`block px-3 py-2 text-sm ${state === s ? 'bg-orange-50 text-orange-800' : 'bg-white hover:bg-stone-50'}`}>
                  <span className="block whitespace-nowrap text-xs text-stone-600">{s ? STATES[s] : '전체'}</span><strong className={`text-lg tabular-nums ${count && (s === 'overdue' || s === 'action') ? 'text-red-700' : ''}`}>{count}</strong><span className="text-xs text-stone-500">건</span></Link></li>
              );
            })}
          </ul>
          {register.hint && (
            <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm text-stone-800">{register.hint.text}
              {register.hint.links?.map((l) => <Link key={l.href} href={l.href} className="ml-2 inline-flex items-center gap-1 font-medium text-orange-700 underline">{l.label}<ExternalLink aria-hidden className="size-3" /></Link>)}</p>
          )}
          <section aria-label="관리대장" className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <form key={keep.toString()} action={registerPath(menu)} className="flex flex-wrap items-center gap-2 border-b border-stone-200 p-3">
              <input name="q" defaultValue={q} aria-label="검색" placeholder="이름, 내용, 보관 위치 검색" className={`${input} basis-40 sm:flex-1`} />
              <select name="period" defaultValue={period ?? ''} aria-label="기간" className={`${input} !w-auto flex-1 sm:flex-none`}><option value="">전체 기간</option>{Object.entries(PERIODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <select name="state" defaultValue={state ?? ''} aria-label="상태" className={`${input} !w-auto flex-1 sm:flex-none`}><option value="">전체 상태</option>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <button className={secondaryButton}>찾기</button>
              {keep.size > 0 && <Link href={registerPath(menu)} className="px-1 text-sm text-stone-600 hover:underline">조건 지우기</Link>}
            </form>
            {shown.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-stone-600">{records.length ? '조건에 맞는 기록이 없습니다.' : '아직 등록한 기록이 없습니다. 오른쪽 위 등록을 누르세요.'}</p>
            ) : (
              <table className="w-full table-fixed text-sm">
                <thead className="bg-stone-50"><tr><th className={th}>{register.title}</th>{column && <th className={`${th} hidden w-[22%] sm:table-cell`}>{column.label}</th>}{register.due && <th className={`${th} hidden w-28 sm:table-cell`}>기한</th>}<th className={`${th} w-24`}>상태</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {shown.map((r) => (
                    <tr key={r.id} className={r.id === selected?.id ? 'bg-orange-50' : 'hover:bg-stone-50'}>
                      <td className="align-middle"><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected?.id ? 'true' : undefined} className="block px-3 py-2.5 font-medium"><span className="block truncate">{r.title}</span>{r.due_on && <span className="block text-xs font-normal tabular-nums text-stone-500 sm:hidden">{r.due_on}까지</span>}</Link></td>
                      {column && <td className={`${td} hidden truncate text-stone-600 sm:table-cell`}>{showValue(column, r.data[column.key])}</td>}
                      {register.due && <td className={`${td} hidden whitespace-nowrap tabular-nums text-stone-600 sm:table-cell`}>{r.due_on ?? '-'}</td>}
                      <td className={td}><Badge>{needsAction(r, all) ? '조치 필요' : workState(r, today)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      }
    />
  );
}

export default function WorkPage(props: Props) {
  return <Loading><Work {...props} /></Loading>;
}
