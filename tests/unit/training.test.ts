import { describe, expect, it } from 'vitest';
import { TRAINING_RULES } from '@/config/rules';
import { checkPlan, checkSession, countedIn, halfTotals, isTarget, officeMinutes, sessionMinutes, keySession, logInput, periodOf, progressOf, trainingCode, trainingRoutines, planInput, renewal, yearGroups, yearPlan, type Course, type Person, type Plan, type Session, type Target } from '@/lib/training';

const course = (c: Partial<Course>): Course => ({
  id: c.code ?? 'safety', code: 'safety', name: '정기교육', section: '정기교육', cycle: 'half', audience: 'worker', field_minutes: 720, office_minutes: 360,
  allow_handout: false, monthly: true, plan_month: null, risk: '높음', law: '', guide: '안내.', is_active: true, online_percent: 100, ...c,
});
const safety = course({});
const yearly = course({ code: 'disability', id: 'disability', name: '장애인 교육', cycle: 'year', audience: 'all', field_minutes: 60, office_minutes: 60, allow_handout: true, monthly: false, plan_month: 6 });
const supervisor = course({ code: 'supervisor', id: 'supervisor', name: '관리감독자 교육', cycle: 'anniversary', audience: 'supervisor', field_minutes: 960, office_minutes: 960, monthly: false });
const hire = course({ code: 'hire', id: 'hire', name: '채용 시 교육', cycle: 'hire', audience: 'hire', field_minutes: 480, office_minutes: 480, monthly: false });
const target = (t: Partial<Target> = {}): Target => ({ work_kind: '현장직', supervisor_on: null, env_on: null, privacy: false, pension: false, exempt: false, ...t });
const person = (id: string, p: Partial<Person> = {}): Person => ({ id, name: `가상${id}`, department: '', position: '사원', hired_on: '2020-01-02', left_on: null, target: target(), ...p });
const session = (held_on: string, minutes: number, who: string[], s: Partial<Session> = {}): Session => ({
  id: held_on, course_id: 'safety', status: 'done', held_on, starts_at: '16:00:00', ends_at: '18:00:00', minutes, method: '집합교육', place: '', instructor: '', content: '', materials: '', note: '',
  attendees: who.map((id) => ({ id, name: `가상${id}`, minutes })), ...s,
});
const field = person('현');
const office = person('사', { target: target({ work_kind: '사무직' }) });
const ceo = person('대', { position: '대표이사', target: null });
const boss = person('감', { target: target({ supervisor_on: '2024-03-02' }) });
const fresh = person('미', { target: null });

describe('대상', () => {
  it('정기교육은 대표와 관리감독자를 뺀다. 구분 전인 직원은 모두 대상으로 센다', () => {
    expect([field, office, ceo, boss, fresh].map((p) => isTarget(safety, p))).toEqual([true, true, false, false, true]);
    expect([field, ceo, boss].map((p) => isTarget(yearly, p))).toEqual([true, true, true]);
    expect(isTarget(yearly, person('휴', { target: target({ exempt: true }) }))).toBe(false);
    expect(isTarget(course({ audience: 'pension' }), field)).toBe(false);
    expect(isTarget(course({ audience: 'pension' }), fresh)).toBe(true);
  });
  it('관리감독자 교육은 지정일부터 1년씩이다', () => {
    expect(periodOf(supervisor, boss, '2027-03-01')).toMatchObject({ from: '2026-03-02', to: '2027-03-01' });
    expect(periodOf(supervisor, boss, '2027-03-02')).toMatchObject({ from: '2027-03-02', to: '2028-03-01' });
    expect(periodOf(supervisor, boss, '2024-03-01')).toBeNull();
    expect(periodOf(supervisor, field, '2027-03-02')).toBeNull();
  });
});

describe('이수', () => {
  const h1 = periodOf(safety, null, '2027-03-01')!;
  it('반기 안의 실시한 교육만 더하고, 사무직은 6시간이면 끝난다', () => {
    const sessions = [...[1, 2, 3].map((m) => session(`2027-0${m}-05`, 120, ['현', '사'])), session('2027-07-02', 120, ['현', '사']), session('2027-04-05', 120, ['현'], { status: 'planned' })];
    expect(progressOf(safety, field, h1, sessions)).toMatchObject({ minutes: 360, done: false });
    expect(progressOf(safety, office, h1, sessions)).toMatchObject({ minutes: 360, done: true });
  });
  it('전년도 무재해면 그해만 절반이고, 녹화 강의는 한도까지만 센다', () => {
    const limited = { ...supervisor, online_percent: 50, halved: [2027] };
    const at = (day: string) => periodOf(limited, boss, day)!;
    const take = (day: string, method: Session['method']) => session(day, 480, ['감'], { course_id: 'supervisor', method });
    expect(progressOf(limited, boss, at('2027-05-01'), [])).toMatchObject({ required: 480 });
    expect(progressOf(limited, boss, at('2028-05-01'), [])).toMatchObject({ required: 960 });
    const online = [take('2028-05-01', '온라인'), take('2028-05-02', '온라인')];
    expect(progressOf(limited, boss, at('2028-05-01'), online)).toMatchObject({ minutes: 480, over: 480, done: false });
    expect(progressOf(limited, boss, at('2028-05-01'), [online[0], take('2028-05-03', '실시간 화상')])).toMatchObject({ minutes: 960, done: true });
    const half = { ...safety, halved: [2027] };
    expect(progressOf(half, field, periodOf(half, null, '2027-01-01')!, [])).toMatchObject({ required: 360 });
    expect(yearPlan({ courses: [half], people: [field, office], sessions: [], year: 2027, today: '2026-12-23' })[0].detail).toBe('현장직 1시간, 사무직 30분');
    expect(yearPlan({ courses: [limited], people: [boss], sessions: [], year: 2027, today: '2026-12-23' })[0].detail).toBe('가상감, 16시간'); // 2026년에 시작한 기간
  });
  it('한 날이 들어 있는 해와 반기로 센다', () => {
    expect([countedIn(safety, '2026-12-23'), countedIn(safety, '2027-01-08'), countedIn(yearly, '2027-01-08'), countedIn(hire, '2027-01-08')]).toEqual(['2026년 하반기', '2027년 상반기', '2027년', '2027년']);
    const [h1, h2] = yearGroups(safety, [field], [session('2026-12-23', 120, ['현'])], 2026, '2026-12-23');
    expect([h1.rows[0].minutes, h2.rows[0].minutes]).toEqual([0, 120]);
  });
  it('자료 배포는 인정되는 교육에서만 센다', () => {
    const handout = (id: string) => [session('2027-06-05', 0, ['현'], { course_id: id, method: '자료 배포', starts_at: null, ends_at: null })];
    const y = periodOf(yearly, null, '2027-06-05')!;
    expect(progressOf(yearly, field, y, handout('disability')).done).toBe(true);
    expect(progressOf({ ...yearly, allow_handout: false }, field, y, handout('disability')).done).toBe(false);
  });
  it('현황은 그때 다니는 사람만 센다', () => {
    const people = [field, person('퇴', { left_on: '2027-02-01' }), person('신', { hired_on: '2027-08-01' })];
    const [a, b] = yearGroups(safety, people, [], 2027, '2027-08-05');
    expect(a.rows.map((r) => r.person.id)).toEqual(['현']);
    expect(b.rows.map((r) => r.person.id)).toEqual(['현', '신']);
    expect(yearGroups(hire, people, [], 2027, '2027-08-05')[0].rows.map((r) => r.person.id)).toEqual(['신']);
  });
});

describe('할 일', () => {
  const at = (today: string, courses: Course[], people: Person[], sessions: Session[] = []) =>
    trainingRoutines({ courses, people, sessions, today, holidays: new Set(['2027-01-01']) }).map((r) => [r.key, r.from, r.by, r.due]);
  it('2027년부터 매달 한 번과, 반기 끝의 보충을 만든다', () => {
    expect(at('2026-12-23', [safety], [field])).toEqual([
      ['training:safety:2027-H1', '2027-06-15', '2027-06-30', '2027-06-30'],
      ['training:safety:2027-01', '2027-01-04', '2027-01-29', '2027-01-31'],
      ['training:safety:2027-02', '2027-02-01', '2027-02-26', '2027-02-28'],
    ]);
    expect(at('2027-02-10', [safety], [field], [session('2027-02-05', 120, ['현'])]).map(([k]) => k)).toEqual(['training:safety:2027-H1', 'training:safety:2027-01', 'training:safety:2027-03']);
    expect(at('2027-02-10', [safety], [field], [session('2027-01-05', 720, ['현'])])).toEqual([]);
    expect(at('2027-02-10', [safety], [])).toEqual([]);
    expect(at('2027-02-10', [{ ...safety, is_active: false }], [field])).toEqual([]);
  });
  it('해마다 하는 교육은 정한 달까지, 그 뒤에는 연말까지로 보여준다', () => {
    expect(at('2027-06-10', [yearly], [field])).toEqual([['training:disability:2027', '2027-06-01', '2027-06-30', '2027-12-31']]);
    expect(at('2027-09-10', [yearly], [field])).toEqual([['training:disability:2027', '2027-06-01', '2027-12-31', '2027-12-31']]);
    expect(at('2028-01-10', [yearly], [field]).map(([k]) => k)).toEqual(['training:disability:2027', 'training:disability:2028']);
  });
  it('관리감독자와 새 직원은 사람마다 만든다', () => {
    expect(at('2026-12-23', [supervisor], [boss])).toEqual([['training:supervisor:2026-03-02:감', '2026-03-02', '2027-03-01', '2027-03-01']]);
    const newbie = person('신', { hired_on: '2027-02-01' });
    expect(at('2027-01-20', [hire], [field, newbie])).toEqual([['training:hire:in:신', '2027-01-25', '2027-02-01', '2027-02-01']]);
    expect(at('2027-03-20', [hire], [newbie], [session('2027-02-01', 480, ['신'], { course_id: 'hire' })])).toEqual([]);
  });
  it('예정으로 적은 교육이 있으면 그 기록으로 보낸다', () => {
    const [, january] = trainingRoutines({ courses: [safety], people: [field], sessions: [session('2027-01-08', 120, ['현'], { status: 'planned' })], today: '2026-12-23', holidays: new Set() });
    expect(january).toMatchObject({ href: '/training/sessions?id=2027-01-08', recorded: true });
  });
  it('key에서 교육과 기록을 알아낸다', () => {
    expect(trainingCode('training:safety:2027-01')).toBe('safety');
    expect(trainingCode('leave:x')).toBeUndefined();
    expect(keySession('session:nope')).toBeUndefined();
  });
});

describe('기록 확인', () => {
  const ok = session('2027-01-08', 120, ['현']);
  it('미래, 하루 10시간 초과, 시각보다 긴 시간을 막는다', () => {
    const check = (s: Partial<Session>, c = safety) => checkSession({ ...ok, starts_at: '16:00', ends_at: '18:00', ...s }, c, '2027-01-08');
    expect(check({})).toBeUndefined();
    expect(check({ held_on: '2027-01-09' })).toContain('아직 하지 않은');
    expect(check({ held_on: '2027-01-09', status: 'planned' })).toBeUndefined();
    expect(check({ minutes: 130 })).toContain('깁니다');
    expect(check({ starts_at: '06:00', ends_at: '20:00', minutes: 720 })).toContain('하루에 10시간');
    expect(check({ attendees: [] })).toContain('한 명 이상');
    expect(check({ attendees: [{ id: '현', name: '가상현', minutes: 121 }] })).toContain('가상현');
    expect(check({ method: '자료 배포' })).toContain('인정되지 않습니다');
    expect(check({ method: '자료 배포', starts_at: null, ends_at: null, minutes: 0 }, yearly)).toBeUndefined();
  });
  it('매달 하는 교육은 사무직 1시간, 현장직 2시간으로 채운다', () => {
    expect(sessionMinutes(safety)).toEqual({ field: 120, office: 60 });
    expect(sessionMinutes(yearly)).toEqual({ field: 60, office: 60 });
    expect(sessionMinutes(supervisor).field).toBe(480); // 16시간은 하루에 못 하므로 하루치
    expect([officeMinutes(safety, 240), officeMinutes(yearly, 90)]).toEqual([120, 90]);
  });
  it('교육일지에 미참석자를 적고, 예정이면 비워 둔다', () => {
    const people = [field, office];
    expect(logInput(ok, safety, people)).toMatchObject({ held: '2027년 1월 8일(금) 16:00 ~ 18:00 (2시간)', count: '대상 2명 / 참석 1명 / 미참석 1명', absent: '가상사', people: [{ name: '가상현', team: '사원', minutes: '2시간' }] });
    expect(logInput({ ...ok, status: 'planned' }, safety, people).absent).toBeNull();
  });
});

describe('환경기술인과 연간 일정', () => {
  const env = course({ code: 'env', id: 'env', name: '환경기술인 교육', cycle: 'renew', audience: 'env', field_minutes: 0, office_minutes: 0, monthly: false });
  const tech = person('환', { target: target({ env_on: '2026-12-03' }) });
  const held = (day: string) => session(day, 420, ['환'], { course_id: 'env' });
  it('임명 뒤 1년 안에 받고, 받은 날부터 3년마다 받는다', () => {
    expect(renewal(env, tech, [])).toEqual({ last: null, due: '2027-12-02' });
    expect(renewal(env, tech, [held('2027-03-10')])).toEqual({ last: '2027-03-10', due: '2030-03-09' });
    expect(renewal(env, tech, [held('2022-03-10')]).due).toBe('2027-12-02');
    expect(renewal(env, tech, [held('2025-03-10')]).due).toBe('2028-03-09');
    expect(yearGroups(env, [tech, field], [], 2027, '2027-01-05')[0].rows.map((r) => r.done)).toEqual([false]);
    expect(yearGroups(env, [tech], [held('2027-03-10')], 2027, '2027-04-05')[0].rows[0].done).toBe(true);
    const [task] = trainingRoutines({ courses: [env], people: [tech], sessions: [], today: '2026-12-23', holidays: new Set() });
    expect(task).toMatchObject({ key: 'training:env:2027-12-02:환', title: '환경기술인 교육(신규) · 가상환', from: '2027-06-02', by: '2027-12-02' });
  });
  it('열두 달 일정에 한 교육, 예정, 남은 교육을 넣는다', () => {
    const plan = (sessions: Session[], today: string) => yearPlan({ courses: [safety, supervisor, yearly, env, hire], people: [field, office, boss, tech], sessions, year: 2027, today });
    const before = plan([], '2026-12-23');
    expect(before).toHaveLength(12 + 3);
    expect(before.filter((i) => i.course !== safety).map((i) => [i.month, i.detail, i.when, i.state])).toEqual([
      [3, '가상감, 16시간', '3월 1일까지', '계획'], [6, '4명, 1시간', '6월 중', '계획'], [12, '가상환', '12월 2일까지', '계획'],
    ]);
    expect(before[0]).toMatchObject({ month: 1, detail: '현장직 2시간, 사무직 1시간', when: '1월 중' });
    const later = plan([session('2027-01-08', 120, ['현']), session('2027-03-05', 120, ['현'], { status: 'planned' })], '2027-03-02').filter((i) => i.course === safety);
    expect(later.slice(0, 4).map((i) => i.state)).toEqual(['실시', '늦음', '예정', '계획']);
    expect(planInput(2027, before)).toMatchObject({ year: '2027년', plan: expect.arrayContaining([expect.objectContaining({ month: '6월', course: '장애인 교육', done: null })]) });
  });
});

describe('일정에서 미리 정한 내용', () => {
  const plan = (p: Partial<Plan>): Plan => ({
    course_id: 'safety', slot: '2027-01', held_on: null, starts_at: null, ends_at: null, field_minutes: null, office_minutes: null, method: null, place: '', instructor: '', content: '', materials: '', skipped: false, ...p,
  });
  const data = (plans: Plan[]) => ({ courses: [safety], people: [field, office], sessions: [], plans, today: '2026-12-23' });
  it('정한 시간과 날이 일정표, 반기 합계, 할 일에 들어간다', () => {
    const plans = [plan({ held_on: '2027-01-15', starts_at: '14:00:00', ends_at: '18:00:00', field_minutes: 240, office_minutes: 120 }), plan({ slot: '2027-02', skipped: true })];
    const items = yearPlan({ ...data(plans), year: 2027 });
    expect(items.slice(0, 3).map((i) => [i.detail, i.when, i.state])).toEqual([
      ['현장직 4시간, 사무직 2시간', '2027년 1월 15일(금) 14:00~18:00', '계획'], ['현장직 2시간, 사무직 1시간', '이 달은 하지 않음', '안 함'], ['현장직 2시간, 사무직 1시간', '3월 중', '계획'],
    ]);
    expect(halfTotals(safety, items, [field, office])).toEqual([{ label: '상반기', field: 720, office: 360, short: false }, { label: '하반기', field: 720, office: 360, short: false }]);
    expect(halfTotals(safety, yearPlan({ ...data([plan({ slot: '2027-02', skipped: true })]), year: 2027 }), [field, office])[0]).toMatchObject({ field: 600, short: true });
    const tasks = trainingRoutines({ ...data(plans), holidays: new Set() });
    expect(tasks.map((t) => [t.key, t.by])).toEqual([['training:safety:2027-H1', '2027-06-30'], ['training:safety:2027-01', '2027-01-15']]);
    expect(tasks[1].href).toBe('/training/sessions?new&course=safety&slot=2027-01');
  });
  it('현장직 시간만 정하면 사무직은 비율대로 채운다', () => {
    expect(sessionMinutes(safety, plan({ field_minutes: 180 }))).toEqual({ field: 180, office: 90 });
  });
  it('다른 달, 기한 뒤, 시각보다 긴 시간을 막는다', () => {
    expect(checkPlan(plan({}), safety)).toBeUndefined();
    expect(checkPlan(plan({ held_on: '2027-02-01' }), safety)).toContain('1월 일정');
    expect(checkPlan(plan({ slot: '2027', held_on: '2028-01-01' }), yearly)).toContain('2027년 안');
    expect(checkPlan(plan({ slot: '2027-03-01:x', held_on: '2027-03-02' }), supervisor)).toContain('기한');
    expect(checkPlan(plan({ starts_at: '16:00' }), safety)).toContain('함께');
    expect(checkPlan(plan({ starts_at: '16:00', ends_at: '18:00', field_minutes: 121 }), safety)).toContain('깁니다');
    expect(checkPlan(plan({ method: '자료 배포' }), safety)).toContain('인정되지 않습니다');
  });
});

it('지켜야 할 점은 실제 교육에만 붙고 비어 있지 않다', () => {
  const codes = ['safety', 'supervisor', 'harassment', 'disability', 'pension', 'privacy', 'bullying', 'env', 'hire', 'task_change', 'special', 'msds'];
  for (const [code, rules] of Object.entries(TRAINING_RULES)) { expect(codes).toContain(code); expect(rules.length).toBeGreaterThan(0); }
});
