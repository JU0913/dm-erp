import { randomInt } from 'node:crypto';

export const PASSWORD_RULE = '12자 이상, 영문 대문자·소문자와 숫자를 모두 넣어 주세요. 이메일 아이디는 넣을 수 없습니다.';

/** 쓸 수 없는 비밀번호면 이유를 준다. GoTrue 설정(nas/docker-compose.yml)과 같은 기준이다. */
export function passwordProblem(password: string, email: string): string | null {
  const id = email.split('@')[0].toLowerCase();
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) return PASSWORD_RULE;
  if (new TextEncoder().encode(password).length > 72) return '비밀번호가 너무 깁니다. 72자(한글은 24자)까지 쓸 수 있습니다.';
  if (id.length >= 4 && password.toLowerCase().includes(id)) return PASSWORD_RULE;
  if (new Set(password).size < 6) return '같은 글자가 너무 많습니다. 서로 다른 글자를 6개 이상 쓰세요.';
  return null;
}

// 0과 O, 1과 l처럼 헷갈리는 글자는 뺀다.
const SETS = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
/** 한 번 쓰고 바꿀 임시 비밀번호. 읽어 주기 쉽게 4자씩 끊는다. */
export function temporaryPassword(): string {
  for (;;) {
    const all = SETS.join('');
    const text = Array.from({ length: 16 }, () => all[randomInt(all.length)]).join('');
    if (SETS.every((set) => [...text].some((c) => set.includes(c)))) return text.match(/.{4}/g)!.join('-');
  }
}

const LIMIT = 5;
const LOCK_MS = 10 * 60_000;
const failures = new Map<string, { count: number; until: number }>();
/** 같은 이메일로 5번 틀리면 10분 동안 막는다. */
export const loginLocked = (email: string, now = Date.now()) => (failures.get(email)?.count ?? 0) >= LIMIT && failures.get(email)!.until > now;
export function loginFailed(email: string, now = Date.now()) {
  const before = failures.get(email);
  if (failures.size > 1000) failures.clear();
  failures.set(email, { count: before && before.until > now ? before.count + 1 : 1, until: now + LOCK_MS });
}
export const loginPassed = (email: string) => { failures.delete(email); };
