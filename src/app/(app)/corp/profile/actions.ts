'use server';

import { fail, NO_PERMISSION, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { readCompany } from '@/lib/company';
import { addVersion, cancelVersion } from '@/lib/versioned';

export async function addCompanyProfile(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { values, error } = readCompany(form);
  return error ? fail(error) : addVersion('company_profiles', '/corp/profile', form, values);
}

export async function cancelCompanyProfile(_prev: ActionState, form: FormData): Promise<ActionState> {
  return cancelVersion('company_profiles', '/corp/profile', form);
}
