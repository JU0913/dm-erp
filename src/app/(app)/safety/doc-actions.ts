'use server';

import { revalidatePath } from 'next/cache';
import { DUTY_LEVELS } from '@/config/safety';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { AiError, aiReady, rewritePolicy } from '@/lib/ai';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { readPlan, type GoalPlan } from '@/lib/goal-plan';
import { planFromHwpx } from '@/lib/hwpx';
import { addOfficeDoc, readOfficeDocs, type OfficeDocKey } from '@/lib/office-docs';
import { readGoals, readOrg, readPolicy, type Policy } from '@/lib/safety';
import { createClient } from '@/lib/supabase/server';

const admin = async () => (await requireUser()).role === 'admin';
async function store(doc: { key: OfficeDocKey; year?: number; effective_on: string; body: object }, message: string): Promise<ActionState> {
  if (hasResidentNo(JSON.stringify(doc.body))) return fail(RESIDENT_NO_ERROR);
  if (!(await addOfficeDoc(await createClient(), doc))) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message };
}

/** 방침을 새 판으로 저장한다. 이전 방침은 그대로 남는다. */
export async function savePolicy(raw: unknown, effectiveOn: string): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  const body = readPolicy(raw);
  if (!body || body.items.some((i) => !i.body)) return fail('방침의 내용을 모두 적어 주세요.');
  if (!isDate(effectiveOn)) return fail('정한 날을 확인해 주세요.');
  return store({ key: 'policy', effective_on: effectiveOn, body }, '경영방침을 저장했습니다. 이전 방침도 남아 있습니다.');
}

export type PolicyDraft = { ok: true; policy: Policy; note: string } | { ok: false; message: string };
/** 지금 글과 부탁만 AI에 보낸다. 회사 이름과 대표자 이름은 보내지 않는다. */
export async function askPolicy(raw: unknown, request: string): Promise<PolicyDraft> {
  const no = (message: string): PolicyDraft => ({ ok: false, message });
  if (!(await admin())) return no(NO_PERMISSION);
  if (!aiReady()) return no('AI 키가 아직 없습니다. ERP 폴더의 DM_ERP_ai_key를 두 번 클릭해 넣어 주세요.');
  const policy = readPolicy(raw);
  const wish = String(request).trim();
  if (!policy) return no('고칠 방침이 없습니다.');
  if (!wish || wish.length > 500) return no('어떻게 고칠지 500자 안으로 적어 주세요.');
  if (hasResidentNo(wish)) return no(RESIDENT_NO_ERROR);
  try {
    const made = await rewritePolicy(policy, wish);
    const next = readPolicy(made);
    return next && next.items.every((i) => i.body) ? { ok: true, policy: next, note: String(made.note ?? '').slice(0, 300) } : no('AI가 글을 만들지 못했습니다. 다시 눌러 주세요.');
  } catch (error) { return no(error instanceof AiError ? error.message : 'AI가 답하지 못했습니다. 다시 눌러 주세요.'); }
}

/** 목표와 세부추진계획은 한 해에 한 벌이다. 한쪽을 저장할 때 다른 쪽을 잃지 않는다. */
const savedGoals = async (year: number) => ((await readOfficeDocs(await createClient(), 'goals', year))[0]?.body ?? {}) as object;
const goodYear = (year: number) => Number.isInteger(year) && year >= 2026 && year <= 2100;
export async function saveGoalPlan(raw: unknown, year: number): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  if (!goodYear(year)) return fail('연도를 확인해 주세요.');
  const plan = readPlan(raw);
  if (!plan) return fail('추진계획을 하나 이상 적어 주세요.');
  return store({ key: 'goals', year, effective_on: todayInSeoul(), body: { ...(await savedGoals(year)), plan } }, `${year}년 세부추진계획을 저장했습니다.`);
}
export type PlanFile = { ok: true; plan: GoalPlan } | { ok: false; message: string };
/** 한글 파일의 표를 읽어 돌려준다. 저장은 사람이 보고 누른다. */
export async function readPlanFile(form: FormData): Promise<PlanFile> {
  const no = (message: string): PlanFile => ({ ok: false, message });
  if (!(await admin())) return no(NO_PERMISSION);
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return no('파일을 골라 주세요.');
  if (file.size > 5 * 1024 * 1024) return no('5MB보다 큰 파일은 읽지 않습니다.');
  if (!/\.hwpx$/i.test(file.name)) return no('.hwpx 파일만 읽을 수 있습니다. 한글에서 다른 이름으로 저장을 눌러 HWPX로 바꿔 주세요.');
  const plan = planFromHwpx(new Uint8Array(await file.arrayBuffer()));
  return plan ? { ok: true, plan } : no('이 파일에서 세부추진계획 표를 찾지 못했습니다. 별지 3 양식인지 확인해 주세요.');
}

export async function saveGoals(raw: unknown, year: number): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  if (!goodYear(year)) return fail('연도를 확인해 주세요.');
  const items = readGoals({ items: raw });
  if (!items.length) return fail('목표를 하나 이상 골라 주세요.');
  return store({ key: 'goals', year, effective_on: todayInSeoul(), body: { ...(await savedGoals(year)), items } }, `${year}년 목표 ${items.length}개를 저장했습니다.`);
}

export async function saveOrg(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  const all = (key: string) => form.getAll(key).map(String);
  const [departments, heads, notes] = [all('department'), all('head'), all('head_duty')];
  const [tasks, when] = [all('task'), all('when')];
  const levels = Object.fromEntries((['ceo', 'officer', 'supervisor', 'staff'] as const).map((k) => [k, all(k)]));
  const body = readOrg({
    officer: form.get('officer'), supervisors: departments.map((department, i) => ({ department, id: heads[i], duty: notes[i] })),
    duties: tasks.map((task, i) => ({ task, when: when[i], ...Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v[i] ?? DUTY_LEVELS[4]])) })),
  });
  return store({ key: 'org', effective_on: todayInSeoul(), body }, '조직도와 업무분장을 저장했습니다.');
}
