import { describe, expect, it } from 'vitest';
import { buildEvents, cleanTitle, scriptUrl, sendUntil, type CalendarEvent } from '@/lib/google-calendar';
import { readGoogleEvents, skipWords } from '@/lib/google-events';
import { buildBoard, type Item, type Notice, type Routine, type Task } from '@/lib/tasks';
import { fakeGoogle } from '../fake-google';

const TODAY = '2026-12-25';
const NAMES = ['가상직원', '가상', '나가상'];
const task = (title: string, due_on: string, extra: Partial<Task> = {}): Task => ({ id: `${title}${due_on}`, source_key: null, employee_id: null, title, start_on: null, due_on, status: 'open', done_on: null, note: '비밀 메모', link: null, reply: null, risk: '보통', kind: 'task', at_time: null, ...extra });
const notice = (name: string, by: string): Notice => ({ key: `leave:monthly-1:${name}`, employee_id: name, title: `월차 1차 촉구서 · ${name}`, guide: '', risk: '높음', start: null, due: by, from: '2027-01-04', by });
const routine = (key: string, title: string, by: string): Routine => ({ key, title, guide: '', risk: '높음', from: by, by, due: by, href: '', label: '' });
const work = (menu: string, title: string, by: string): Item => ({ ref: `work:${title}`, title, risk: '보통', from: by, by, due: by, menu });
const events = (tasks: Task[], notices: Notice[] = [], routines: Routine[] = [], extra: Item[] = []) => buildEvents(buildBoard(tasks, notices, TODAY, routines, extra), TODAY, NAMES);

describe('나가는 내용', () => {
  it('직원 이름을 빼고 같은 날 같은 일은 묶는다', () => {
    const list = events([], [notice('가상직원', '2027-01-08'), notice('나가상', '2027-01-08'), notice('명단에없는이름', '2027-01-09')]);
    expect(list.map((e) => [e.title, e.day])).toEqual([['월차 1차 촉구서 (2건)', '2027-01-08'], ['월차 1차 촉구서', '2027-01-09']]);
    expect(list[0]).toMatchObject({ high: true, remind: [9540, 900] });
  });
  it('직접 적은 제목의 이름과 번호를 가리고, 메모는 보내지 않는다', () => {
    expect(cleanTitle('가상직원 상담, 010-1234-5678', NAMES)).toBe('직원 상담, (번호)');
    expect(cleanTitle('900101-1234567 확인', [])).not.toContain('900101');
    expect(cleanTitle('2027-01-05 회의', NAMES)).toBe('2027-01-05 회의');
    expect(JSON.stringify(events([task('나가상 면담', '2027-01-05')]))).not.toMatch(/나가상|비밀/);
  });
  it('민감한 업무와 이름을 적는 대장은 종류만 보낸다', () => {
    const list = events([], [], [routine('accident:12345678-1234-1234-1234-123456789012', '산업재해조사표 제출 · 1월 1일 사고', '2027-01-05'), routine('technician:on:1', '정비책임자 선임 신고 · 홍가상', '2027-01-06')],
      [work('disputes', '홍가상 소송', '2027-01-07'), work('health-checks', '홍가상 검진', '2027-01-08'), work('director-money', '대표 가지급금', '2027-01-09'), work('leads', '홍가상 고객 연락', '2027-01-10'), work('technicians', '홍가상', '2027-01-11'), work('inspections', '리프트 검사', '2027-01-12')]);
    expect(JSON.stringify(list)).not.toMatch(/홍가상|사고|가지급금 정산|대표 가/);
    expect(list.map((e) => e.title)).toEqual(['안전보건 서류 제출 기한', '정비책임자 선임 신고', '법률분쟁 기한', '일반·특수건강진단 기한', '가지급금·임원보수 기한', '영업·고객유입 기한', '정비책임자·자격인력 기한', '리프트 검사']);
  });
  it('지난 일, 처리한 일, 1년 뒤의 일은 보내지 않는다', () => {
    expect(events([task('지남', '2026-12-24'), task('오늘', TODAY), task('함', '2027-01-01', { status: 'done', done_on: TODAY }), task('먼일', sendUntil(TODAY))]).map((e) => e.title)).toEqual(['오늘']);
  });
  it('일정은 시각과 끝나는 날을 보낸다', () => {
    const list = events([task('미팅', '2027-01-05', { kind: 'event', start_on: '2027-01-05', at_time: '14:30:00' }), task('공사', '2027-01-08', { kind: 'event', start_on: '2027-01-06' })]);
    expect(list[0]).toMatchObject({ time: '14:30', remind: [1440, 60] });
    expect(list[1]).toMatchObject({ day: '2027-01-06', end: '2027-01-09', remind: [900] });
  });
  it('구글 Apps Script 주소만 받는다', () => {
    const id = 'AKfycb'.padEnd(40, 'x');
    expect(scriptUrl(` https://script.google.com/macros/s/${id}/exec `)).toBeTruthy();
    expect(scriptUrl(`https://script.google.com/a/macros/example.test/s/${id}/exec`)).toBeTruthy();
    for (const bad of [`https://script.google.com/macros/s/${id}/dev`, `https://script.google.com.example.test/macros/s/${id}/exec`, `http://script.google.com/macros/s/${id}/exec`, `https://script.google.com/macros/s/${id}/exec?x=1`, 'http://127.0.0.1/']) expect(scriptUrl(bad)).toBeUndefined();
  });
});

describe('구글에 붙여 넣는 코드', () => {
  const send = (google: ReturnType<typeof fakeGoogle>, list: CalendarEvent[]) => {
    const sum = { added: 0, removed: 0, rounds: 0 };
    for (let left = 1; left; sum.rounds += 1) {
      const r = JSON.parse(google.post(JSON.stringify({ today: TODAY, until: sendUntil(TODAY), events: list })));
      expect(r.ok, r.error).toBe(true);
      sum.added += r.added; sum.removed += r.removed; left = r.left;
    }
    return sum;
  };
  it('나누어 넣고, 다시 보내면 바뀐 것만 고친다', () => {
    const google = fakeGoogle();
    const tasks = Array.from({ length: 45 }, (_, i) => task(`할 일 ${i}`, '2027-01-05'));
    expect(send(google, events(tasks))).toEqual({ added: 45, removed: 0, rounds: 3 });
    expect(send(google, events(tasks))).toEqual({ added: 0, removed: 0, rounds: 1 });
    expect(send(google, events([...tasks.slice(2), task('할 일 1', '2027-02-01')]))).toEqual({ added: 1, removed: 2, rounds: 1 });
    expect(google.calendars.size).toBe(1);
    expect(google.events()).toHaveLength(44);
  });
  it('직접 넣은 일정과 지난 일정은 지우지 않는다', () => {
    const google = fakeGoogle();
    send(google, events([task('어제까지', TODAY)]));
    const mine = { title: '직접 넣음', start: new Date(2027, 0, 3), end: new Date(2027, 0, 4), allDay: true, tags: {}, note: '', reminders: [] };
    const old = { ...mine, title: '지난 일', start: new Date(2026, 11, 1), end: new Date(2026, 11, 2), tags: { erp: 'old' } };
    google.events().push(mine, old);
    expect(send(google, [])).toMatchObject({ removed: 1 });
    expect(google.events().map((e) => e.title)).toEqual(['직접 넣음', '지난 일']);
  });
  it('시각, 여러 날, 알림, 색을 그대로 넣는다', () => {
    const google = fakeGoogle();
    send(google, events([task('미팅', '2027-01-05', { kind: 'event', start_on: '2027-01-05', at_time: '14:30' }), task('공사', '2027-01-08', { kind: 'event', start_on: '2027-01-06' }), task('급한 일', '2027-01-09', { risk: '높음' })]));
    const [a, b, c] = google.events();
    expect([a.start.getHours(), a.start.getMinutes(), a.allDay, a.reminders]).toEqual([14, 30, false, [1440, 60]]);
    expect([b.start.getDate(), b.end.getDate(), b.allDay]).toEqual([6, 9, true]);
    expect([c.color, c.reminders]).toEqual(['11', [9540, 900]]);
  });
  it('직접 넣은 일정만 읽어 주고, 읽는 동안 아무것도 바꾸지 않는다', () => {
    const google = fakeGoogle();
    send(google, events([task('ERP가 보낸 일', '2027-01-05')]));
    const make = (title: string, start: Date, end: Date, allDay: boolean, tags = {}) => ({ title, start, end, allDay, tags, note: '비밀 메모', reminders: [] });
    google.events().push(make('직접 넣은 회사 일', new Date(2027, 0, 6), new Date(2027, 0, 7), true));
    google.mine.push(
      make('방문', new Date(2027, 0, 8, 9, 5), new Date(2027, 0, 8, 10), false), make('연휴 여행', new Date(2027, 0, 9), new Date(2027, 0, 12), true),
      make('[아이들] 저녁', new Date(2027, 0, 8, 20), new Date(2027, 0, 8, 21), false), make('안 가는 모임', new Date(2027, 0, 8), new Date(2027, 0, 9), true, { status: 'NO' }), make('작년 일', new Date(2026, 0, 8), new Date(2026, 0, 9), true));
    const before = JSON.stringify([google.events(), google.mine]);
    const ask = (mine: boolean) => JSON.parse(google.post(JSON.stringify({ read: true, from: '2026-06-01', to: '2027-12-25', mine, skip: ['아이들'] })));
    expect(ask(true).events.map((e: { title: string; day: string; last: string; time: string | null; mine: boolean }) => [e.title, e.day, e.last, e.time, e.mine])).toEqual([
      ['직접 넣은 회사 일', '2027-01-06', '2027-01-06', null, false], ['방문', '2027-01-08', '2027-01-08', '09:05', true], ['연휴 여행', '2027-01-09', '2027-01-11', null, true]]);
    expect(ask(false).events).toHaveLength(1);
    expect(JSON.stringify(ask(true))).not.toContain('비밀');
    expect(JSON.stringify([google.events(), google.mine])).toBe(before);
    expect(JSON.parse(google.post('{"check":true}'))).toEqual({ ok: true, version: 2 });
  });
  it('시간대가 다르거나 중간에 실패하면 반쯤 만든 일정을 남기지 않고 알린다', () => {
    expect(JSON.parse(fakeGoogle({ zone: 'America/New_York' }).post('{"check":true}'))).toEqual({ ok: false, error: 'zone' });
    const google = fakeGoogle({ failAdd: true });
    expect(JSON.parse(google.post(JSON.stringify({ today: TODAY, until: sendUntil(TODAY), events: events([task('일', TODAY)]) }))).ok).toBe(false);
    expect(google.events()).toEqual([]);
  });
});

describe('구글에서 온 일정', () => {
  const at = { id: 'a@google.com', title: '방문', day: '2027-01-05', last: '2027-01-05', time: '09:00', mine: true };
  it('모양이 틀린 것과 숨긴 말은 버리고, 주민등록번호는 가린다', () => {
    expect(readGoogleEvents([at, at, null, 'x', { ...at, day: '2027-13-01' }, { ...at, id: 'b', last: '2027-01-01' }, { ...at, id: 'c', title: '아이들 책' }, { ...at, id: 'd', title: '900101-1234567 서류', time: '25:00' }], ['아이들'])).toEqual([
      { ...at, id: 'a@google.com|2027-01-05|09:00' }, { ...at, id: 'd|2027-01-05', title: '(번호) 서류', time: null }]);
    expect(readGoogleEvents({ x: 1 })).toEqual([]);
    expect(skipWords(' 아이들, 병원,,\n가족 , 병원')).toEqual(['아이들', '병원', '가족']);
  });
});
