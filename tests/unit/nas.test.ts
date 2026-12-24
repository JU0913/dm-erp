import { createHmac, createPublicKey, createSign, createVerify, createPrivateKey } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { expired, signingKeys, signKey } from '../../nas/tools.mjs';
import { loginFailed, loginLocked, loginPassed, passwordProblem, temporaryPassword } from '@/lib/password';
import { browserUrl } from '@/lib/supabase/env';

afterEach(() => vi.unstubAllEnvs());

it('약한 비밀번호와 이메일 아이디가 든 비밀번호는 쓸 수 없다', () => {
  const email = 'gasang@example.test';
  for (const bad of ['Short1a', 'alllowercase123', 'ALLUPPERCASE123', 'NoNumbersHereAa', 'Gasang-Garage-88', 'Aa1Aa1Aa1Aa1Aa1', `Aa1${'가나다라마바'.repeat(5)}`]) expect(passwordProblem(bad, email), bad).toBeTruthy();
  expect(passwordProblem('Orange-Garage-88', email)).toBeNull();
  for (let i = 0; i < 50; i += 1) expect(passwordProblem(temporaryPassword(), email)).toBeNull();
});

it('5번 틀리면 10분 동안 막고, 맞으면 처음부터 센다', () => {
  const at = Date.parse('2030-01-01T00:00:00Z');
  for (let i = 0; i < 4; i += 1) loginFailed('a@example.test', at);
  expect(loginLocked('a@example.test', at)).toBe(false);
  loginFailed('a@example.test', at);
  expect(loginLocked('a@example.test', at)).toBe(true);
  expect(loginLocked('b@example.test', at)).toBe(false);
  expect(loginLocked('a@example.test', at + 11 * 60_000)).toBe(false);
  loginPassed('a@example.test');
  loginFailed('a@example.test', at);
  expect(loginLocked('a@example.test', at)).toBe(false);
});

it('서명된 파일 주소는 NAS에서만 ERP와 같은 주소로 바꾼다', () => {
  expect(browserUrl('http://127.0.0.1:54321/storage/v1/object/sign/x')).toBe('http://127.0.0.1:54321/storage/v1/object/sign/x');
  vi.stubEnv('SUPABASE_URL', 'http://web:8000');
  expect(browserUrl('http://web:8000/storage/v1/object/sign/brand/a.png?token=t')).toBe('/storage/v1/object/sign/brand/a.png?token=t');
  expect(browserUrl('')).toBe('');
});

it('자동 백업은 30일치와 달마다 첫 백업 1년치를 남기고, 가장 새 7개는 지우지 않는다', () => {
  const day = (n: number) => new Date(Date.UTC(2030, 11, 31) - n * 86400_000).toISOString().slice(0, 10);
  const names = Array.from({ length: 500 }, (_, i) => `${day(i)}-023000`);
  const gone = new Set(expired([...names, 'memo', '2030-01-01'], day(0)));
  const left = names.filter((n) => !gone.has(n));
  expect(left.filter((n) => n > day(31))).toHaveLength(31);
  expect(gone.has('2030-06-01-023000')).toBe(false);
  expect(gone.has('2030-06-02-023000')).toBe(true);
  expect(gone.has('2029-10-01-023000')).toBe(true);
  expect(gone.has('memo')).toBe(false);
  const old = names.slice(-7);
  expect(expired(old, day(0))).toEqual([]);
});

it('서버 열쇠는 서로 맞고, 확인용 묶음에는 비밀 열쇠가 없다', () => {
  const secret = 'a'.repeat(64);
  const [head, body, sign] = signKey('service_role', secret, 1_900_000_000).split('.');
  expect(createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')).toBe(sign);
  expect(JSON.parse(Buffer.from(body, 'base64url').toString())).toMatchObject({ role: 'service_role', exp: 1_900_000_000 + 3650 * 86400 });
  const { JWT_KEYS, JWT_JWKS } = signingKeys(secret);
  const secretKey = JSON.parse(JWT_KEYS)[0];
  const open = JSON.parse(JWT_JWKS).keys[0];
  expect(open).not.toHaveProperty('d');
  const signature = createSign('sha256').update('x').sign(createPrivateKey({ key: secretKey, format: 'jwk' }));
  expect(createVerify('sha256').update('x').verify(createPublicKey({ key: open, format: 'jwk' }), signature)).toBe(true);
});
