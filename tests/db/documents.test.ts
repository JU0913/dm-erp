import { describe, expect, it } from "vitest";
import { certInput, EMP, SITE, templateId, withTx, type Query } from "./helpers";

async function draft(q: Query, issuedOn: string, input = certInput(), site = SITE.seocho, key = "employment_cert") {
  const t = await templateId(q, key);
  const [doc] = await q.sql(
    `insert into public.documents (site_id, template_id, template_version_id, issued_on, input, subject_employee_id)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [site, t.id, t.version_id, issuedOn, JSON.stringify(input), (input as { employee?: { id: string } }).employee?.id ?? null],
  );
  return doc;
}

describe("발행과 snapshot", () => {
  it("발행일에 따라 상호가 달라지고 번호가 부여된다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const before = await draft(q, "2026-12-31");
      const after = await draft(q, "2027-01-04");
      const [a] = await q.sql("select * from public.issue_document($1)", [before.id]);
      const [b] = await q.sql("select * from public.issue_document($1)", [after.id]);
      expect(a.snapshot.company.legal_name).toBe("주식회사 디엠공업사");
      expect(b.snapshot.company.legal_name).toBe("주식회사 디엠오토컴플렉스");
      expect(a.doc_no).toMatch(/^증명-2026-\d{4}$/);
      expect(b.doc_no).toMatch(/^증명-2027-\d{4}$/);
      expect(a.snapshot.site.address).toBe("서울특별시 서초구 양재동");
      expect(a.snapshot.input.purpose).toBe("금융기관 제출");
    });
  });

  it("사업장을 바꾸면 주소가 바뀐다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const [c1] = await q.sql("select public.document_context($1, '2026-12-16') as c", [SITE.seocho]);
      const [c2] = await q.sql("select public.document_context($1, '2026-12-16') as c", [SITE.bangbae]);
      expect(c1.c.site.address).toBe("서울특별시 서초구 양재동");
      expect(c2.c.site.address).toBe("서울특별시 서초구 방배동 남태령 인근");
    });
  });

  it("회사정보를 바꿔도 발행한 문서는 그대로다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const d = await draft(q, "2026-12-20");
      await q.sql("select public.issue_document($1)", [d.id]);
      await q.sql(
        `insert into public.company_profiles (legal_name, effective_from) values ('주식회사 바뀐이름', '2026-12-01')`,
      );
      const [ctx] = await q.sql("select public.document_context($1, '2026-12-20') as c", [SITE.seocho]);
      expect(ctx.c.company.legal_name).toBe("주식회사 바뀐이름");
      const [doc] = await q.sql("select snapshot from public.documents where id = $1", [d.id]);
      expect(doc.snapshot.company.legal_name).toBe("주식회사 디엠공업사");
    });
  });

  it("필수 회사정보가 비어 있으면 발행이 막힌다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      // 2025년에는 대표자·사업자번호가 빈 최초 행만 유효
      const d = await draft(q, "2025-06-02");
      await expect(q.savepoint(() => q.sql("select public.issue_document($1)", [d.id]))).rejects.toThrow(
        /MISSING_FIELDS:.*company\.biz_no.*company\.ceo_name/,
      );
    });
  });

  it("필수 입력값이 비어 있으면 발행이 막힌다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const d = await draft(q, "2026-12-16", { ...certInput(), purpose: " " });
      await expect(q.savepoint(() => q.sql("select public.issue_document($1)", [d.id]))).rejects.toThrow(/input\.purpose/);
    });
  });

  it("발행 문서는 수정·삭제할 수 없다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const d = await draft(q, "2026-12-16");
      await q.sql("select public.issue_document($1)", [d.id]);
      await q.as("postgres"); // RLS 를 우회해도 트리거가 막는다
      await expect(
        q.savepoint(() => q.sql(`update public.documents set input = '{}' where id = $1`, [d.id])),
      ).rejects.toThrow(/발행된 문서는 수정할 수 없습니다/);
      await expect(q.savepoint(() => q.sql(`delete from public.documents where id = $1`, [d.id]))).rejects.toThrow(
        /삭제할 수 없습니다/,
      );
    });
  });

  it("개정본: 원본은 개정됨, 번호는 -R1", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const d = await draft(q, "2026-12-16");
      const [issued] = await q.sql("select * from public.issue_document($1)", [d.id]);
      const [{ create_revision: revId }] = await q.sql("select public.create_revision($1)", [d.id]);
      await q.sql(`update public.documents set input = input || '{"purpose":"관공서 제출"}' where id = $1`, [revId]);
      const [rev] = await q.sql("select * from public.issue_document($1)", [revId]);
      expect(rev.doc_no).toBe(`${issued.doc_no}-R1`);
      expect(rev.snapshot.input.purpose).toBe("관공서 제출");
      const [orig] = await q.sql("select status, snapshot from public.documents where id = $1", [d.id]);
      expect(orig.status).toBe("superseded");
      expect(orig.snapshot.input.purpose).toBe("금융기관 제출");
    });
  });

  it("문서번호는 연도별로 이어진다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const a = await draft(q, "2026-03-01");
      const b = await draft(q, "2026-03-02");
      const [x] = await q.sql("select doc_no from public.issue_document($1)", [a.id]);
      const [y] = await q.sql("select doc_no from public.issue_document($1)", [b.id]);
      const n = (s: string) => Number(s.split("-").pop());
      expect(n(y.doc_no)).toBe(n(x.doc_no) + 1);
    });
  });

  it("변경은 audit_logs 에 남는다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const d = await draft(q, "2026-12-16");
      await q.sql("select public.issue_document($1)", [d.id]);
      const logs = await q.sql(
        "select action, actor_id from public.audit_logs where table_name = 'documents' and row_id = $1 order by id",
        [d.id],
      );
      expect(logs.map((l) => l.action)).toEqual(["insert", "update"]);
      expect(logs[0].actor_id).not.toBeNull();
    });
  });
});

describe("권한", () => {
  it("직원은 재직증명서를 발행할 수 없다", async () => {
    await withTx(async (q) => {
      await q.as("staff");
      await expect(q.savepoint(() => draft(q, "2026-12-16"))).rejects.toThrow(/row-level security/);
    });
  });

  it("직원은 본인 대상 발행 문서를 볼 수 있고, 다른 사람 문서는 못 본다", async () => {
    await withTx(async (q) => {
      await q.as("admin");
      const mine = await draft(q, "2026-12-16", certInput(EMP.park));
      const other = await draft(q, "2026-12-16", { ...certInput(EMP.choi), employee: { ...certInput().employee, id: EMP.choi } });
      await q.sql("select public.issue_document($1)", [mine.id]);
      await q.sql("select public.issue_document($1)", [other.id]);
      await q.as("staff");
      const rows = await q.sql("select id from public.documents where id = any($1)", [[mine.id, other.id]]);
      expect(rows.map((r) => r.id)).toEqual([mine.id]);
    });
  });

  it("직원은 계좌와 다른 직원 정보를 볼 수 없다", async () => {
    await withTx(async (q) => {
      await q.as("staff");
      expect(await q.sql("select * from public.bank_accounts")).toHaveLength(0);
      const emps = await q.sql("select id from public.employees");
      expect(emps.map((e) => e.id)).toEqual([EMP.park]);
      expect(await q.sql("select * from public.audit_logs")).toHaveLength(0);
    });
  });

  it("부서담당은 자기 부서 직원만 본다", async () => {
    await withTx(async (q) => {
      await q.as("manager");
      const emps = await q.sql("select name from public.employees order by name");
      expect(emps.map((e) => e.name)).toEqual(["박예시", "이테스트"]);
    });
  });

  it("관리자만 회사정보를 바꾼다", async () => {
    await withTx(async (q) => {
      await q.as("manager");
      await expect(
        q.savepoint(() => q.sql(`insert into public.company_profiles (legal_name, effective_from) values ('x', '2030-01-01')`)),
      ).rejects.toThrow(/row-level security/);
      const updated = await q.sql(`update public.sites set name = 'x' returning id`);
      expect(updated).toHaveLength(0);
    });
  });

  it("민감 양식(근로계약서)은 지정된 사람만 발행할 수 있다", async () => {
    await withTx(async (q) => {
      const t = await templateId(q, "labor_contract");
      await q.as("manager");
      const [m] = await q.sql("select public.can_issue_template($1) as ok", [t.id]);
      expect(m.ok).toBe(false);
      await q.as("admin"); // 대표(is_owner)는 자동 허용
      const [a] = await q.sql("select public.can_issue_template($1) as ok", [t.id]);
      expect(a.ok).toBe(true);
    });
  });

  it("주민등록번호 컬럼은 없다", async () => {
    await withTx(async (q) => {
      const cols = await q.sql(
        `select table_name, column_name from information_schema.columns
         where table_schema = 'public' and (column_name ilike '%rrn%' or column_name ilike '%resident%' or column_name ilike '%jumin%')`,
      );
      expect(cols).toEqual([]);
    });
  });
});
