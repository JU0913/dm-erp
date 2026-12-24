// 근골격계 유해요인조사의 내용(JSON)과 계산. 화면, 서버, 인쇄가 함께 쓴다.
import {
  ACTIVITY, burden, BURDENS, CHANGES, COMPLIANCE, DEPTS, FIGURES, HAZARDS, KINDS, LAW_CHECKED, LAWS, PART_KEYS, REBA, REBA_ADDS, REBA_PARTS,
  type ChangeKey, type ComplianceKey, type FigureKey, type Hazard, type LawSection, type Part, type RebaPart,
} from '@/config/msk';

export type Mark = { part: Part; x: number; y: number };
/** file은 msk_files의 id. w, h는 사진의 크기, x와 y는 너비와 높이를 1로 본 자리다. 사진 파일은 바꾸지 않고 표시만 따로 둔다. */
export type Photo = { file: string; w: number; h: number; marks: Mark[] };
export type Reba = { score: Record<RebaPart, number>; adds: string[] };
/** 기본 그림이면 figure, AI가 그린 것이면 svg. */
export type Drawing = { label: string; figure?: FigureKey; svg?: string };
export type Unit = {
  id: string; name: string; people: number; worker: string; burdens: number[]; load: number; freq: number;
  title: string; photos: Photo[]; hazards: { kind: Hazard; cause: string }[]; note: string;
  reba: Reba | null; state: string; opinion: string; drawings: Drawing[];
  problem: string; says: string; solution: string; schedule: string; cost: string;
};
export type Change = { kind: '' | 'none' | 'less' | 'more' | 'etc'; text: string };
export type Job = { id: string; dept: string; process: string; job: string; desc: string; note: string; changes: Record<ChangeKey, Change>; units: Unit[] };
export type Target = { id: string; name: string; dept: string };
export const EDU_TYPES = ['정기교육', '채용시', '작업내용변경시', '특별교육'] as const;
export type Handout = { title: string; lead: string; blocks: { heading: string; lines: string[] }[]; by: 'basic' | 'ai' };
export type Education = {
  type: (typeof EDU_TYPES)[number]; on: string; hours: string; place: string; teacher: string; agency: string; total: number; men: number; women: number; doneMen: number; doneWomen: number; absent: string;
  photos: { file: string; w: number; h: number; text: string }[]; handout: Handout | null;
};
export type Content = {
  year: number; kind: (typeof KINDS)[number]; on: string; investigator: string; manager: string; targets: Target[]; jobs: Job[];
  compliance: Partial<Record<ComplianceKey, 'good' | 'poor'>>; law: { checked: string; sections: LawSection[] }; education: Education;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const NO_CHANGE = (): Job['changes'] => Object.fromEntries(CHANGES.map((c) => [c.key, { kind: '', text: '' }])) as Job['changes'];
export const newUnit = (name = '', people = 0): Unit => ({
  id: uid(), name, people, worker: '', burdens: [], load: 0, freq: 0, title: '', photos: [], hazards: [], note: '', reba: null, state: '', opinion: '', drawings: [], problem: '', says: '', solution: '', schedule: '', cost: '',
});
export const newJob = (dept = '', process = '', job = '', desc = ''): Job => ({ id: uid(), dept, process, job, desc, note: '', changes: NO_CHANGE(), units: [] });
export const NEW_REBA = (): Reba => ({ score: { trunk: 1, neck: 1, legs: 1, load: 0, upper: 1, lower: 1, wrist: 1, coupling: 0 }, adds: [] });
const EMPTY_EDUCATION: Education = { type: '정기교육', on: '', hours: '1', place: '', teacher: '', agency: '', total: 0, men: 0, women: 0, doneMen: 0, doneWomen: 0, absent: '', photos: [], handout: null };

type Staff = { id: string; name: string; department: string; position: string; duty: string };
/** 직원명부의 부서·직책·업무에서 판금, 도장, 공장장을 찾는다. 공장장은 부서보다 먼저 본다. */
export function findTargets(staff: Staff[]): Target[] {
  const order = [...DEPTS].sort((a, b) => Number(b.dept === '공장장') - Number(a.dept === '공장장'));
  const found = staff.flatMap((s): Target[] => {
    const text = `${s.department} ${s.position} ${s.duty}`;
    const dept = order.find((d) => text.includes(d.match))?.dept;
    return dept ? [{ id: s.id, name: s.name, dept }] : [];
  });
  const rank = (t: Target) => DEPTS.findIndex((d) => d.dept === t.dept);
  return found.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'));
}
export const deptsOf = (c: Pick<Content, 'jobs' | 'targets'>) => [...new Set([...c.jobs.map((j) => j.dept), ...c.targets.map((t) => t.dept)].filter(Boolean))];

/** 새 조사. 지난 조사가 있으면 부서와 작업 이름만 이어받고, 매번 확인해야 하는 답은 비운다. */
export function newContent(year: number, staff: Staff[], last?: Content): Content {
  const targets = findTargets(staff);
  const count = (dept: string) => targets.filter((t) => t.dept === dept).length;
  const first = (dept: string) => targets.find((t) => t.dept === dept)?.name ?? '';
  const jobs = last?.jobs.length
    ? last.jobs.map((j) => ({ ...newJob(j.dept, j.process, j.job, j.desc), units: j.units.map((u) => ({ ...newUnit(u.name, count(j.dept)), worker: first(j.dept) })) }))
    : DEPTS.map((d) => ({ ...newJob(d.dept, d.process, d.job, d.desc), units: d.units.map((u) => ({ ...newUnit(u.name, count(d.dept)), worker: first(d.dept) })) }));
  return { year, kind: '정기', on: '', investigator: last?.investigator ?? '', manager: last?.manager ?? '', targets, jobs, compliance: {},
    law: { checked: LAW_CHECKED, sections: LAWS }, education: { ...EMPTY_EDUCATION, place: last?.education.place ?? '', total: targets.length } };
}

// ── 읽기: 브라우저나 AI가 보낸 값을 그대로 믿지 않고 모양과 길이를 맞춘다 ──
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').slice(0, max);
const int = (v: unknown, min: number, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(String(v))) ? String(v) : '');
const id = (v: unknown) => (/^[a-z0-9-]{4,40}$/.test(String(v)) ? String(v) : uid());
const file = (v: unknown) => (/^[0-9a-f-]{36}$/.test(String(v)) ? String(v) : '');
const ratio = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));
const isPart = (v: unknown): v is Part => (PART_KEYS as unknown[]).includes(v);

export const readMarks = (v: unknown): Mark[] => list(v, 8).flatMap((m) => { const r = obj(m); return isPart(r.part) ? [{ part: r.part, x: ratio(r.x), y: ratio(r.y) }] : []; });
export const readHazards = (v: unknown): Unit['hazards'] => list(v, 6).flatMap((h) => { const r = obj(h); const kind = HAZARDS.find((k) => k === r.kind); return kind ? [{ kind, cause: str(r.cause, 300) }] : []; });
export function readReba(v: unknown): Reba | null {
  if (!v || typeof v !== 'object') return null;
  const raw = obj(obj(v).score);
  const score = Object.fromEntries(REBA_PARTS.map((p) => [p, REBA[p].choices.find((c) => c.score === Number(raw[p]))?.score ?? REBA[p].choices[0].score])) as Reba['score'];
  const adds = [...new Set(list(obj(v).adds, 20).map(String))].filter((a) => REBA_ADDS.includes(a));
  return { score, adds: adds.includes('knee60') ? adds.filter((a) => a !== 'knee30') : adds };
}
/** 그림은 <img>로만 보여주므로 스크립트가 돌지 않는다. 그래도 바깥 주소와 스크립트가 든 것은 받지 않는다. */
export function readSvg(v: unknown): string | undefined {
  const svg = typeof v === 'string' ? v.trim() : '';
  if (svg.length > 40_000 || !/^<svg[\s>][\s\S]*<\/svg>$/.test(svg) || /<(script|foreignObject|image|iframe|style|use|animate|set)\b|\son\w+\s*=|(?:href|src)\s*=|url\(|<!|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/i.test(svg)) return undefined;
  return /\sxmlns=/.test(svg.slice(0, svg.indexOf('>'))) ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
}
export const readDrawings = (v: unknown): Drawing[] => list(v, 3).flatMap((d): Drawing[] => {
  const r = obj(d);
  const label = str(r.label, 40);
  if (typeof r.figure === 'string' && Object.hasOwn(FIGURES, r.figure)) return [{ label: label || FIGURES[r.figure as FigureKey], figure: r.figure as FigureKey }];
  const svg = readSvg(r.svg);
  return svg ? [{ label, svg }] : [];
});
export const readHandout = (v: unknown): Handout | null => {
  const r = obj(v);
  const blocks = list(r.blocks, 10).map((b) => ({ heading: str(obj(b).heading, 80), lines: list(obj(b).lines, 10).map((l) => str(l, 200)).filter(Boolean) })).filter((b) => b.heading || b.lines.length);
  return blocks.length ? { title: str(r.title, 60), lead: str(r.lead, 200), blocks, by: r.by === 'ai' ? 'ai' : 'basic' } : null;
};
export const readLaw = (v: unknown): LawSection[] => list(v, 5).map((s) => ({ title: str(obj(s).title, 60), law: str(obj(s).law, 150), items: list(obj(s).items, 6).map((i) => str(i, 400)).filter(Boolean) })).filter((s) => s.title && s.items.length);

function readUnit(v: unknown): Unit {
  const r = obj(v);
  return {
    id: id(r.id), name: str(r.name, 60), people: int(r.people, 0, 99), worker: str(r.worker, 60), burdens: [...new Set(list(r.burdens, 11).map((n) => int(n, 1, 11)))].sort((a, b) => a - b), load: int(r.load, 0, 5), freq: int(r.freq, 0, 5),
    title: str(r.title, 100), photos: list(r.photos, 2).flatMap((p) => { const x = obj(p); return file(x.file) ? [{ file: file(x.file), w: int(x.w, 1, 10_000), h: int(x.h, 1, 10_000), marks: readMarks(x.marks) }] : []; }),
    hazards: readHazards(r.hazards), note: str(r.note, 300), reba: readReba(r.reba), state: str(r.state, 1000), opinion: str(r.opinion, 1000), drawings: readDrawings(r.drawings),
    problem: str(r.problem, 400), says: str(r.says, 200), solution: str(r.solution, 400), schedule: str(r.schedule, 60), cost: str(r.cost, 20),
  };
}
export function readContent(v: unknown): Content {
  const r = obj(v);
  const [law, edu] = [obj(r.law), obj(r.education)];
  const sections = readLaw(law.sections);
  return {
    year: int(r.year, 2020, 2100), kind: KINDS.find((k) => k === r.kind) ?? '정기', on: day(r.on), investigator: str(r.investigator, 60), manager: str(r.manager, 60),
    targets: list(r.targets, 60).flatMap((t) => { const x = obj(t); return str(x.name, 50) ? [{ id: str(x.id, 60) || uid(), name: str(x.name, 50), dept: str(x.dept, 50) }] : []; }),
    jobs: list(r.jobs, 8).map((j) => {
      const x = obj(j);
      const changes = Object.fromEntries(CHANGES.map(({ key }) => { const c = obj(obj(x.changes)[key]); return [key, { kind: (['none', 'less', 'more', 'etc'] as const).find((k) => k === c.kind) ?? '', text: str(c.text, 60) }]; })) as Job['changes'];
      return { id: id(x.id), dept: str(x.dept, 50), process: str(x.process, 60), job: str(x.job, 80), desc: str(x.desc, 200), note: str(x.note, 500), changes, units: list(x.units, 4).map(readUnit) };
    }),
    compliance: Object.fromEntries(COMPLIANCE.flatMap(({ key }) => { const c = obj(r.compliance)[key]; return c === 'good' || c === 'poor' ? [[key, c]] : []; })),
    law: sections.length ? { checked: day(law.checked) || LAW_CHECKED, sections } : { checked: LAW_CHECKED, sections: LAWS },
    education: {
      type: EDU_TYPES.find((t) => t === edu.type) ?? '정기교육', on: day(edu.on), hours: str(edu.hours, 10), place: str(edu.place, 60), teacher: str(edu.teacher, 60), agency: str(edu.agency, 60), total: int(edu.total, 0, 999), men: int(edu.men, 0, 999), women: int(edu.women, 0, 999),
      doneMen: int(edu.doneMen, 0, 999), doneWomen: int(edu.doneWomen, 0, 999), absent: str(edu.absent, 100),
      photos: list(edu.photos, 2).flatMap((p) => { const x = obj(p); return file(x.file) ? [{ file: file(x.file), w: int(x.w, 1, 10_000), h: int(x.h, 1, 10_000), text: str(x.text, 100) }] : []; }), handout: readHandout(edu.handout),
    },
  };
}
/** 저장할 글을 모두 모은다. 주민등록번호가 들어 있는지 볼 때 쓴다. */
export const textsOf = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(textsOf) : v && typeof v === 'object' ? Object.values(v).flatMap(textsOf) : []);

// ── REBA 점수 ───────────────────────────────────────────────
const A = ['123412343356', '234534564567', '245645675678', '356756786789', '467867897899'];
const B = ['122123', '123234', '345455', '455567', '678788', '788899'];
const C = ['111233456777', '122344566778', '233345677888', '344456788999', '444567889999'].map((r) => r.split('').map(Number)).concat([
  [6, 6, 6, 7, 8, 8, 9, 9, 10, 10, 10, 10], [7, 7, 7, 8, 9, 9, 9, 10, 10, 11, 11, 11], [8, 8, 8, 9, 10, 10, 10, 10, 10, 11, 11, 11], [9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12],
  [10, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12, 12], [11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12], Array<number>(12).fill(12)]);
export function rebaScore(r: Reba) {
  const add = (part: RebaPart) => REBA[part].adds.reduce((n, a) => n + (r.adds.includes(a.key) ? a.score : 0), 0);
  const part = (p: RebaPart, max: number) => Math.min(max, Math.max(1, r.score[p] + add(p)));
  const [trunk, neck, legs, upper, lower, wrist] = [part('trunk', 5), part('neck', 3), part('legs', 4), part('upper', 6), part('lower', 2), part('wrist', 3)];
  const [weight, shock] = [r.score.load, add('load')];
  const postureA = Number(A[trunk - 1][(neck - 1) * 4 + legs - 1]);
  const postureB = Number(B[upper - 1][(lower - 1) * 3 + wrist - 1]);
  const [a, b] = [postureA + weight + shock, postureB + r.score.coupling];
  const table = C[Math.min(12, a) - 1][Math.min(12, b) - 1];
  const activity = ACTIVITY.filter((x) => r.adds.includes(x.key)).length;
  return { trunk, neck, legs, weight, shock, postureA, a, upper, lower, wrist, coupling: r.score.coupling, postureB, b, table, activity, total: table + activity };
}
export const rebaLevel = (total: number) => (total <= 1 ? { risk: '무시할 만함', act: '개선 필요 없음' } : total <= 3 ? { risk: '낮음', act: '필요하면 개선' } : total <= 7 ? { risk: '보통', act: '더 조사하고 곧 개선' }
  : total <= 10 ? { risk: '높음', act: '조사하고 빨리 개선' } : { risk: '매우 높음', act: '바로 개선' });

// ── 증상조사표 ──────────────────────────────────────────────
export const DURATIONS = ['1일 미만', '1일~1주일 미만', '1주일~1달 미만', '1달~6개월 미만', '6개월 이상'] as const;
export const PAINS = ['약한 통증', '중간 통증', '심한 통증', '매우 심한 통증'] as const;
export const OFTEN = ['6개월에 1번', '2~3달에 1번', '1달에 1번', '1주일에 1번', '매일'] as const;
export const BURDEN_FEEL = ['전혀 힘들지 않음', '견딜만 함', '약간 힘듦', '힘듦', '매우 힘듦'] as const;
export type Pain = { long: number; pain: number; often: number };
/** 통계에 쓰는 답만 둔다. 휴대폰, 결혼, 질병 이력 등 나머지 답은 종이로만 보관한다. */
export type Answers = { sex: '' | '남' | '여'; age: number; career: number; months: number; feel: number; parts: Partial<Record<Part, Pain>> };
export type Answer = { person: string; dept: string; answers: Answers };
export function readAnswers(v: unknown): Answers {
  const r = obj(v);
  const parts = Object.fromEntries(PART_KEYS.flatMap((p) => { const x = obj(r.parts)[p]; if (!x) return []; const o = obj(x); return [[p, { long: int(o.long, 0, 4), pain: int(o.pain, 0, 3), often: int(o.often, 0, 4) }]]; }));
  return { sex: r.sex === '남' || r.sex === '여' ? r.sex : '', age: int(r.age, 0, 99), career: int(r.career, 0, 900), months: int(r.months, 0, 900), feel: int(r.feel, 0, 5), parts };
}
export type Level = 'good' | 'watch' | 'pain';
export const LEVELS: Record<Level, string> = { good: '양호', watch: '관리대상자', pain: '통증호소자' };
/**
 * 보내주신 양식 16쪽의 NIOSH 기준.
 * 심한 통증인데 기간과 빈도 가운데 하나만 넘은 사람은 통증호소자 기준에 못 미치지만, 놓치지 않게 관리대상자로 본다.
 */
export function levelOf(p?: Pain): Level {
  if (!p) return 'good';
  const [long, often] = [p.long >= 2, p.often >= 2];
  if (long && often && p.pain >= 2) return 'pain';
  return (long || often) && p.pain >= 1 ? 'watch' : 'good';
}
const RANK: Level[] = ['good', 'watch', 'pain'];
export const personLevel = (a: Answers): Level => RANK[Math.max(0, ...PART_KEYS.map((p) => RANK.indexOf(levelOf(a.parts[p]))))];

export type Stat = {
  dept: string; count: number; age: number | null; men: number; women: number; career: number | null; months: number[]; feel: number[];
  levels: Record<Level, number[]>; /** 증상호소 비율(%): 관리대상자와 통증호소자 ÷ 응답자 */ rate: number | null;
};
const mean = (n: number[]) => { const l = n.filter((x) => x > 0); return l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : null; };
function stat(dept: string, rows: Answers[]): Stat {
  const by = (level: Level) => [...PART_KEYS.map((p) => rows.filter((a) => levelOf(a.parts[p]) === level).length), rows.filter((a) => personLevel(a) === level).length];
  const between = (low: number, high: number) => rows.filter((a) => a.months > low && a.months <= high).length;
  const sick = rows.filter((a) => personLevel(a) !== 'good').length;
  return {
    dept, count: rows.length, age: mean(rows.map((a) => a.age)), men: rows.filter((a) => a.sex === '남').length, women: rows.filter((a) => a.sex === '여').length, career: mean(rows.map((a) => a.career)),
    months: [between(0, 35), between(35, 59), between(59, 119), between(119, Infinity)], feel: BURDEN_FEEL.map((_, i) => rows.filter((a) => a.feel === i + 1).length),
    levels: { good: by('good'), watch: by('watch'), pain: by('pain') }, rate: rows.length ? Math.round((sick / rows.length) * 100) : null,
  };
}
export function statistics(rows: Answer[], depts: string[]): Stat[] {
  const names = [...new Set([...depts, ...rows.map((r) => r.dept)])].filter(Boolean);
  return [stat('전체', rows.map((r) => r.answers)), ...names.map((d) => stat(d, rows.filter((r) => r.dept === d).map((r) => r.answers)))];
}
export const yearsText = (months: number | null) => { if (!months) return ''; const m = Math.round(months); return `${Math.floor(m / 12) ? `${Math.floor(m / 12)}년` : ''}${m % 12 ? `${Math.floor(m / 12) ? ' ' : ''}${m % 12}개월` : ''}`; };

// ── 자동으로 채우는 글 ──────────────────────────────────────
export const assessed = (u: Unit) => u.burdens.length > 0;
export const total = (u: Unit) => u.load * u.freq;
export const burdenText = (u: Unit) => (u.burdens.length ? `${u.burdens.join(', ')}호` : '');
export const partsOf = (u: Unit): Part[] => PART_KEYS.filter((p) => u.burdens.some((n) => burden(n).parts.includes(p)));
/** 체크한 부담작업으로 유해요인을 묶는다. 같은 유해요인은 한 줄로 합친다. */
export function draftHazards(u: Unit): Unit['hazards'] {
  const groups = new Map<Hazard, string[]>();
  for (const n of u.burdens) groups.set(burden(n).hazard, [...(groups.get(burden(n).hazard) ?? []), burden(n).cause]);
  return [...groups].slice(0, 4).map(([kind, causes]) => ({ kind, cause: causes.join('. ').slice(0, 300) }));
}
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
/** 비어 있는 칸만 채운다. 사용자가 적은 글은 건드리지 않는다. */
export function fillUnit(u: Unit): Unit {
  if (!assessed(u)) return u;
  const list = u.burdens.map(burden);
  const figures = [...new Set(list.map((b) => b.figure))].slice(0, 2);
  const parts = partsOf(u).join();
  const hazards = u.hazards.length ? u.hazards : draftHazards(u);
  const name = u.name || '작업';
  return {
    ...u, hazards, title: u.title || `${name} 작업 모습`,
    state: u.state || cut([`${name} 작업이 고용노동부 고시의 부담작업 ${burdenText(u)}에 해당함.`, ...list.map((b) => `· ${b.cause}.`)].join('\n'), 1000),
    opinion: u.opinion || cut(list.map((b) => `· ${b.fix}`).filter((t, i, all) => all.indexOf(t) === i).join('\n'), 1000),
    problem: u.problem || cut(hazards.map((h) => `${h.kind}: ${h.cause}`).join('\n'), 400), solution: u.solution || cut([...new Set(list.map((b) => b.fix))].join(' '), 400),
    drawings: u.drawings.length || !parts ? u.drawings : figures.map((figure) => ({ label: FIGURES[figure], figure })),
  };
}
/** 개선 순서. 총점수가 높은 것부터, 같으면 그 부서의 증상호소 비율이 높은 것부터. */
export function priorities(c: Content, stats: Stat[]) {
  const rows = c.jobs.flatMap((job) => job.units.filter(assessed).map((unit) => ({ job, unit, score: total(unit), rate: stats.find((s) => s.dept === job.dept)?.rate ?? null })));
  const order = [...rows].sort((a, b) => b.score - a.score || (b.rate ?? -1) - (a.rate ?? -1));
  return rows.map((r) => ({ ...r, rank: r.score ? order.findIndex((o) => o.score === r.score && o.rate === r.rate) + 1 : null }));
}

/** 직원에게 나눠 줄 교육자료의 기본 글. AI를 쓰지 않아도 그해 조사 내용이 들어간다. */
export function basicHandout(c: Content): Handout {
  const units = c.jobs.flatMap((j) => j.units.filter(assessed));
  const count = new Map<number, number>();
  for (const n of units.flatMap((u) => u.burdens)) count.set(n, (count.get(n) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => burden(n));
  return {
    by: 'basic', title: `${c.year}년 근골격계질환 예방교육`, lead: '무리한 자세와 힘을 줄여 아프지 않게 일합시다. 아프면 참지 말고 바로 알려 주세요.',
    blocks: [
      { heading: '근골격계질환이란?', lines: ['목, 어깨, 허리, 팔, 다리의 근육·힘줄·신경이 조금씩 상해 생기는 병입니다.', '같은 동작, 나쁜 자세, 무거운 물건, 진동이 쌓여 생깁니다.', '초기에 쉬고 치료하면 낫지만, 참고 일하면 오래갑니다.'] },
      { heading: `${c.year}년 조사에서 찾은 우리 일터의 부담작업`, lines: units.length ? units.slice(0, 6).map((u) => `${u.name}: ${u.burdens.map((n) => burden(n).short).join(', ')}`) : ['조사표에서 부담작업을 체크하면 여기에 우리 회사 작업이 들어갑니다.'] },
      { heading: '이렇게 바꿔서 일해요', lines: top.length ? top.map((b) => b.fix) : ['작업 높이를 허리와 팔꿈치 사이로 맞춥니다.', '무거운 부품은 대차를 쓰거나 두 사람이 듭니다.'] },
      { heading: '무거운 물건을 들 때', lines: ['들기 전에 무게를 확인하고, 25kg이 넘으면 혼자 들지 않습니다.', '몸을 물건에 붙이고 허리는 편 채 무릎을 굽혀 다리 힘으로 듭니다.', '든 채로 허리를 비틀지 말고 발을 옮겨 방향을 바꿉니다.'] },
      { heading: '작업 전후 스트레칭 (한 동작 10초씩)', lines: ['목: 고개를 앞, 뒤, 옆으로 천천히 당깁니다.', '어깨: 한 팔을 가슴 앞으로 당기고 반대로 바꿉니다.', '손목: 팔을 뻗어 손끝을 위아래로 당깁니다.', '허리: 두 손을 허리에 대고 천천히 뒤로 젖힙니다.', '다리: 벽을 짚고 종아리를 늘입니다.'] },
      { heading: '이런 증상이 있으면 바로 알리세요', lines: ['1주일 넘게 아프거나 한 달에 한 번 넘게 아픕니다.', '손발이 저리거나 힘이 빠지고, 밤에도 아픕니다.', '알려도 불이익이 없습니다. 작업을 바꾸거나 쉬고, 근로자건강센터(1577-6497)에서 무료로 상담받을 수 있습니다.'] },
    ],
  };
}

/** 순서마다 남은 일. 비어 있으면 끝난 것이다. */
export function todo(c: Content, answered: number | null): string[][] {
  const units = c.jobs.flatMap((j) => j.units);
  const main = units.filter(assessed);
  const miss = (n: number, text: string) => (n ? [text] : []);
  const names = (test: (u: Unit) => boolean) => main.filter(test).map((u) => u.name || '이름 없는 작업').join(', ');
  const each = (test: (u: Unit) => boolean, what: string) => { const n = names(test); return n ? [`${what}: ${n}`] : []; };
  return [
    [...miss(+!c.on, '조사일'), ...miss(+!c.investigator, '조사자'), ...miss(+!c.targets.length, '조사 대상 직원')],
    answered === null ? ['건강정보를 볼 수 있게 지정받아야 합니다'] : answered < c.targets.length || !c.targets.length ? [`답을 옮긴 사람 ${answered}/${c.targets.length}명`] : [],
    [...miss(+!main.length, '부담작업 체크'), ...miss(units.filter((u) => !u.name).length, '이름이 빈 단위작업')],
    [...miss(c.jobs.filter((j) => CHANGES.some((k) => !j.changes[k.key].kind)).length, '작업장 상황 변화'), ...miss(units.filter((u) => !total(u)).length, '작업부하·빈도 점수')],
    main.length ? [...each((u) => !u.photos.length, '사진'), ...each((u) => u.photos.length > 0 && !u.photos.some((p) => p.marks.length), '부담 부위 표시'), ...each((u) => !u.hazards.length, '유해요인')] : ['먼저 부담작업을 체크'],
    main.length ? [...each((u) => !u.reba, 'REBA 평가'), ...each((u) => !u.state || !u.opinion, '현실태·개선의견'), ...each((u) => !u.drawings.length, '개선 그림')] : ['먼저 부담작업을 체크'],
    [...miss(COMPLIANCE.filter((k) => !c.compliance[k.key]).length, '법적 사항 준수 여부'), ...each((u) => !u.schedule, '추진 일정')],
    [...miss(+!c.education.on, '교육일'), ...miss(+!c.education.handout, '교육자료'), ...miss(+!c.education.photos.length, '교육사진')],
  ];
}
export const BURDEN_COUNT = BURDENS.length;
