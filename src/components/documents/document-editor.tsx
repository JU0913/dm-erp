"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, FileCheck2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { buildDocumentHtml } from "@/lib/doc-engine/document";
import { getPath, isEmpty } from "@/lib/doc-engine/render";
import { CONTEXT_PATHS } from "@/lib/doc-engine/context";
import { isFieldVisible, type DocInput, type EmployeeValue, type Field } from "@/lib/doc-engine/fields";
import { previewContext, saveAndIssue, saveDraft } from "@/lib/actions/documents";
import type { DocContext } from "@/lib/documents";
import { cn, formatKoDate } from "@/lib/utils";
import { A4Frame } from "./a4-frame";

export interface EditorProps {
  template: { key: string; name: string; body: string; css: string; fields: Field[]; requiredContext: string[] };
  sites: { id: string; name: string; status: string }[];
  employees: EmployeeValue[];
  initial: { documentId?: string; siteId: string; issuedOn: string; input: DocInput; context: DocContext };
  canIssue: boolean;
}

export function DocumentEditor({ template, sites, employees, initial, canIssue }: EditorProps) {
  const router = useRouter();
  // 이전 화면이 숨김 상태로 남아 있을 수 있어 id 를 화면마다 고유하게 만든다
  const uid = useId();
  const [documentId, setDocumentId] = useState(initial.documentId);
  const [siteId, setSiteId] = useState(initial.siteId);
  const [issuedOn, setIssuedOn] = useState(initial.issuedOn);
  const [input, setInput] = useState<DocInput>(initial.input);
  const [ctx, setCtx] = useState<DocContext>(initial.context);
  const [tab, setTab] = useState<"form" | "preview">("form");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, startSaving] = useTransition();
  const [loadingCtx, startCtx] = useTransition();
  const ctxRequest = useRef(0);

  const refreshContext = (nextSite: string, nextDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    const req = ++ctxRequest.current;
    startCtx(async () => {
      const r = await previewContext(nextSite, nextDate);
      if (req !== ctxRequest.current) return; // 늦게 온 응답은 버린다
      if (r.ok) setCtx(r.data);
      else toast.error(r.error);
    });
  };

  const renderCtx = useMemo(
    () => ({ ...ctx, input, doc: { no: "", issued_on: issuedOn, title: null } }),
    [ctx, input, issuedOn],
  );

  const { html, renderError } = useMemo(() => {
    try {
      return {
        html: buildDocumentHtml({ body: template.body, css: template.css, ctx: renderCtx, fontBase: "", preview: true, stamp: "draft" }),
        renderError: null,
      };
    } catch (e) {
      return { html: "", renderError: e instanceof Error ? e.message : String(e) };
    }
  }, [template.body, template.css, renderCtx]);

  const missingContext = template.requiredContext.filter((p) => isEmpty(getPath(renderCtx, p)));
  const missingInput = template.fields.filter((f) => f.required && isFieldVisible(f, input) && isEmpty(input[f.key]));

  const setField = (key: string, value: unknown) => setInput((cur) => ({ ...cur, [key]: value }));

  const onEmployee = (field: Field, id: string) => {
    const emp = employees.find((e) => e.id === id);
    setInput((cur) => {
      const next: DocInput = { ...cur, [field.key]: emp ?? undefined };
      // 직원 정보로 채우는 항목 (예: 입사일 → 근무 시작일)
      for (const f of template.fields) {
        if (f.autofill?.from === field.key) next[f.key] = emp ? ((emp as unknown as Record<string, unknown>)[f.autofill.prop] ?? undefined) : undefined;
      }
      return next;
    });
  };

  const payload = () => ({ documentId, templateKey: template.key, siteId, issuedOn, input });

  const onSave = () =>
    startSaving(async () => {
      const r = await saveDraft(payload());
      if (!r.ok) return void toast.error(r.error);
      toast.success("임시저장했습니다.");
      if (!documentId) {
        setDocumentId(r.data.id);
        router.replace(`/documents/${r.data.id}`);
      }
    });

  const onIssue = () =>
    startSaving(async () => {
      const r = await saveAndIssue(payload());
      if (!r.ok) {
        setConfirmOpen(false);
        toast.error(r.missing?.length ? `${r.error} ${r.missing.join(", ")}` : r.error);
        return;
      }
      toast.success(`발행했습니다. 문서번호 ${r.data.docNo}`);
      if (r.data.pdfError) toast.warning("PDF 저장이 늦어지고 있습니다. 다운로드할 때 다시 만듭니다.");
      router.push(`/documents/${r.data.id}`);
      router.refresh();
    });

  const issueBlocked = !canIssue || missingContext.length > 0 || missingInput.length > 0 || !!renderError;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
      <div className="grid grid-cols-2 rounded-xl bg-muted p-1 text-sm lg:hidden" role="tablist">
        {(["form", "preview"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-lg py-2 font-medium", tab === t ? "bg-card shadow-sm" : "text-muted-foreground")}
          >
            {t === "form" ? "입력" : "미리보기"}
          </button>
        ))}
      </div>

      <div className={cn("space-y-4", tab !== "form" && "hidden lg:block")}>
        <Card>
          <CardHeader><CardTitle>기본 정보</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}site`}>사업장</Label>
              <NativeSelect
                id={`${uid}site`}
                name="site"
                value={siteId}
                onChange={(e) => { setSiteId(e.target.value); refreshContext(e.target.value, issuedOn); }}
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.status !== "운영" ? ` (${s.status})` : ""}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}issued_on`}>발행일</Label>
              <Input
                id={`${uid}issued_on`}
                name="issued_on"
                type="date"
                value={issuedOn}
                onChange={(e) => { setIssuedOn(e.target.value); refreshContext(siteId, e.target.value); }}
              />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-1 xl:col-span-2" aria-live="polite">
              {loadingCtx ? "회사정보를 불러오는 중…" : `${formatKoDate(issuedOn)} 기준 회사정보: ${String(ctx.company.legal_name ?? "없음")}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>작성 항목</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {template.fields.filter((f) => isFieldVisible(f, input)).map((f) => (
              <FieldInput key={f.key} idPrefix={uid} field={f} value={input[f.key]} employees={employees} onChange={setField} onEmployee={onEmployee} />
            ))}
          </CardContent>
        </Card>

        {(missingContext.length > 0 || !canIssue) && (
          <div className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              {!canIssue && <p>이 양식을 발행할 권한이 없습니다. 초안만 저장할 수 있습니다.</p>}
              {missingContext.length > 0 && (
                <p>
                  회사정보가 비어 있어 발행할 수 없습니다:{" "}
                  <strong>{missingContext.map((p) => CONTEXT_PATHS[p] ?? p).join(", ")}</strong>. 법인정보·사업장 화면에서 먼저 입력하세요.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="sticky bottom-20 z-10 flex gap-2 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur lg:bottom-4">
          <Button variant="outline" onClick={onSave} disabled={saving} className="flex-1">
            <Save /> 임시저장
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={saving || issueBlocked} className="flex-1">
            <FileCheck2 /> 발행
          </Button>
        </div>
        {missingInput.length > 0 && (
          <p className="text-xs text-muted-foreground">필수 항목: {missingInput.map((f) => f.label).join(", ")}</p>
        )}
      </div>

      <div className={cn("min-w-0 lg:sticky lg:top-20", tab !== "preview" && "hidden lg:block")}>
        {renderError ? (
          <p className="rounded-2xl border border-destructive/30 bg-red-50 p-4 text-sm text-destructive">양식 오류: {renderError}</p>
        ) : (
          <A4Frame html={html} title={`${template.name} 미리보기`} />
        )}
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogTitle>{template.name}을(를) 발행할까요?</DialogTitle>
          <DialogDescription>
            발행하면 문서번호가 붙고, {formatKoDate(issuedOn)} 기준 회사·사업장 정보와 입력값이 고정됩니다. 발행 후에는 수정할 수 없고,
            고치려면 개정본을 만들어야 합니다.
          </DialogDescription>
          <div className="flex justify-end gap-2">
            <DialogClose asChild><Button variant="outline">취소</Button></DialogClose>
            <Button onClick={onIssue} disabled={saving}>{saving ? "발행 중…" : "발행"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FieldInput({
  idPrefix, field, value, employees, onChange, onEmployee,
}: {
  idPrefix: string;
  field: Field;
  value: unknown;
  employees: EmployeeValue[];
  onChange: (key: string, v: unknown) => void;
  onEmployee: (field: Field, id: string) => void;
}) {
  const id = `${idPrefix}f-${field.key}`;
  const name = field.key;
  const label = (
    <Label htmlFor={id}>
      {field.label}
      {field.required && <span className="ml-0.5 text-primary">*</span>}
    </Label>
  );
  const str = value == null ? "" : typeof value === "object" ? "" : String(value);
  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = <Textarea id={id} name={name} rows={field.rows ?? 4} value={str} placeholder={field.placeholder} onChange={(e) => onChange(field.key, e.target.value)} />;
      break;
    case "select":
      control = (
        <NativeSelect id={id} name={name} value={str} onChange={(e) => onChange(field.key, e.target.value)}>
          {!field.default && <option value="">선택</option>}
          {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </NativeSelect>
      );
      break;
    case "employee": {
      const selected = (value as EmployeeValue | undefined)?.id ?? "";
      control = (
        <NativeSelect id={id} name={name} value={selected} onChange={(e) => onEmployee(field, e.target.value)}>
          <option value="">직원 선택</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}{e.department ? ` · ${e.department}` : ""}{e.position ? ` · ${e.position}` : ""}{e.left_on ? " (퇴사)" : ""}
            </option>
          ))}
        </NativeSelect>
      );
      break;
    }
    case "date":
      control = <Input id={id} name={name} type="date" value={str} onChange={(e) => onChange(field.key, e.target.value || undefined)} />;
      break;
    case "number":
    case "money":
      control = <Input id={id} name={name} inputMode="numeric" value={str} placeholder={field.type === "money" ? "원" : undefined} onChange={(e) => onChange(field.key, e.target.value)} />;
      break;
    default:
      control = <Input id={id} name={name} value={str} placeholder={field.placeholder} onChange={(e) => onChange(field.key, e.target.value)} />;
  }
  return (
    <div className="space-y-1.5">
      {label}
      {control}
    </div>
  );
}
