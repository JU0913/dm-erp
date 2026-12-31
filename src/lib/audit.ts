import { findRegister } from '@/config/registers';
import { BANK_FIELDS, COMPANY_FIELDS, SITE_FIELDS } from '@/lib/company';
import { CONTRACT_FIELDS, RESIGN_FIELDS } from '@/lib/papers';
import { BASIC_FIELDS, PAY_FIELDS, PAYROLL_FIELDS, PRIVATE_FIELDS } from '@/lib/employees';
import { isRole, ROLE_LABEL } from '@/lib/roles';

export type Row = Record<string, unknown>;

export const TABLE_LABEL: Record<string, string> = {
  profiles: '사용자',
  allowed_emails: '초대',
  sensitive_grants: '민감 영역 권한',
  company_profiles: '법인정보',
  brand_assets: '로고·브랜드',
  bank_accounts: '계좌',
  sites: '사업장',
  files: '파일',
  documents: '문서',
  employees: '직원',
  employee_private: '직원 개인정보',
  employee_payroll: '직원 계좌·퇴직금',
  employee_pay: '직원 급여',
  document_templates: '양식',
  holidays: '공휴일',
  leave_rules: '연차 기준',
  leave_grants: '연차 부여',
  leave_entries: '연차 기록',
  tasks: '할 일',
  task_repeats: '되풀이되는 할 일',
  training_courses: '교육 기준',
  training_targets: '교육 대상 구분',
  training_plans: '교육 일정',
  training_years: '교육 시간 감면',
  training_sessions: '교육 기록',
  training_files: '교육 파일',
  app_settings: '설정',
  accidents: '산업재해',
  msk_surveys: '근골격계 조사',
  msk_answers: '근골격계 증상조사',
  msk_files: '근골격계 조사 파일',
  drive_links: '파일 바로가기',
  calendar_links: '구글 캘린더 연결',
  parking_forms: '주차증 신청서 빈 양식',
  parking_requests: '주차증 신청서',
  parking_units: '호수별 주차 대수',
  posting_docs: '비상연락망',
  office_docs: '회사 문서(방침·목표·조직도)',
  corp_papers: '법인서류',
  employee_papers: '근로계약·퇴사',
  work_records: '관리대장',
  work_files: '관리대장 첨부',
};
export const ACTION_LABEL: Record<string, string> = {
  insert: '등록', update: '수정', delete: '삭제', issue: '발행', print: '인쇄',
};
const FIELD_LABEL: Record<string, string> = {
  ...Object.fromEntries([...RESIGN_FIELDS, ...CONTRACT_FIELDS, ...COMPANY_FIELDS, ...BANK_FIELDS, ...SITE_FIELDS, ...BASIC_FIELDS, ...PRIVATE_FIELDS, ...PAYROLL_FIELDS, ...PAY_FIELDS].map((f) => [f.key, f.label])),
  name: '이름', role: '역할', display_name: '이름', deleted_at: '사용 중지·취소', area: '영역',
  effective_from: '시행일', ended_on: '사용 종료일', primary_color: '대표 색', storage_path: '파일', mime: '형식',
  leave_exempt: '연차 대상에서 뺌', day: '날짜', year: '연도', early_leave_days: '조기퇴근 1회 차감(일)',
  regular: '정기 연차', monthly: '월차', carried: '이월', prior_used: '2026년에 쓴 월차', adjustment: '조정',
  risk: '위험도', reply: '사용 계획서', start_on: '시작일', due_on: '기한', done_on: '처리한 날',
  code: '코드', section: '구분', cycle: '주기', audience: '대상', field_minutes: '현장직 시간(분)', office_minutes: '사무직 시간(분)', plan_month: '하기로 한 달', is_active: '사용',
  work_kind: '근무 구분', supervisor_on: '관리감독자 지정일', env_on: '환경기술인 임명일', privacy: '개인정보 취급', pension: '퇴직연금 가입', exempt: '교육 대상에서 뺌',
  no_accident: '전년도 산재 없음', checked_on: '산재 현황 조회한 날', evidence: '증빙·확인 근거', online_percent: '온라인 인정(%)',
  victim: '다친 사람', occurred_on: '사고가 난 날', occurred_time: '시각', injury: '다친 곳과 정도', description: '사고 내용', cause: '원인', prevention: '재발방지 대책',
  absence: '필요한 휴업', rest_days: '실제로 쉰 날수', claim: '산재 신청 결과', applied_on: '산재 신청한 날', decided_on: '승인·불승인된 날', reported_on: '조사표 낸 날',
  dated_on: '시행·발급일', kind: '구분', at_time: '시각', end_on: '끝나는 날(퇴직일)',
  slot: '일정', skipped: '하지 않음',
  held_on: '교육한 날', starts_at: '시작 시각', ends_at: '끝난 시각', minutes: '교육 시간(분)', method: '교육 방법', place: '장소', instructor: '강사',
  content: '교육 내용', materials: '사용 자료', attendees: '참석자',
  spot: '보이는 곳', person: '직원', dept: '부서', answers: '증상조사 답',
  menu: '메뉴', owner_id: '담당', paper: '종이 서류', paper_place: '서류 보관 위치', evidence_note: '확인한 내용', data: '내용',
  title: '제목', issued_on: '발행일', doc_no: '문서번호', void_reason: '폐기 사유', input: '문서 내용', size: '크기',
  url: '주소', sent_at: '보낸 때', sent_count: '보낸 일정 수', month: '신청 월', fee: '월 요금(원)', quota: '주차 가능 대수', indoor: '상가에 주차 대수', until_month: '마지막 달',
};
const HIDDEN = new Set(['id', 'user_id', 'created_at', 'created_by', 'updated_at', 'site_id', 'sort',
  'logo_file_id', 'seal_file_id', 'storage_bucket', 'sha256', 'snapshot', 'template_version_id',
  'revision_of_id', 'revision_no', 'pdf_file_id', 'file_id', 'issued_at', 'issued_by', 'employee_id', 'source_key', 'link', 'course_id', 'owner_id', 'equipment_id', 'source_id', 'record_id', 'survey_id', 'person']);

const DOC_STATUS: Record<string, string> = { draft: '작성 중', issued: '발행', superseded: '개정됨', void: '폐기', open: '할 일', done: '완료', skipped: '필요 없음', planned: '예정' };
const KIND: Record<string, string> = { task: '할 일', event: '일정', contract: '근로계약서', resign: '퇴사', articles: '정관', business: '사업자등록증', registry: '법인등기부등본', repair: '자동차정비업 등록증' };

function show(key: string, value: unknown) {
  if (key === 'menu') return findRegister(String(value))?.label ?? String(value);
  if (key === 'deleted_at') return value ? '예' : '아니요';
  if (typeof value === 'boolean') return value ? '예' : '아니요';
  if (key === 'attendees') return (value as { name: string; minutes: number }[]).map((a) => `${a.name}${a.minutes ? ` ${a.minutes}분` : ''}`).join(', ') || '없음';
  if (key === 'input') return value ? '있음' : '없음';
  if (key === 'status') return DOC_STATUS[String(value)] ?? String(value);
  if (key === 'kind') return KIND[String(value)] ?? String(value);
  if (key === 'role' && isRole(value)) return ROLE_LABEL[value];
  return value === null || value === undefined || value === '' ? '없음' : String(value);
}

/** 무엇에 대한 기록인지 알아볼 수 있는 이름. */
export function targetName(table: string, row: Row | null): string {
  const key = { drive_links: 'name', msk_files: 'name', profiles: 'email', allowed_emails: 'email', sites: 'name', bank_accounts: 'purpose', company_profiles: 'legal_name', documents: 'title', tasks: 'title', employees: 'name', holidays: 'name', training_courses: 'name', training_sessions: 'held_on', training_plans: 'slot', accidents: 'occurred_on', work_records: 'title', work_files: 'name', parking_requests: 'month', parking_units: 'name' }[table];
  return key ? String(row?.[key] ?? '') : '';
}

type LeaveChange = { name: string; work_date: string; from: string | null; to: string | null };
const LEAVE_LINES = 5;

/** 근골격계 조사는 내용이 길어서 바뀐 부분의 이름만 적는다. */
const PARTS_OF_SURVEY: Record<string, string> = { year: '연도', kind: '조사구분', on: '조사일', investigator: '조사자', manager: '담당자', targets: '대상 직원', jobs: '작업·평가', compliance: '법규 이행', law: '법규 글', education: '예방교육' };
const changedSteps = (before: unknown, after: unknown) => Object.entries(PARTS_OF_SURVEY).filter(([k]) => JSON.stringify((before as Row | null)?.[k]) !== JSON.stringify((after as Row | null)?.[k])).map(([, v]) => v).join(', ') || '바뀐 것 없음';

const cars = (request: unknown) => ((request as { vehicles?: { no: string }[] } | null | undefined)?.vehicles ?? []).map((v) => v.no).join(', ');

/** 변경 전후를 사람이 읽을 수 있는 줄로 바꾼다. */
export function describeChange(before: Row | null, after: Row | null): string[] {
  if (Array.isArray(after?.changes)) { // 연차 기록은 저장 한 번이 한 줄이다.
    const changes = after.changes as LeaveChange[];
    const lines = changes.slice(0, LEAVE_LINES).map((c) => `${c.name} ${c.work_date}: ${c.from ?? '출근'} → ${c.to ?? '출근'}`);
    return changes.length > LEAVE_LINES ? [...lines, `외 ${changes.length - LEAVE_LINES}건`] : lines;
  }
  const fields = findRegister(String((after ?? before)?.menu ?? ''))?.fields;
  if (fields) { // 관리대장의 칸은 메뉴마다 달라서 풀어서 견준다.
    const open = (row: Row | null) => { if (!row) return null; const { data, ...rest } = row; return { ...rest, ...Object.fromEntries(fields.map((f) => [f.label, (data as Row | null)?.[f.key] ?? ''])) }; };
    [before, after] = [open(before), open(after)];
  }
  return Object.keys({ ...before, ...after })
    .filter((key) => !HIDDEN.has(key) && JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .filter((key) => before || (after?.[key] !== null && after?.[key] !== ''))
    .map((key) => {
      const label = FIELD_LABEL[key] ?? key;
      if (key === 'input') return '문서 내용이 바뀜';
      if (key === 'body') return '비상연락망을 적거나 고침';
      if (key === 'request') return `신청 차량: ${cars(before?.[key]) ? `${cars(before?.[key])} → ` : ''}${cars(after?.[key]) || '없음'}`;
      if (key === 'answers') return '증상조사 답을 적거나 고침';
      if (key === 'content' && typeof (after ?? before)?.[key] === 'object') return `조사 내용: ${changedSteps(before?.[key], after?.[key])}`;
      if (before && after) return `${label}: ${show(key, before[key])} → ${show(key, after[key])}`;
      return `${label}: ${show(key, (after ?? before)?.[key])}`;
    });
}
