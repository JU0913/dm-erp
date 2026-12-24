import 'server-only';
import { corpName } from '@/lib/doc-engine/render';
import { getSources } from '@/lib/documents';
import { pickEffective } from '@/lib/effective';
import { newContent, readAnswers, readContent, type Answer, type Content } from '@/lib/msk';
import { photoUrl } from '@/lib/msk-figures';
import type { createClient } from '@/lib/supabase/server';
import type { WorkRecord } from '@/lib/work';
import { readWork } from '@/lib/work-data';

type Client = Awaited<ReturnType<typeof createClient>>;
export const MSK = 'musculoskeletal';
export type Survey = { id: string; record_id: string; content: Content; updated_at: string };

export async function readSurveys(supabase: Client): Promise<Survey[]> {
  const { data, error } = await supabase.from('msk_surveys').select('id, record_id, content, updated_at').is('deleted_at', null);
  if (error) throw new Error('근골격계 조사를 읽지 못했습니다.');
  return data.map((r) => ({ ...r, content: readContent(r.content) }));
}
export async function readSurvey(supabase: Client, id: string): Promise<Survey | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await supabase.from('msk_surveys').select('id, record_id, content, updated_at').eq('id', id).is('deleted_at', null).maybeSingle();
  return data && { ...data, content: readContent(data.content) };
}
/** 증상조사 답. 건강정보를 볼 수 있게 지정받지 않았으면 null이다(RLS로도 막힌다). */
export async function readMskAnswers(supabase: Client, survey: string): Promise<Answer[] | null> {
  if (!(await supabase.rpc('has_grant', { wanted: 'health_check' })).data) return null;
  const { data, error } = await supabase.from('msk_answers').select('person, dept, answers').eq('survey_id', survey).is('deleted_at', null).order('created_at');
  if (error) throw new Error('증상조사 답을 읽지 못했습니다.');
  return data.map((r) => ({ person: r.person, dept: r.dept, answers: readAnswers(r.answers) }));
}
/** 보내주신 양식에서 떼어 둔 그림의 주소. */
export async function readFormArt(supabase: Client): Promise<{ reba?: string; tasks?: string }> {
  const { data } = await supabase.from('msk_files').select('id, slot').in('slot', ['reba', 'tasks']).is('deleted_at', null).order('created_at');
  return Object.fromEntries((data ?? []).map((f) => [f.slot, photoUrl(f.id)]));
}
export type StaffRow = { id: string; name: string; department: string; position: string; duty: string; hired_on: string };
export async function readStaff(supabase: Client, today: string): Promise<StaffRow[]> {
  const { data, error } = await supabase.from('employees').select('id, name, department, position, duty, hired_on, left_on').is('deleted_at', null).lte('hired_on', today).order('name');
  if (error) throw new Error('직원명부를 읽지 못했습니다.');
  return data.filter((e) => !e.left_on || e.left_on >= today);
}
/** 표지와 보고서에 들어가는 회사 이름, 사업소, 소재지. 등록한 것이 없으면 보내주신 양식의 값을 쓴다. */
export async function readPlace(supabase: Client, day: string) {
  const { companies, sites } = await getSources(supabase);
  const company = pickEffective(companies, day);
  const site = sites.find((s) => s.status === '운영');
  return { company: corpName(company?.legal_name ?? '') || '(주)디엠공업사', site: site?.name || '서초정비사업소', address: site?.address || company?.hq_address || '' };
}
export async function readMskRecords(supabase: Client): Promise<WorkRecord[]> {
  return (await readWork(supabase, MSK)).sort((a, b) => (b.due_on ?? '').localeCompare(a.due_on ?? ''));
}
export function startContent(record: WorkRecord, staff: StaffRow[], surveys: Survey[], today: string): Content {
  const last = [...surveys].sort((a, b) => b.content.year - a.content.year)[0]?.content;
  return newContent(Number((record.due_on ?? today).slice(0, 4)), staff, last);
}
