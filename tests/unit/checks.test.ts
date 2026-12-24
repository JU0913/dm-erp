import { describe, expect, it } from 'vitest';
import { CHECK_KEYS, CHECKS, checkDef, checksOf } from '@/config/checks';
import { findArea, screensOf } from '@/config/menu';
import { REGISTERS, type Register } from '@/config/registers';
import { docsOf, missingProofs } from '@/config/training-docs';
import { checkRows } from '@/lib/checks';
import { matchProduct, productName } from '@/lib/msds';
import { technicianRoutines, technicianState } from '@/lib/technicians';
import { checkFile, detectFile } from '@/lib/training-files';
import { bundle } from '@/lib/training-print';
import { carryOver, checkOf, QUICK_MENUS, workItems, type WorkRecord } from '@/lib/work';

const TODAY = '2030-05-15';
const rec = (r: Partial<WorkRecord>): WorkRecord => ({
  id: r.title ?? 'x', menu: 'inspections', title: '가상', status: '예정', risk: '보통', due_on: null, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: null, evidence: null, evidence_note: '', created_at: '2030-05-01T00:00:00Z', updated_at: '2030-05-01T00:00:00Z', ...r,
});
describe('점검·검사', () => {
  it('열두 항목이 모두 업무 대장에 있고 칸 이름이 겹치지 않는다', () => {
    expect(CHECK_KEYS).toHaveLength(12);
    for (const key of CHECK_KEYS) {
      const def = checkDef(key);
      expect((REGISTERS[def.menu] as Register).kind, key).toBe('task');
      expect(new Set(def.fields.map((f) => f.key)).size, key).toBe(def.fields.length);
      for (const k of Object.keys(def.defaults ?? {})) expect(def.fields.map((f) => f.key), key).toContain(k);
    }
    expect(checksOf('inspections')).toEqual(['precision', 'pressure', 'lift']);
    expect(QUICK_MENUS).not.toContain('inspections'); // 항목을 골라야 해서 빠른 등록에서 뺀다
  });
  it('항목을 적기 전의 기록도 알아본다', () => {
    expect(checkOf(rec({ data: { check: 'lift' } }))).toBe('lift');
    expect(checkOf(rec({ menu: 'filters' }))).toBe('filter');
    expect(checkOf(rec({ menu: 'health-checks', data: { type: '배치 전' } }))).toBe('placement');
    expect(checkOf(rec({ data: {} }))).toBeUndefined();
    expect(checkOf(rec({ menu: 'patrol' }))).toBeUndefined();
  });
  it('끝난 검사와 다음 차례를 한 줄로 묶는다', () => {
    const done = rec({ id: 'a', title: '리프트 1', status: '완료', due_on: '2030-05-01', done_on: '2030-05-03', evidence: '첨부 파일', data: { check: 'lift', result: '이상 없음' } });
    const open = rec({ id: 'b', title: '리프트 1', due_on: '2030-11-03', data: { check: 'lift' } });
    const other = rec({ id: 'c', title: '리프트 2', due_on: '2030-05-20', data: { check: 'lift' } });
    const rows = checkRows([done, open, other], [{ record_id: 'a' }, { record_id: 'a' }], (m) => m !== 'health-checks');
    const lifts = rows.filter((r) => r.check === 'lift');
    expect(lifts.map((r) => [r.title, r.planned, r.done, r.result, r.evidence, r.next])).toEqual([['리프트 2', '2030-05-20', null, '', '', '2030-05-20'], ['리프트 1', '2030-05-01', '2030-05-03', '이상 없음', '파일 2개', '2030-11-03']]);
    expect(rows).toHaveLength(13);
    expect(rows.filter((r) => r.hidden).map((r) => r.check)).toEqual(['general', 'special', 'placement']);
    expect(workItems([open])[0].href).toBe('/work/inspections?id=b&done');
  });
  it('다음 차례에는 되풀이되는 것만 넘긴다', () => {
    expect(carryOver(CHECKS.workenv, { check: 'workenv', process: '판금', agency: '가상 기관', on: '2030-01-01', result: '기준 안', cycle: 6, reported_on: '2030-02-01' }, true))
      .toEqual({ check: 'workenv', process: '판금', agency: '가상 기관', cycle: 6 });
    expect(carryOver(CHECKS.lift, { check: 'lift', items: '와이어', hazard: '누유', person: '가상' }, true)).toMatchObject({ items: '와이어', person: '가상' });
    expect(carryOver(CHECKS.lift, { check: 'lift', hazard: '누유' }, true)).not.toHaveProperty('hazard');
  });
});
describe('정비 자격인력', () => {
  const holidays = new Set<string>();
  const staff = [{ id: 'p', name: '가상일', left_on: null as string | null }, { id: 'q', name: '가상이', left_on: null as string | null }];
  const tech = (id: string, owner: string, data: WorkRecord['data']) => rec({ id, menu: 'technicians', title: owner, status: '사용 중', owner_id: owner, data });
  const run = (records: WorkRecord[], people = staff, required = 2) => technicianRoutines({ records, staff: people, required, today: TODAY, holidays }).map((r) => [r.title, r.due]);
  it('선임하고 신고하지 않으면 20일 기한이 나온다', () => {
    const chief = tech('a', 'p', { type: '정비책임자', on: '2030-05-10' });
    expect(run([chief, tech('b', 'q', { type: '정비요원' })])).toEqual([['정비책임자 선임 신고 · p', '2030-05-30']]);
    expect(run([{ ...chief, data: { ...chief.data, reported_on: '2030-05-12' } }, tech('b', 'q', { type: '정비요원' })])).toEqual([]);
  });
  it('퇴사하면 해임 신고와 모자란 인원을 알려준다', () => {
    const people = [{ ...staff[0], left_on: '2030-05-14' }, staff[1]];
    const list = [tech('a', 'p', { type: '정비책임자', on: '2029-01-01', reported_on: '2029-01-05' }), tech('b', 'q', { type: '정비요원' })];
    expect(run(list, people)).toEqual([['정비책임자 해임 신고 · p', '2030-06-03'], ['정비 자격인력 1명 모자람', '2030-05-22']]);
    expect(technicianState(list, people, TODAY)).toMatchObject({ active: 1, chiefs: 0 });
    expect(run([])).toEqual([]); // 아직 등록하지 않았으면 재촉하지 않는다
  });
});
it('MSDS 파일 이름으로 제품을 찾는다', () => {
  const list = ['Autoclear HyPerform HS Fast', 'WT 300', 'WT 303', 'WT', '특 락카 희석제'].map((title) => ({ id: title, title }));
  expect(matchProduct('N_Autoclear_HyPerform_HS_Fast_MSDS.pdf', list)).toBe('Autoclear HyPerform HS Fast');
  expect([matchProduct('wt303.pdf', list), matchProduct('특락카희석제_msds.pdf', list), matchProduct('다른 제품.pdf', list)]).toEqual(['WT 303', '특 락카 희석제', undefined]);
  expect([productName('N_새_도료_MSDS.pdf'), productName('MSDS.pdf')]).toEqual(['N 새 도료', '이름 없는 제품']);
});
it('교육 파일은 자리와 형식을 본다', () => {
  expect(checkFile('사진', 'a.HEIC', 10)).toMatch('HEIC');
  expect([checkFile('사진', 'a.jpg', 10), checkFile('교육자료', 'a.pptx', 10), checkFile('발송내역', 'a.pptx', 10), checkFile('교육자료', 'a.exe', 10)].map(Boolean)).toEqual([false, false, true, true]);
  expect(checkFile('교육자료', 'a.mp4', 51 * 1024 * 1024)).toMatch('50MB');
  expect([detectFile(new TextEncoder().encode('%PDF-1.7')), detectFile(new Uint8Array([0x50, 0x4b, 3, 4])), detectFile(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])), detectFile(new Uint8Array([1]))]).toEqual(['application/pdf', 'application/zip', 'video/mp4', undefined]);
});
it('교육마다 서류와 증빙이 다르고, 인쇄하는 값은 이스케이프한다', () => {
  expect([docsOf('disability').forms, docsOf('pension').proofs, docsOf('safety').forms]).toEqual([['poster', 'photo'], ['발송내역', '실시확인서'], ['log', 'photo']]);
  expect(missingProofs('pension', [{ kind: '발송내역' }])).toEqual(['실시확인서']);
  const html = bundle(['photo'], { course: { code: 'safety', name: '가상 교육' }, year: 2030, company: '가상<b>', phone: '', address: '', held: null, place: '<script>', count: 1, photos: Array.from({ length: 3 }, (_, i) => ({ url: `/x/${i}`, name: '"사진' })) }, '');
  expect([html.includes('<script>'), html.includes('가상<b>'), html.match(/교육 사진 첨부/g)?.length, html.match(/<img/g)?.length]).toEqual([false, false, 2, 3]);
});
it('메인화면이 있는 폴더를 찾는다', () => {
  expect(findArea('safety')?.group.id).toBe('repair');
  expect(findArea('training')).toBeUndefined();
  expect(screensOf('license').map((s) => s.id)).toEqual(['repair-changes', 'technicians']);
});
