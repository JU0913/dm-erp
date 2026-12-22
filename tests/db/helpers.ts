import pg from "pg";

export const DB_URL = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export const AUTH = {
  admin: "00000000-0000-4000-8000-000000000601",
  manager: "00000000-0000-4000-8000-000000000602",
  staff: "00000000-0000-4000-8000-000000000603",
} as const;
export const SITE = {
  seongsu: "00000000-0000-4000-8000-000000000101",
  seocho: "00000000-0000-4000-8000-000000000102",
  bangbae: "00000000-0000-4000-8000-000000000103",
};
export const EMP = { kim: "00000000-0000-4000-8000-000000000501", park: "00000000-0000-4000-8000-000000000503", choi: "00000000-0000-4000-8000-000000000504" };

export type Who = keyof typeof AUTH;

/**
 * 하나의 트랜잭션 안에서 사용자 역할로 쿼리를 실행하고 마지막에 ROLLBACK 한다.
 * 테스트끼리 데이터가 섞이지 않는다.
 */
export async function withTx<T>(fn: (q: Query) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  try {
    await client.query("begin");
    const q: Query = {
      as: async (who) => {
        await client.query("reset role");
        if (who === "postgres") return;
        await client.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: AUTH[who], role: "authenticated" }),
        ]);
        await client.query("set local role authenticated");
      },
      sql: async (text, params) => (await client.query(text, params)).rows,
      savepoint: async (f) => {
        await client.query("savepoint sp");
        try {
          const r = await f();
          await client.query("release savepoint sp");
          return r;
        } catch (e) {
          await client.query("rollback to savepoint sp");
          throw e;
        }
      },
    };
    return await fn(q);
  } finally {
    await client.query("rollback").catch(() => {});
    await client.end();
  }
}

export interface Query {
  as(who: Who | "postgres"): Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql(text: string, params?: unknown[]): Promise<any[]>;
  savepoint<T>(f: () => Promise<T>): Promise<T>;
}

export async function templateId(q: Query, key: string): Promise<{ id: string; version_id: string }> {
  const [row] = await q.sql(
    `select t.id, v.id as version_id from public.document_templates t
     join public.template_versions v on v.template_id = t.id
     where t.key = $1 order by v.version desc limit 1`,
    [key],
  );
  return row;
}

export const certInput = (empId = EMP.park) => ({
  cert_type: "재직증명서",
  employee: { id: empId, name: "박예시", department: "정비팀(가상)", position: "사원", job_title: null, hired_on: "2023-02-13", left_on: null },
  period_from: "2023-02-13",
  purpose: "금융기관 제출",
});
