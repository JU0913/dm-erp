import { describe, expect, it } from 'vitest';
import { BURDENS, LAWS } from '@/config/msk';
import { readLines } from '@/lib/drive-links';
import {
  basicHandout, draftHazards, fillUnit, findTargets, levelOf, NEW_REBA, newContent, newUnit, personLevel, priorities, readAnswers, readContent, readMarks, readReba, readSvg, rebaLevel, rebaScore, statistics, todo, yearsText, type Answer,
} from '@/lib/msk';
import { FIGURE_SVG, photoSvg } from '@/lib/msk-figures';
import { handout, report, symptoms } from '@/lib/msk-print';
import { mskRoutines } from '@/lib/msk-tasks';
import type { WorkRecord } from '@/lib/work';

const staff = [['가상일', '판금부', '기사'], ['가상이', '도장부', '기사'], ['가상삼', '판금부', '공장장'], ['가상사', '사무', '대리']].map(([name, department, position], i) => ({ id: `e${i}`, name, department, position, duty: '' }));
const place = { company: '(주)가상', site: '가상사업소', address: '가상시', staff: 4 };

describe('조사 대상과 새 조사', () => {
  it('판금, 도장, 공장장을 직원명부에서 고른다. 공장장은 부서가 판금이어도 공장장이다', () => {
    expect(findTargets(staff).map((t) => `${t.dept} ${t.name}`)).toEqual(['판금부 가상일', '도장부 가상이', '공장장 가상삼']);
  });
  it('다음 조사는 작업 이름만 이어받고 답은 비운다', () => {
    const c = newContent(2027, staff);
    expect(c.jobs.map((j) => j.dept)).toEqual(['판금부', '도장부', '공장장']);
    expect(c.jobs[0].units[0].people).toBe(1);
    c.jobs[0].units[0] = fillUnit({ ...c.jobs[0].units[0], name: '바꾼 이름', burdens: [4], load: 3 });
    const next = newContent(2030, staff, c).jobs[0].units[0];
    expect(next).toMatchObject({ name: '바꾼 이름', burdens: [], load: 0, hazards: [], state: '', drawings: [] });
  });
});

describe('REBA', () => {
  it('원본 표와 같은 점수가 나온다', () => {
    expect(rebaScore(NEW_REBA()).total).toBe(1);
    const r = rebaScore({ score: { trunk: 3, neck: 2, legs: 1, load: 1, upper: 3, lower: 2, wrist: 2, coupling: 1 }, adds: ['trunkTwist', 'knee30', 'still'] });
    expect(r).toMatchObject({ trunk: 4, legs: 2, postureA: 6, a: 7, postureB: 5, b: 6, table: 9, activity: 1, total: 10 });
    expect(rebaLevel(r.total).risk).toBe('높음');
  });
  it('가장 나쁜 자세도 표를 벗어나지 않는다', () => {
    const r = rebaScore({ score: { trunk: 4, neck: 2, legs: 2, load: 2, upper: 4, lower: 2, wrist: 2, coupling: 3 }, adds: ['trunkTwist', 'trunkSide', 'neckTwist', 'neckSide', 'knee60', 'shock', 'raised', 'abducted', 'wristTwist', 'still', 'repeat', 'rapid'] });
    expect(r).toMatchObject({ trunk: 5, neck: 3, legs: 4, upper: 6, postureA: 9, postureB: 9, a: 12, b: 12, table: 12, total: 15 });
  });
  it('팔을 받치면 1점 빼지만 1점 아래로는 내려가지 않는다', () => expect(rebaScore({ ...NEW_REBA(), adds: ['leaning'] }).upper).toBe(1));
});

describe('증상 분류와 통계', () => {
  it('양식 16쪽 기준으로 나눈다', () => {
    expect(levelOf(undefined)).toBe('good');
    expect(levelOf({ long: 2, pain: 2, often: 2 })).toBe('pain');
    expect(levelOf({ long: 2, pain: 1, often: 2 })).toBe('watch');
    expect(levelOf({ long: 0, pain: 1, often: 2 })).toBe('watch');
    expect(levelOf({ long: 1, pain: 3, often: 1 })).toBe('good');
    expect(levelOf({ long: 2, pain: 3, often: 0 })).toBe('watch'); // 하나만 넘은 심한 통증도 놓치지 않는다
    expect(levelOf({ long: 4, pain: 0, often: 4 })).toBe('good');
  });
  const rows: Answer[] = [
    { person: 'a', dept: '판금부', answers: { sex: '남', age: 40, career: 24, months: 35, feel: 4, parts: { back: { long: 3, pain: 2, often: 3 }, neck: { long: 2, pain: 1, often: 0 } } } },
    { person: 'b', dept: '판금부', answers: { sex: '남', age: 50, career: 60, months: 36, feel: 3, parts: {} } },
    { person: 'c', dept: '도장부', answers: { sex: '여', age: 0, career: 0, months: 120, feel: 1, parts: {} } }];
  it('부서마다 센다', () => {
    const [all, panel, paint, chief] = statistics(rows, ['판금부', '도장부', '공장장']);
    expect(all).toMatchObject({ count: 3, age: 45, men: 2, women: 1, career: 42, months: [1, 1, 0, 1], rate: 33 });
    expect(panel).toMatchObject({ count: 2, rate: 50, feel: [0, 0, 1, 1, 0] });
    expect(panel.levels).toEqual({ good: [1, 2, 2, 2, 1, 2, 1], watch: [1, 0, 0, 0, 0, 0, 0], pain: [0, 0, 0, 0, 1, 0, 1] });
    expect(paint.rate).toBe(0);
    expect(chief).toMatchObject({ count: 0, age: null, rate: null });
    expect(personLevel(rows[0].answers)).toBe('pain');
    expect([yearsText(42), yearsText(24), yearsText(5), yearsText(null)]).toEqual(['3년 6개월', '2년', '5개월', '']);
  });
  it('개선 순서는 총점수, 증상호소 비율 순이다', () => {
    const c = newContent(2027, staff);
    const set = (k: number, load: number) => { Object.assign(c.jobs[k].units[0], { burdens: [4], load, freq: 3 }); };
    set(0, 3); set(1, 3); set(2, 5);
    expect(priorities(c, statistics(rows, ['판금부', '도장부'])).map((r) => [r.job.dept, r.rank])).toEqual([['판금부', 2], ['도장부', 3], ['공장장', 1]]);
  });
});

describe('자동으로 채우는 글', () => {
  it('체크한 부담작업으로 유해요인을 묶고, 적어 둔 글은 건드리지 않는다', () => {
    const u = { ...newUnit('연마'), burdens: [3, 4, 9], state: '내가 쓴 글' };
    expect(draftHazards(u).map((h) => h.kind)).toEqual(['부자연스런 자세', '과도한 힘']);
    const made = fillUnit(u);
    expect(made.state).toBe('내가 쓴 글');
    expect(made.drawings.map((d) => d.figure)).toEqual(['step', 'table']);
    expect(fillUnit(newUnit('해당 없음')).hazards).toEqual([]);
  });
  it('남은 일을 알려준다', () => {
    const c = newContent(2027, staff);
    expect(todo(c, null)[1][0]).toContain('지정받아야');
    expect(todo(c, 3)[1]).toEqual([]);
    expect(todo(c, 0)[4]).toEqual(['먼저 부담작업을 체크']);
  });
});

describe('받은 값 거르기', () => {
  it('AI 그림에서 스크립트와 바깥 주소를 막는다', () => {
    const wrap = (s: string) => `<svg viewBox="0 0 1 1">${s}</svg>`;
    expect(readSvg(wrap('<path d="M0 0"/>'))).toContain('xmlns=');
    for (const bad of ['<script>1</script>', '<image href="https://x"/>', '<path onclick="1"/>', '<use href="#a"/>', '<rect fill="url(https://x)"/>', '<style>a{}</style>', '<foreignObject/>', '&x;']) expect(readSvg(wrap(bad))).toBeUndefined();
    expect(readSvg('<div></div>')).toBeUndefined();
    for (const svg of Object.values(FIGURE_SVG)) expect(readSvg(svg)).toBe(svg);
  });
  it('모르는 값과 범위를 벗어난 값을 버린다', () => {
    expect(readMarks([{ part: 'back', x: 2, y: -1 }, { part: 'head', x: 0, y: 0 }])).toEqual([{ part: 'back', x: 1, y: 0 }]);
    expect(readReba({ score: { trunk: 99 }, adds: ['x', 'knee30', 'knee60'] })).toMatchObject({ score: { trunk: 1 }, adds: ['knee60'] });
    expect(readAnswers({ sex: '?', age: -3, parts: { back: { long: 9 }, x: {} } })).toMatchObject({ sex: '', age: 0, parts: { back: { long: 4, pain: 0, often: 0 } } });
    const c = readContent({ jobs: [{ units: [{ burdens: [4, 4, 99], photos: [{ file: '../x' }] }] }], year: 'x' });
    expect(c.year).toBe(2020);
    expect(c.jobs[0].units[0]).toMatchObject({ burdens: [4, 11], photos: [] });
    expect(c.law.sections).toEqual(LAWS);
  });
  it('저장했다 읽어도 같다', () => { const c = newContent(2027, staff); c.jobs[0].units[0] = fillUnit({ ...c.jobs[0].units[0], burdens: [4, 5], reba: NEW_REBA() }); c.education.handout = basicHandout(c); expect(readContent(JSON.parse(JSON.stringify(c)))).toEqual(c); });
});

describe('인쇄', () => {
  const c = newContent(2027, staff);
  const sheets = (html: string) => html.split('<section class="sheet').length - 1;
  it('부담작업마다 평가표, 정밀조사표, REBA가 한 장씩 는다', () => {
    const empty = sheets(report({ ...place, content: c, stats: null }));
    c.jobs[0].units[0].burdens = [4];
    c.jobs[1].units[0].burdens = [3];
    expect(sheets(report({ ...place, content: c, stats: null }))).toBe(empty + 3 + 1); // 개선의견은 부서마다 한 장
  });
  it('이름과 글을 이스케이프한다', () => {
    const bad = structuredClone(c);
    bad.investigator = '<img src=x onerror=1>';
    bad.targets[0].name = '<b>x';
    const html = report({ ...place, content: bad, stats: null }) + symptoms(bad.targets, 0, '<i>');
    expect(html).not.toMatch(/<img src=x|<b>x|<i>&nbsp;|\| <i>/);
  });
  it('증상조사표는 사람마다 두 쪽, 교육자료는 두 쪽이다', () => {
    expect(sheets(symptoms(c.targets, 2, 'x'))).toBe((c.targets.length + 2) * 2);
    expect(sheets(handout(basicHandout(c), 2027, 'x', 'y'))).toBe(2);
    expect(basicHandout(c).blocks[1].lines.join()).toContain(BURDENS[3].short);
  });
  it('사진 파일은 그대로 두고 표시만 겹친다', () => {
    const svg = photoSvg({ file: 'f', w: 1000, h: 800, marks: [{ part: 'back', x: 0.99, y: 0.5 }, { part: 'neck', x: 0.99, y: 0.52 }] });
    expect(svg).toContain('<image href="/api/msk-files/f" width="1000" height="800"/>');
    const labels = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
    expect(labels).toHaveLength(2);
    expect(labels.every(([x, , w]) => x >= 0 && x + w <= 1000)).toBe(true);
    expect(labels[1][1] - labels[0][1]).toBeGreaterThanOrEqual(labels[0][3]);
  });
});

it('조사 두 달 전부터 증상조사표를 나눠 주게 알린다', () => {
  const record = { id: 'r', menu: 'musculoskeletal', status: '예정', due_on: '2027-05-24' } as WorkRecord;
  expect(mskRoutines([record, { ...record, id: 'x', status: '완료' }], new Set())).toMatchObject([{ key: 'msk:symptom:r', from: '2027-03-25', by: '2027-04-14' }]);
});
it('드라이브 주소만 받는다', () => {
  const { links, bad } = readLines('직원명부 | 가상명부 | https://drive.google.com/file/d/a/view\n\n급여 | x | https://evil.example\n없는곳 | x | https://drive.google.com/x\n급여 | y | javascript:alert(1)');
  expect(links).toEqual([{ spot: 'roster', name: '가상명부', url: 'https://drive.google.com/file/d/a/view', path: null }]);
  expect(bad).toEqual([3, 4, 5]);
});
